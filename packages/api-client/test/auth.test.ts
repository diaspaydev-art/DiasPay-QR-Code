import { describe, expect, it } from 'vitest';
import { DomainError } from '@diaspay/domain';
import { AuthError, MOCK_OTP_CODE, MockAuth, composePhone, isValidPhone, normalizePhone } from '../src';

const T0 = new Date('2026-11-09T10:00:00Z');
const PHONE = '+33 6 12 34 56 78';
const E164 = '+33612345678';

function make(opts: { code?: string | null } = {}) {
  let now = new Date(T0);
  const auth = new MockAuth({ clock: () => now, ...opts });
  return { auth, advance: (ms: number) => { now = new Date(now.getTime() + ms); }, now: () => now };
}
const MIN = 60_000;

async function codeOf(p: Promise<unknown>): Promise<AuthError> {
  try { await p; } catch (e) { return e as AuthError; }
  throw new Error('aucune erreur levée');
}

describe('normalisation du numéro', () => {
  it('accepte espaces, points, tirets et le préfixe 00', () => {
    expect(normalizePhone('+33 6 12 34 56 78')).toBe(E164);
    expect(normalizePhone('0033.6.12.34.56.78')).toBe(E164);
    expect(normalizePhone('+237 6-99-00-11-22')).toBe('+237699001122');
  });
  it('assemble indicatif et numéro national en retirant le 0 de tête', () => {
    expect(composePhone('+33', '06 12 34 56 78')).toBe(E164);
    expect(composePhone('237', '699001122')).toBe('+237699001122');
    expect(isValidPhone('+33', '0612345678')).toBe(true);
    expect(isValidPhone('+33', '12')).toBe(false);
    expect(isValidPhone('', '0612345678')).toBe(false);
    expect(isValidPhone('+3a', '0612345678')).toBe(false);
  });
  it('refuse un numéro invalide (PHONE_INVALID)', async () => {
    const { auth } = make();
    for (const bad of ['0612345678', '+33', '+0612345678', 'abc', '+33 6 12 34 56 78 90 12 34']) {
      const e = await codeOf(auth.requestOtp(bad));
      expect(e).toBeInstanceOf(DomainError);
      expect(e.code).toBe('PHONE_INVALID');
    }
  });
});

