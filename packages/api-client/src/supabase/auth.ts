import { normalizePhone } from '@diaspay/domain';
import type { User } from '@supabase/supabase-js';
import {
  AuthError, EMAIL_OTP_TTL_MS, OTP_RESEND_MS, OTP_TTL_MS, checkCodeFormat, checkPassword, normalizeEmail,
} from '../auth';
import type { AuthApi, CodeSent, IdTokenSignIn, PrimaryRole, Profile, Session } from '../auth';
import type { DiasPayClient } from './api';
import { toAuthError, unwrapMaybe } from './errors';

/** Préférences propres à l’appareil (la biométrie ne concerne que ce téléphone). */
export interface DevicePrefs {
  get(key: string): Promise<string | null>;
  set(key: string, value: string | null): Promise<void>;
}

const BIOMETRIC_KEY = 'diaspay.biometric';
const PRIMARY_ROLES: readonly string[] = ['PAYER', 'REQUESTER', 'PROVIDER'];

/**
 * AuthApi sur Supabase Auth : connexion par SMS (code à 6 chiffres, valable 300 s : réglage `sms_otp_exp`).
 * Décision D5 : Supabase ne verrouille pas un numéro après 3 codes erronés ; on s’appuie sur sa limite de débit
 * (OTP_LOCKED sur 429) et on ne peut pas afficher le nombre d’essais restants.
 * Lot B : adresse e-mail et mot de passe, confirmation et réinitialisation par code (modèles sans lien, supabase/templates).
 */
export class SupabaseAuth implements AuthApi {
  /** Expiration locale du dernier code demandé, par canal : distingue OTP_EXPIRED d’OTP_WRONG (Supabase ne le fait pas). */
  private readonly expiries = new Map<string, number>();

  constructor(private readonly sb: DiasPayClient, private readonly prefs: DevicePrefs, private readonly clock: () => number = Date.now) {}

  /** Réponse commune après l’envoi d’un code (ou son absence silencieuse, C-03). */
  private sent(key: string, ttlMs: number): CodeSent {
    const now = this.clock();
    this.expiries.set(key, now + ttlMs);
    return { expiresAt: new Date(now + ttlMs).toISOString(), resendAt: new Date(now + OTP_RESEND_MS).toISOString() };
  }

  async requestOtp(raw: string): Promise<CodeSent> {
    const phone = normalizePhone(raw); // PHONE_INVALID avant tout appel réseau
    const { error } = await this.sb.auth.signInWithOtp({ phone });
    if (error) throw toAuthError(error, { step: 'request' });
    return this.sent(`sms:${phone}`, OTP_TTL_MS);
  }

  async verifyOtp(raw: string, code: string): Promise<Session> {
    const phone = normalizePhone(raw);
    checkCodeFormat(code);
    const { data, error } = await this.sb.auth.verifyOtp({ phone, token: code, type: 'sms' });
    if (error || !data.session) {
      throw toAuthError(error ?? { code: 'otp_expired' }, { step: 'verify', otpExpiresAt: this.expiries.get(`sms:${phone}`), now: this.clock() });
    }
    this.expiries.delete(`sms:${phone}`);
    return this.load(data.session.user);
  }

  // ——— Lot B (T3) : e-mail et mot de passe ———

  async signUpWithEmail(rawEmail: string, password: string): Promise<CodeSent> {
    const email = normalizeEmail(rawEmail);
    checkPassword(password);
    const { error } = await this.sb.auth.signUp({ email, password });
    // Adresse déjà inscrite et confirmée : Supabase répond sans erreur et n’envoie rien (confirmation activée) ;
    // user_already_exists (confirmation désactivée) est absorbé de la même façon : rien ne révèle le compte (C-03).
    if (error && error.code !== 'user_already_exists') throw toAuthError(error, { step: 'signup' });
    return this.sent(`signup:${email}`, EMAIL_OTP_TTL_MS);
  }

  async verifyEmailCode(rawEmail: string, code: string): Promise<Session> {
    const email = normalizeEmail(rawEmail);
    checkCodeFormat(code);
    const { data, error } = await this.sb.auth.verifyOtp({ email, token: code, type: 'email' });
    if (error || !data.session) {
      throw toAuthError(error ?? { code: 'otp_expired' }, { step: 'email_verify', otpExpiresAt: this.expiries.get(`signup:${email}`), now: this.clock() });
    }
    this.expiries.delete(`signup:${email}`);
    return this.load(data.session.user);
  }

