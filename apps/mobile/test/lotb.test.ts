import { describe, expect, it } from 'vitest';
import { googleIosUrlScheme, socialProviders } from '../src/lib/socialAuth';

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
