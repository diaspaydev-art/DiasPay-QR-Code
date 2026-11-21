import { describe, expect, it } from 'vitest';
import { socialProviders } from '../src/lib/socialAuth';
import { googleIosUrlScheme, withSocialProviders } from '../app.config';

const ID_WEB = '123-web.apps.googleusercontent.com';
const ID_IOS = '123-ios.apps.googleusercontent.com';

describe('lot B (T2) : boutons des fournisseurs [C-04]', () => {
  it('rien de configuré : aucun bouton, sur aucune plateforme', () => {
    for (const os of ['ios', 'android', 'web']) expect(socialProviders(os, {})).toEqual({ google: false, apple: false });
  });

  it('Google : identifiant Web sur Android ; Web et iOS sur iPhone ; jamais sur le web', () => {
    expect(socialProviders('android', { googleWebClientId: ID_WEB }).google).toBe(true);
    expect(socialProviders('ios', { googleWebClientId: ID_WEB }).google).toBe(false);
    expect(socialProviders('ios', { googleWebClientId: ID_WEB, googleIosClientId: ID_IOS }).google).toBe(true);
    expect(socialProviders('web', { googleWebClientId: ID_WEB, googleIosClientId: ID_IOS }).google).toBe(false);
    expect(socialProviders('android', { googleWebClientId: '  ' }).google).toBe(false);
  });

  it('Apple : sur iPhone seulement, quand le fournisseur est déclaré configuré', () => {
    expect(socialProviders('ios', { appleSignIn: '1' }).apple).toBe(true);
    expect(socialProviders('android', { appleSignIn: '1' }).apple).toBe(false);
    expect(socialProviders('web', { appleSignIn: '1' }).apple).toBe(false);
    expect(socialProviders('ios', { appleSignIn: 'true' }).apple).toBe(false);
  });

  it('schéma iOS de Google dérivé de l’identifiant iOS ; absent ou mal formé : aucun', () => {
    expect(googleIosUrlScheme(ID_IOS)).toBe('com.googleusercontent.apps.123-ios');
    expect(googleIosUrlScheme(undefined)).toBeNull();
    expect(googleIosUrlScheme('n’importe quoi')).toBeNull();
  });
});

describe('lot B (T4) : configuration native selon les identifiants [C-04]', () => {
  const base = { name: 'DiasPayQR', slug: 'diaspayqr', scheme: 'diaspay', plugins: ['expo-router'], ios: { bundleIdentifier: 'com.diaspay.app' } };
  it('sans identifiant : aucun plugin ni droit ajouté, schéma diaspay inchangé', () => {
    const c = withSocialProviders(base, {});
    expect(c.plugins).toEqual(['expo-router']);
    expect(c.ios?.usesAppleSignIn).toBeUndefined();
    expect(c.scheme).toBe('diaspay');
  });
  it('Google : plugin avec le schéma iOS seulement si les deux identifiants existent', () => {
    expect(withSocialProviders(base, { EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: ID_WEB }).plugins).toEqual(['expo-router']);
    expect(withSocialProviders(base, { EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: ID_WEB, EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: ID_IOS }).plugins)
      .toEqual(['expo-router', ['@react-native-google-signin/google-signin', { iosUrlScheme: 'com.googleusercontent.apps.123-ios' }]]);
  });
  it('Apple : plugin et droit « Sign in with Apple » seulement avec EXPO_PUBLIC_APPLE_SIGN_IN=1', () => {
    const c = withSocialProviders(base, { EXPO_PUBLIC_APPLE_SIGN_IN: '1' });
    expect(c.plugins).toContain('expo-apple-authentication');
    expect(c.ios?.usesAppleSignIn).toBe(true);
    expect(c.ios?.bundleIdentifier).toBe('com.diaspay.app');
  });
});

import { appleIdToken, googleIdToken } from '../src/lib/socialSignIn';
import type { AppleModule, GoogleModule } from '../src/lib/socialSignIn';