  async resendEmailCode(rawEmail: string): Promise<CodeSent> {
    const email = normalizeEmail(rawEmail);
    const { error } = await this.sb.auth.resend({ type: 'signup', email });
    if (error) throw toAuthError(error, { step: 'resend' });
    return this.sent(`signup:${email}`, EMAIL_OTP_TTL_MS);
  }

  async signInWithPassword(rawEmail: string, password: string): Promise<Session> {
    const email = normalizeEmail(rawEmail);
    const { data, error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error || !data.session) throw toAuthError(error ?? { code: 'invalid_credentials' }, { step: 'signin' });
    return this.load(data.session.user);
  }

  async requestPasswordReset(rawEmail: string): Promise<CodeSent> {
    const email = normalizeEmail(rawEmail);
    // Aucune adresse de redirection : le modèle « recovery » ne contient que le code (supabase/templates/recovery.html).
    const { error } = await this.sb.auth.resetPasswordForEmail(email);
    if (error) throw toAuthError(error, { step: 'reset_request' });
    return this.sent(`recovery:${email}`, EMAIL_OTP_TTL_MS);
  }

  async resetPassword(rawEmail: string, code: string, newPassword: string): Promise<Session> {
    const email = normalizeEmail(rawEmail);
    checkPassword(newPassword);
    checkCodeFormat(code);
    const { data, error } = await this.sb.auth.verifyOtp({ email, token: code, type: 'recovery' });
    if (error || !data.session) {
      throw toAuthError(error ?? { code: 'otp_expired' }, { step: 'reset', otpExpiresAt: this.expiries.get(`recovery:${email}`), now: this.clock() });
    }
    this.expiries.delete(`recovery:${email}`);
    const upd = await this.sb.auth.updateUser({ password: newPassword });
    if (upd.error) throw toAuthError(upd.error, { step: 'reset' });
    return this.load(upd.data.user ?? data.session.user);
  }

  // ——— Lot B (T4) : Google et Apple, connexion native par jeton d’identité ———

  /**
   * signInWithIdToken : aucune redirection, aucune adresse de retour. Apple : nonce brut (son empreinte SHA-256 a été
   * transmise à Apple). Google : sans nonce (« Skip nonce check », décision B-2). Rattachement : Supabase relie à un
   * compte existant une identité dont l’adresse est vérifiée et identique (docs/supabase-setup.md, §13).
   */
  async signInWithIdToken(input: IdTokenSignIn): Promise<Session> {
    const { data, error } = await this.sb.auth.signInWithIdToken({
      provider: input.provider, token: input.token, ...(input.nonce ? { nonce: input.nonce } : {}),
    });
    if (error || !data.session) throw toAuthError(error ?? { code: 'bad_jwt' }, { step: 'id_token' });
    const user = data.session.user;
    const name = input.fullName?.trim().replace(/\s+/g, ' ');
    if (name) {
      // Nom donné par Apple à la première connexion : il ne remplit qu’un profil encore sans nom (niveau N0, guard_profile).
      await this.sb.from('profiles').update({ full_name: name }).eq('id', user.id).eq('full_name', '');
    }
    return this.load(user);
  }

  // ——— Lot B (T5) : numéro ajouté après coup (changement de téléphone de Supabase Auth) ———

  /** app_config.require_phone (lisible par tout utilisateur connecté) ; absent : exigé (même défaut que le serveur). */
  async phoneRequired(): Promise<boolean> {
    const row = unwrapMaybe(await this.sb.from('app_config').select('value').eq('key', 'require_phone').maybeSingle(), 'auth.requirePhone');
    return (row?.value ?? 'true') === 'true';
  }

  async requestPhoneLink(raw: string): Promise<CodeSent> {
    const phone = normalizePhone(raw);
    await this.requireUser();
    const { error } = await this.sb.auth.updateUser({ phone });
    if (error) throw toAuthError(error, { step: 'phone_link' });
    return this.sent(`phone_change:${phone}`, OTP_TTL_MS);
  }

