/**
 * Lot B : suite de contrat de l’authentification (AuthApi), exécutée contre MockAuth (toujours) et contre SupabaseAuth
 * (projet de développement, si configuré). Critères du livrable 13 : C-02 (code, jamais de lien ; 10 caractères),
 * C-03 (même réponse qu’une adresse ait un compte ou non).
 *
 * Écart assumé, nommé dans le harnais (canReceiveEmail) : sur le projet de développement, le service d’e-mail de Supabase
 * ne livre qu’aux membres de l’équipe et l’application ne peut pas lire le code reçu ; les parcours qui exigent le code
 * (inscription confirmée, réinitialisation) ne sont donc exécutés que contre le simulateur. Le reste est commun.
 */
import { describe, expect, it } from 'vitest';
import type { AuthApi, CodeSent } from '../../src';

export interface AuthHarness {
  name: string;
  /** Nouvelle instance, sans session. */
  make(): Promise<AuthApi>;
  /** Remet le compte de test dans son état initial (sans numéro) ; absent : rien à faire (simulateur, compte neuf à chaque test). */
  reset?(): Promise<void>;
  /** Compte e-mail confirmé, sans numéro (seed-staff : lotb.contrat@diaspay.test ; simulateur : créé par le harnais). */
  account: { email: string; password: string };
  /** Le test peut lire le code envoyé par e-mail (simulateur seulement). */
  canReceiveEmail: boolean;
  /** Code reçu par e-mail (simulateur seulement). */
  emailCode?(auth: AuthApi, email: string, kind: 'signup' | 'recovery'): string | undefined;
  /**
   * Lot B (T5) : numéros de test (code fixe 123456) : `free` n’appartient à aucun compte au début de la suite (seed-staff
   * remet le compte e-mail sans numéro) ; `taken` est déjà le numéro vérifié d’un autre compte.
   */
  phones: { free: string; taken: string };
  /** Code SMS reçu (simulateur : code lu ; serveur : code fixe des numéros de test). */
  smsCode(auth: AuthApi, phone: string, kind: 'link' | 'login'): string;
  timeout: number;
}

async function code(p: Promise<unknown>): Promise<string> {
  try { await p; } catch (e) { return (e as { code?: string }).code ?? 'SANS_CODE'; }
  return 'OK';
}
const shape = (r: CodeSent) => Object.keys(r).sort();
/** Adresse qui n’a jamais eu de compte (domaine réservé aux tests). */
const unknownEmail = () => `inconnu.${Date.now()}.${Math.floor(Math.random() * 1e6)}@example.test`;