describe('MockAuth', () => {
  it('connecte avec le bon code', async () => {
    const { auth } = make();
    const r = await auth.requestOtp(PHONE);
    expect(r.expiresAt).toBe(new Date(T0.getTime() + 5 * MIN).toISOString());
    expect(r.resendAt).toBe(new Date(T0.getTime() + MIN).toISOString());
    const s = await auth.verifyOtp(PHONE, MOCK_OTP_CODE);
    expect(s).toMatchObject({ phone: E164, biometricEnabled: false });
    expect(s.profile).toBeUndefined();
    expect(await auth.getSession()).toEqual(s);
  });

  it('mauvais code : OTP_WRONG sans compteur ni verrouillage, comme Supabase (D5, lot X-C T9)', async () => {
    const { auth } = make();
    await auth.requestOtp(PHONE);
    for (let i = 0; i < 5; i++) {
      const e = await codeOf(auth.verifyOtp(PHONE, '000000'));
      expect(e.code).toBe('OTP_WRONG');
      expect(e.details.remaining).toBeUndefined();
    }
    expect((await auth.verifyOtp(PHONE, MOCK_OTP_CODE)).phone).toBe(E164);   // le bon code passe toujours
  });

  it('après un renvoi, le nouveau code est accepté (aucun compteur, D5, lot X-C T9)', async () => {
    const { auth, advance } = make();
    await auth.requestOtp(PHONE);
    await codeOf(auth.verifyOtp(PHONE, '000000'));
    await codeOf(auth.verifyOtp(PHONE, '000000'));
    advance(MIN);
    await auth.requestOtp(PHONE);
    expect((await codeOf(auth.verifyOtp(PHONE, '000000'))).code).toBe('OTP_WRONG');
    expect((await auth.verifyOtp(PHONE, MOCK_OTP_CODE)).phone).toBe(E164);
  });

  it('signale un code expiré après 5 minutes', async () => {
    const { auth, advance } = make();
    await auth.requestOtp(PHONE);
    advance(5 * MIN);
    expect((await codeOf(auth.verifyOtp(PHONE, MOCK_OTP_CODE))).code).toBe('OTP_EXPIRED');
  });

  it('refuse un renvoi avant 60 secondes', async () => {
    const { auth, advance } = make();
    await auth.requestOtp(PHONE);
    advance(59_999);
    const e = await codeOf(auth.requestOtp(PHONE));
    expect(e.code).toBe('OTP_RESEND_TOO_SOON');
    expect(e.details.resendAt).toBe(new Date(T0.getTime() + MIN).toISOString());
    advance(1);
    await expect(auth.requestOtp(PHONE)).resolves.toBeTruthy();
  });

  it('refuse un code mal formé et un code jamais demandé', async () => {
    const { auth } = make();
    expect((await codeOf(auth.verifyOtp(PHONE, MOCK_OTP_CODE))).code).toBe('OTP_NOT_REQUESTED');
    await auth.requestOtp(PHONE);
    expect((await codeOf(auth.verifyOtp(PHONE, '12a456'))).code).toBe('OTP_FORMAT');
  });

  it('accepte uniquement le code généré quand le code de simulation est désactivé', async () => {
    const { auth } = make({ code: null });
    await auth.requestOtp(PHONE);
    const code = auth.peekCode(PHONE)!;
    expect(code).toMatch(/^\d{6}$/);
    if (code !== MOCK_OTP_CODE) expect((await codeOf(auth.verifyOtp(PHONE, MOCK_OTP_CODE))).code).toBe('OTP_WRONG');
    expect((await auth.verifyOtp(PHONE, code)).phone).toBe(E164);
  });

  it('enregistre le profil et le retrouve à la reconnexion', async () => {
    const { auth } = make();
    expect((await codeOf(auth.saveProfile({ fullName: 'Marie', country: 'FR', primaryRole: 'PAYER' }))).code).toBe('NOT_AUTHENTICATED');
    await auth.requestOtp(PHONE);
    await auth.verifyOtp(PHONE, MOCK_OTP_CODE);
    expect((await codeOf(auth.saveProfile({ fullName: ' ', country: 'FR', primaryRole: 'PAYER' }))).code).toBe('PROFILE_INVALID');
    const s = await auth.saveProfile({ fullName: '  Marie   Ngo ', country: 'FR', primaryRole: 'PAYER' });
    expect(s.profile).toEqual({ fullName: 'Marie Ngo', country: 'FR', primaryRole: 'PAYER' });
    await auth.signOut();
    await auth.requestOtp(PHONE);
    expect((await auth.verifyOtp(PHONE, MOCK_OTP_CODE)).profile?.fullName).toBe('Marie Ngo');
  });

  it('active et désactive la biométrie', async () => {
    const { auth } = make();
    expect((await codeOf(auth.setBiometric(true))).code).toBe('NOT_AUTHENTICATED');
    await auth.requestOtp(PHONE);
    await auth.verifyOtp(PHONE, MOCK_OTP_CODE);
    expect((await auth.setBiometric(true)).biometricEnabled).toBe(true);
    expect((await auth.setBiometric(false)).biometricEnabled).toBe(false);
  });

  it('déconnecte', async () => {
    const { auth } = make();
    await auth.requestOtp(PHONE);
    await auth.verifyOtp(PHONE, MOCK_OTP_CODE);
    await auth.signOut();
    expect(await auth.getSession()).toBeNull();
  });

  it('renvoie null sans session, et restaure une session fournie', async () => {
    expect(await make().auth.getSession()).toBeNull();
    const restored = new MockAuth({ session: { userId: 'u-1', phone: E164, biometricEnabled: true } });
    expect((await restored.getSession())?.biometricEnabled).toBe(true);
  });
});

describe('MockAuth : e-mail et mot de passe (lot B, T3)', () => {
  const EMAIL = 'awa@exemple.test';
  async function confirmed(auth: MockAuth, password = 'mot de passe 1') {
    await auth.signUpWithEmail(EMAIL, password);
    return auth.verifyEmailCode(EMAIL, auth.peekEmailCode(EMAIL)!);
  }

  it('adresse déjà confirmée : aucune nouvelle confirmation envoyée, même réponse [C-03]', async () => {
    const { auth, advance } = make({ code: null });
    await confirmed(auth);
    advance(MIN);
    const r = await auth.signUpWithEmail(EMAIL, 'autre mot de passe');
    expect(Object.keys(r).sort()).toEqual(['expiresAt', 'resendAt']);
    expect(auth.peekEmailCode(EMAIL)).toBeUndefined();
  });

  it('réinitialisation : le même mot de passe est refusé (PASSWORD_SAME), le code est consommé', async () => {
    const { auth, advance } = make({ code: null });
    await confirmed(auth);
    await auth.requestPasswordReset(EMAIL);
    const c = auth.peekEmailCode(EMAIL, 'recovery')!;
    expect((await codeOf(auth.resetPassword(EMAIL, c, 'mot de passe 1'))).code).toBe('PASSWORD_SAME');
    expect((await codeOf(auth.resetPassword(EMAIL, c, 'mot de passe 2'))).code).toBe('OTP_WRONG');
    advance(MIN);
    await auth.requestPasswordReset(EMAIL);
    expect((await auth.resetPassword(EMAIL, auth.peekEmailCode(EMAIL, 'recovery')!, 'mot de passe 2')).email).toBe(EMAIL);
  });

  it('code de confirmation expiré après une heure (otp_expiry de Supabase)', async () => {
    const { auth, advance } = make();
    await auth.signUpWithEmail(EMAIL, 'mot de passe 1');
    advance(60 * MIN);
    expect((await codeOf(auth.verifyEmailCode(EMAIL, MOCK_OTP_CODE))).code).toBe('OTP_EXPIRED');
  });

  it('adresse inconnue pour la réinitialisation : même réponse, aucun code', async () => {
    const { auth } = make({ code: null });
    await auth.requestPasswordReset('personne@exemple.test');
    expect(auth.peekEmailCode('personne@exemple.test', 'recovery')).toBeUndefined();
  });
});