  async verifyPhoneLink(raw: string, code: string): Promise<Session> {
    const phone = normalizePhone(raw);
    checkCodeFormat(code);
    const { data, error } = await this.sb.auth.verifyOtp({ phone, token: code, type: 'phone_change' });
    if (error) {
      throw toAuthError(error, { step: 'phone_link_verify', otpExpiresAt: this.expiries.get(`phone_change:${phone}`), now: this.clock() });
    }
    this.expiries.delete(`phone_change:${phone}`);
    const { data: fresh } = await this.sb.auth.getUser();
    const user = fresh.user ?? data.user;
    if (!user) throw new AuthError('NOT_AUTHENTICATED', 'Aucune session');
    return this.load(user);
  }

  // ——— Session ———

  /** Profil serveur + préférences de l’appareil → Session de l’application. */
  private async load(user: User): Promise<Session> {
    const row = unwrapMaybe(await this.sb.from('profiles').select('full_name, country, primary_role, push_enabled').eq('id', user.id).maybeSingle(), 'auth.profile');
    const biometric = (await this.prefs.get(BIOMETRIC_KEY)) === '1';
    const fullName = row?.full_name?.trim() ?? '';
    const role = row?.primary_role && PRIMARY_ROLES.includes(row.primary_role) ? (row.primary_role as PrimaryRole) : undefined;
    // Numéro et adresse seulement une fois vérifiés (un changement en attente n’est pas encore le numéro du compte).
    const phone = user.phone && user.phone_confirmed_at ? `+${user.phone.replace(/\D/g, '')}` : '';
    const email = user.email && user.email_confirmed_at ? user.email : undefined;
    return {
      userId: user.id,
      phone,
      ...(email ? { email } : {}),
      // Profil complet seulement si le nom, le pays et le rôle ont été saisis (sinon : écran de profil).
      profile: fullName && row?.country && role ? { fullName, country: row.country, primaryRole: role } : undefined,
      ...(fullName && !(row?.country && role) ? { suggestedName: fullName } : {}),
      biometricEnabled: biometric,
      pushEnabled: row?.push_enabled ?? true,
    };
  }

  private async requireUser(): Promise<User> {
    const { data } = await this.sb.auth.getSession();
    const u = data.session?.user;
    if (!u) throw new AuthError('NOT_AUTHENTICATED', 'Aucune session');
    return u;
  }

  async saveProfile(profile: Profile): Promise<Session> {
    const u = await this.requireUser();
    const fullName = profile.fullName.trim().replace(/\s+/g, ' ');
    if (fullName.length < 2 || !profile.country.trim()) throw new AuthError('PROFILE_INVALID', 'Profil incomplet');
    unwrapMaybe(await this.sb.from('profiles').update({ full_name: fullName, country: profile.country.trim(), primary_role: profile.primaryRole }).eq('id', u.id), 'auth.saveProfile');
    return this.load(u);
  }

  async setBiometric(enabled: boolean): Promise<Session> {
    return this.setPreferences({ biometricEnabled: enabled });
  }

  async setPreferences(p: { biometricEnabled?: boolean; pushEnabled?: boolean }): Promise<Session> {
    const u = await this.requireUser();
    if (p.biometricEnabled !== undefined) await this.prefs.set(BIOMETRIC_KEY, p.biometricEnabled ? '1' : null);
    if (p.pushEnabled !== undefined) unwrapMaybe(await this.sb.from('profiles').update({ push_enabled: p.pushEnabled }).eq('id', u.id), 'auth.preferences');
    return this.load(u);
  }

  /** Session restaurée depuis le stockage chiffré ; hors connexion, null n’est jamais renvoyé à tort (voir l’appelant). */
  async getSession(): Promise<Session | null> {
    const { data } = await this.sb.auth.getSession();
    const u = data.session?.user;
    if (!u) return null;
    return this.load(u);
  }

  async signOut(): Promise<void> {
    // Déconnexion locale même hors connexion ; les abonnements temps réel sont fermés par l’application.
    await this.sb.auth.signOut({ scope: 'local' });
    await this.sb.removeAllChannels();
    await this.prefs.set(BIOMETRIC_KEY, null);
  }
}