describe('lot B (T4) : jeton d’identité Google et Apple, modules simulés', () => {
  const crypto = { randomHex: () => 'a1b2c3', sha256: async (s: string) => `sha256(${s})` };
  function fakeGoogle(signIn: GoogleModule['signIn']) {
    const calls: unknown[] = [];
    const g: GoogleModule = { configure: (o) => { calls.push(o); }, hasPlayServices: async () => true, signIn, signOut: async () => null };
    return { g, calls };
  }

  it('Google : identifiants passés à configure, jeton remis sans nonce (décision B-2)', async () => {
    const { g, calls } = fakeGoogle(async () => ({ type: 'success', data: { idToken: 'jwt-google', user: { name: 'Awa Ndongo' } } }));
    expect(await googleIdToken(g, { webClientId: ID_WEB, iosClientId: ID_IOS })).toEqual({ provider: 'google', token: 'jwt-google', fullName: 'Awa Ndongo' });
    expect(calls).toEqual([{ webClientId: ID_WEB, iosClientId: ID_IOS }]);
  });

  it('Google : annulation → null, sans erreur ; jeton absent → ID_TOKEN_INVALID ; services absents → PROVIDER_UNAVAILABLE', async () => {
    expect(await googleIdToken(fakeGoogle(async () => ({ type: 'cancelled', data: null })).g, { webClientId: ID_WEB })).toBeNull();
    const noToken = fakeGoogle(async () => ({ type: 'success', data: { idToken: null, user: { name: null } } })).g;
    await expect(googleIdToken(noToken, { webClientId: ID_WEB })).rejects.toMatchObject({ code: 'ID_TOKEN_INVALID' });
    const noPlay: GoogleModule = { ...noToken, hasPlayServices: async () => { throw Object.assign(new Error('x'), { code: 'PLAY_SERVICES_NOT_AVAILABLE' }); } };
    await expect(googleIdToken(noPlay, { webClientId: ID_WEB })).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
  });

  it('Apple : empreinte SHA-256 du nonce à Apple, nonce brut à Supabase, nom de la première connexion', async () => {
    let sent: { nonce?: string; requestedScopes: number[] } | undefined;
    const a: AppleModule = {
      scopes: { FULL_NAME: 0, EMAIL: 1 },
      signInAsync: async (o) => { sent = o; return { identityToken: 'jwt-apple', fullName: { givenName: 'Kofi', middleName: null, familyName: 'Mensah' } }; },
    };
    expect(await appleIdToken(a, crypto)).toEqual({ provider: 'apple', token: 'jwt-apple', nonce: 'a1b2c3', fullName: 'Kofi Mensah' });
    expect(sent).toEqual({ requestedScopes: [0, 1], nonce: 'sha256(a1b2c3)' });
  });

  it('Apple : annulation → null ; connexions suivantes sans nom → pas de fullName', async () => {
    const cancel: AppleModule = { scopes: { FULL_NAME: 0, EMAIL: 1 }, signInAsync: async () => { throw Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' }); } };
    expect(await appleIdToken(cancel, crypto)).toBeNull();
    const later: AppleModule = { scopes: { FULL_NAME: 0, EMAIL: 1 }, signInAsync: async () => ({ identityToken: 'jwt', fullName: null }) };
    expect(await appleIdToken(later, crypto)).toEqual({ provider: 'apple', token: 'jwt', nonce: 'a1b2c3' });
  });
});

import { canSetupProfile, canUseApp, needsPhone, setupSteps, startRoute } from '../src/lib/flow';

describe('lot B (T5) : étape du téléphone [C-05]', () => {
  const profile = { fullName: 'Awa N', country: 'FR', primaryRole: 'PAYER' as const };
  const mail = { userId: 'u', phone: '', email: 'awa@exemple.test', biometricEnabled: false };
  it('compte e-mail, Google ou Apple sans numéro : le téléphone avant le profil', () => {
    expect(startRoute({ session: mail, onboardingSeen: true })).toBe('/add-phone');
    expect(startRoute({ session: { ...mail, profile }, onboardingSeen: true })).toBe('/add-phone');
    expect(canSetupProfile(mail)).toBe(false);
    expect(canUseApp({ ...mail, profile })).toBe(false);
  });
  it('numéro vérifié : profil puis accueil ; étapes 1 à 3', () => {
    const withPhone = { ...mail, phone: '+33639980021' };
    expect(startRoute({ session: withPhone, onboardingSeen: true })).toBe('/profile-setup');
    expect(startRoute({ session: { ...withPhone, profile }, onboardingSeen: true })).toBe('/home');
    expect(setupSteps(withPhone)).toEqual({ phone: 1, profile: 2, biometrics: 3, total: 3 });
    expect(setupSteps({ ...withPhone, email: undefined })).toEqual({ phone: 0, profile: 1, biometrics: 2, total: 2 });
  });
  it('require_phone désactivé : l’étape disparaît, sans autre changement', () => {
    expect(needsPhone(mail, false)).toBe(false);
    expect(startRoute({ session: mail, onboardingSeen: true, phoneRequired: false })).toBe('/profile-setup');
    expect(canUseApp({ ...mail, profile }, false)).toBe(true);
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { en, fr } from '../src/i18n/messages';

describe('lot B (T8) : niveaux, profil, nouveau besoin [V-01]', () => {
  it('textes des niveaux : aucun plafond chiffré (communiqué avant l’ouverture)', () => {
    for (const dict of [fr, en]) {
      for (const [k, v] of Object.entries(dict)) {
        if (k.startsWith('level') || k === 'limitsNote') expect(v.replace(/N[0-3]/g, ''), k).not.toMatch(/\d/);
      }
    }
  });
  it('accueil : « Nouveau besoin » mène à B1 pour un utilisateur N0', () => {
    const home = readFileSync(join(__dirname, '..', 'src', 'app', '(tabs)', 'home.tsx'), 'utf8');
    expect(home).toMatch(/if \(level === 'N0'\) \{ router\.push\('\/need-locked'\)/);
  });
});