describe('MockAuth : Google et Apple par jeton d’identité (lot B, T4)', () => {
  const EMAIL = 'kofi@exemple.test';
  it('nouvelle identité : compte créé, adresse confirmée, nom proposé pour le profil', async () => {
    const { auth } = make();
    const s = await auth.signInWithIdToken({ provider: 'apple', token: `mock-id:apple:${EMAIL}`, nonce: 'brut', fullName: ' Kofi  Mensah ' });
    expect(s.email).toBe(EMAIL);
    expect(s.phone).toBe('');
    expect(s.profile).toBeUndefined();
    expect(s.suggestedName).toBe('Kofi Mensah');
  });

  it('même adresse confirmée par mot de passe puis par Google : même compte', async () => {
    const { auth } = make({ code: null });
    await auth.signUpWithEmail(EMAIL, 'mot de passe 1');
    const first = await auth.verifyEmailCode(EMAIL, auth.peekEmailCode(EMAIL)!);
    await auth.signOut();
    expect((await auth.signInWithIdToken({ provider: 'google', token: `mock-id:google:${EMAIL}` })).userId).toBe(first.userId);
  });

  it('adresse inscrite mais jamais confirmée : conflit explicite (ACCOUNT_CONFLICT)', async () => {
    const { auth } = make();
    await auth.signUpWithEmail(EMAIL, 'mot de passe 1');
    expect((await codeOf(auth.signInWithIdToken({ provider: 'google', token: `mock-id:google:${EMAIL}` }))).code).toBe('ACCOUNT_CONFLICT');
  });

  it('jeton d’un autre fournisseur, jeton inconnu, Apple sans nonce : ID_TOKEN_INVALID', async () => {
    const { auth } = make();
    expect((await codeOf(auth.signInWithIdToken({ provider: 'google', token: `mock-id:apple:${EMAIL}` }))).code).toBe('ID_TOKEN_INVALID');
    expect((await codeOf(auth.signInWithIdToken({ provider: 'google', token: 'eyJ.faux.jeton' }))).code).toBe('ID_TOKEN_INVALID');
    expect((await codeOf(auth.signInWithIdToken({ provider: 'apple', token: `mock-id:apple:${EMAIL}` }))).code).toBe('ID_TOKEN_INVALID');
  });
});

describe('erreurs de Supabase Auth pour Google et Apple (lot B, T4)', () => {
  it('conflit, fournisseur désactivé, jeton refusé', async () => {
    const { toAuthError, setErrorLogger } = await import('../src');
    setErrorLogger(() => undefined);
    expect(toAuthError({ code: 'identity_already_exists' }, { step: 'id_token' }).code).toBe('ACCOUNT_CONFLICT');
    expect(toAuthError({ code: 'email_exists' }, { step: 'id_token' }).code).toBe('ACCOUNT_CONFLICT');
    expect(toAuthError({ code: 'provider_disabled' }, { step: 'id_token' }).code).toBe('PROVIDER_UNAVAILABLE');
    expect(toAuthError({ status: 400, message: 'Provider (issuer "https://accounts.google.com") is not enabled' }, { step: 'id_token' }).code).toBe('PROVIDER_UNAVAILABLE');
    expect(toAuthError({ status: 400, message: 'Passed nonce and nonce in id_token should either both exist or not.' }, { step: 'id_token' }).code).toBe('ID_TOKEN_INVALID');
    expect(toAuthError({ code: 'weak_password' }, { step: 'signup' }).code).toBe('PASSWORD_TOO_SHORT');
    expect(toAuthError({ code: 'invalid_credentials' }, { step: 'signin' }).code).toBe('INVALID_CREDENTIALS');
    expect(toAuthError({ code: 'email_address_not_authorized' }, { step: 'signup' }).code).toBe('EMAIL_UNAVAILABLE');
    expect(toAuthError({ code: 'sms_send_failed', status: 422 }, { step: 'phone_link' }).code).toBe('SMS_UNAVAILABLE');
  });
});