export function authContractSuite(h: AuthHarness): void {
  const t = h.timeout;
  describe(`contrat AuthApi (lot B, e-mail) : ${h.name}`, () => {
    it('connexion par adresse et mot de passe : session ouverte, adresse confirmée, sans numéro [C-02]', async () => {
      const auth = await h.make();
      const s = await auth.signInWithPassword(h.account.email.toUpperCase(), h.account.password);
      expect(s.email).toBe(h.account.email);
      expect((await auth.getSession())?.userId).toBe(s.userId);
      await auth.signOut();
      expect(await auth.getSession()).toBeNull();
    }, t);

    it('mot de passe erroné et adresse inconnue : même erreur INVALID_CREDENTIALS [C-03]', async () => {
      const auth = await h.make();
      expect(await code(auth.signInWithPassword(h.account.email, `${h.account.password}-faux`))).toBe('INVALID_CREDENTIALS');
      expect(await code(auth.signInWithPassword(unknownEmail(), 'un mot de passe quelconque'))).toBe('INVALID_CREDENTIALS');
    }, t);

    it('adresse ou mot de passe mal formés : refusés avant tout envoi', async () => {
      const auth = await h.make();
      expect(await code(auth.signUpWithEmail('pas-une-adresse', 'assez long pour passer'))).toBe('EMAIL_INVALID');
      expect(await code(auth.signUpWithEmail(unknownEmail(), 'court'))).toBe('PASSWORD_TOO_SHORT');
      expect(await code(auth.signUpWithEmail(unknownEmail(), '123456789'))).toBe('PASSWORD_TOO_SHORT');   // 9 caractères
      expect(await code(auth.verifyEmailCode(h.account.email, '12a'))).toBe('OTP_FORMAT');
      expect(await code(auth.resetPassword(h.account.email, '123456', 'court'))).toBe('PASSWORD_TOO_SHORT');
    }, t);

    it('inscription avec une adresse déjà inscrite : même réponse qu’une adresse neuve, aucune session [C-03]', async () => {
      const auth = await h.make();
      const r = await auth.signUpWithEmail(h.account.email, 'un autre mot de passe');
      expect(shape(r)).toEqual(['expiresAt', 'resendAt']);
      expect(await auth.getSession()).toBeNull();
      // Le mot de passe du compte existant n’a pas changé.
      expect((await auth.signInWithPassword(h.account.email, h.account.password)).email).toBe(h.account.email);
    }, t);

    it('mot de passe oublié pour une adresse inconnue : même réponse, sans erreur [C-03]', async () => {
      const auth = await h.make();
      const r = await auth.requestPasswordReset(unknownEmail());
      expect(shape(r)).toEqual(['expiresAt', 'resendAt']);
      expect(Date.parse(r.resendAt)).toBeGreaterThan(Date.now() - 1_000);
    }, t);

    it('code inconnu pour une adresse : OTP_WRONG, sans rien révéler', async () => {
      const auth = await h.make();
      expect(await code(auth.verifyEmailCode(unknownEmail(), '000000'))).toMatch(/^OTP_(WRONG|EXPIRED)$/);
      expect(await code(auth.resetPassword(unknownEmail(), '000000', 'nouveau mot de passe'))).toMatch(/^OTP_(WRONG|EXPIRED)$/);
    }, t);

    it('numéro exigé par défaut (require_phone) ; numéro d’un autre compte refusé sans rien en révéler [C-07]', async () => {
      await h.reset?.();
      const auth = await h.make();
      await auth.signInWithPassword(h.account.email, h.account.password);
      expect(await auth.phoneRequired()).toBe(true);
      const err = await auth.requestPhoneLink(h.phones.taken).then(() => null, (e: { code?: string; message?: string }) => e);
      expect(err?.code).toBe('PHONE_UNAVAILABLE');
      expect(JSON.stringify(err)).not.toMatch(/Test de contrat|payer|payeur/i);
      expect(await code(auth.requestPhoneLink('0612'))).toBe('PHONE_INVALID');
    }, t);

    it('numéro ajouté après coup : code SMS, numéro du compte ; ensuite la connexion par ce numéro ouvre le même compte [C-05]', async () => {
      await h.reset?.();
      const auth = await h.make();
      const before = await auth.signInWithPassword(h.account.email, h.account.password);
      await auth.requestPhoneLink(h.phones.free);
      expect(await code(auth.verifyPhoneLink(h.phones.free, '12a'))).toBe('OTP_FORMAT');
      const s = await auth.verifyPhoneLink(h.phones.free, h.smsCode(auth, h.phones.free, 'link'));
      expect(s.userId).toBe(before.userId);
      expect(s.phone).toBe(h.phones.free);
      expect(s.email).toBe(h.account.email);
      await auth.signOut();
      await auth.requestOtp(h.phones.free);
      expect((await auth.verifyOtp(h.phones.free, h.smsCode(auth, h.phones.free, 'login'))).userId).toBe(before.userId);
      await auth.signOut();
    }, t);

    if (h.canReceiveEmail) {
      it('inscription : code à 6 chiffres, confirmation, puis connexion ; renvoi après 60 s [C-02]', async () => {
        const auth = await h.make();
        const email = unknownEmail();
        await auth.signUpWithEmail(email, 'mot de passe solide');
        expect(await auth.getSession()).toBeNull();
        expect(await code(auth.signInWithPassword(email, 'mot de passe solide'))).toBe('EMAIL_NOT_CONFIRMED');
        expect(await code(auth.resendEmailCode(email))).toBe('OTP_RESEND_TOO_SOON');
        const c = h.emailCode!(auth, email, 'signup')!;
        expect(c).toMatch(/^\d{6}$/);
        expect(await code(auth.verifyEmailCode(email, c === '000000' ? '111111' : '000000'))).toBe('OTP_WRONG');
        const s = await auth.verifyEmailCode(email, c);
        expect(s.email).toBe(email);
        expect(s.phone).toBe('');
        await auth.signOut();
        expect((await auth.signInWithPassword(email, 'mot de passe solide')).userId).toBe(s.userId);
      }, t);

      it('réinitialisation par code : nouveau mot de passe, l’ancien ne vaut plus', async () => {
        const auth = await h.make();
        const email = unknownEmail();
        await auth.signUpWithEmail(email, 'ancien mot de passe');
        await auth.verifyEmailCode(email, h.emailCode!(auth, email, 'signup')!);
        await auth.signOut();
        await auth.requestPasswordReset(email);
        const c = h.emailCode!(auth, email, 'recovery')!;
        expect(c).toMatch(/^\d{6}$/);
        await auth.resetPassword(email, c, 'nouveau mot de passe');
        await auth.signOut();
        expect(await code(auth.signInWithPassword(email, 'ancien mot de passe'))).toBe('INVALID_CREDENTIALS');
        expect((await auth.signInWithPassword(email, 'nouveau mot de passe')).email).toBe(email);
      }, t);
    }
  });
}
