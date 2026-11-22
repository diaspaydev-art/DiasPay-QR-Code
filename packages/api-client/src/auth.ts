import { DomainError, normalizePhone } from '@diaspay/domain';

export type PrimaryRole = 'PAYER' | 'REQUESTER' | 'PROVIDER';

export interface Profile {
  fullName: string;
  country: string;
  primaryRole: PrimaryRole;
}

export interface Session {
  userId: string;
  /**
   * Numéro vérifié (E.164). Lot B : vide tant qu’un compte entré par e-mail, Google ou Apple n’a pas vérifié de numéro
   * (étape du téléphone imposée si `require_phone`, critère C-05).
   */
  phone: string;
  /** Lot B : adresse e-mail confirmée du compte, s’il en a une. */
  email?: string;
  profile?: Profile;
  /** Lot B : nom déjà connu (Apple, Google) tant que le profil n’est pas complet : pré-remplit l’écran de profil. */
  suggestedName?: string;
  biometricEnabled: boolean;
  /** Préférence « Notifications push » (les vraies notifications viennent plus tard). */
  pushEnabled?: boolean;
  /**
   * Lot C (T7) : simulateur seulement, moment de la dernière vérification d’un code SMS dans cette session (miroir de l’entrée
   * « otp » de la revendication amr du jeton, lue par le serveur pour l’authentification renforcée).
   */
  smsVerifiedAt?: string;
}

/** Lot B (T4) : fournisseurs d’identité, connexion native par jeton (aucune redirection vers l’application). */
export type IdProvider = 'google' | 'apple';
export interface IdTokenSignIn {
  provider: IdProvider;
  /** Jeton d’identité (OIDC) remis par le module natif du fournisseur. */
  token: string;
  /** Apple : nonce brut ; son empreinte SHA-256 a été transmise à Apple. Google : absent (décision B-2). */
  nonce?: string;
  /** Apple ne donne le nom qu’à la première connexion : il pré-remplit le profil s’il est encore vide. */
  fullName?: string;
}

/** Réponse identique qu’un compte existe ou non (critère C-03) : seule l’heure du prochain renvoi possible. */
export interface CodeSent { expiresAt: string; resendAt: string }

/** Contrat d’authentification. MockAuth et SupabaseAuth l’implémentent (suite de contrat commune). */
export interface AuthApi {
  requestOtp(phone: string): Promise<CodeSent>;
  verifyOtp(phone: string, code: string): Promise<Session>;
  saveProfile(profile: Profile): Promise<Session>;
  setBiometric(enabled: boolean): Promise<Session>;
  getSession(): Promise<Session | null>;
  signOut(): Promise<void>;
  /** Lot 3 bis : préférences de sécurité et de notification. */
  setPreferences(p: { biometricEnabled?: boolean; pushEnabled?: boolean }): Promise<Session>;

  // Lot B (T3) : adresse e-mail et mot de passe, codes à 6 chiffres (jamais de lien, critère C-02).
  /**
   * Création d’un compte : un code est envoyé à l’adresse. Même réponse si l’adresse a déjà un compte confirmé (aucun
   * code n’est alors envoyé) : rien ne révèle l’existence d’un compte.
   */
  signUpWithEmail(email: string, password: string): Promise<CodeSent>;
  /** Confirme l’adresse avec le code reçu, puis ouvre la session. */
  verifyEmailCode(email: string, code: string): Promise<Session>;
  /** Renvoie le code de confirmation (minuteur de 60 s). */
  resendEmailCode(email: string): Promise<CodeSent>;
  /**
   * Connexion. Adresse inconnue ou mot de passe erroné : INVALID_CREDENTIALS, même message. Adresse non confirmée avec
   * le bon mot de passe : EMAIL_NOT_CONFIRMED (l’écran propose la saisie du code).
   */
  signInWithPassword(email: string, password: string): Promise<Session>;
  /** Mot de passe oublié : même réponse que l’adresse ait un compte ou non (critère C-03). */
  requestPasswordReset(email: string): Promise<CodeSent>;
  /** Code de réinitialisation et nouveau mot de passe : la session est ouverte avec le nouveau mot de passe. */
  resetPassword(email: string, code: string, newPassword: string): Promise<Session>;

  // Lot B (T4) : Google et Apple.
  /**
   * Connexion par jeton d’identité. Une adresse déjà confirmée sur un autre mode de connexion mène au même compte
   * (rattachement automatique de Supabase) ; un conflit répond ACCOUNT_CONFLICT, avec un message explicite.
   */
  signInWithIdToken(input: IdTokenSignIn): Promise<Session>;

  // Lot B (T5) : numéro vérifié exigé quel que soit le mode de connexion (critères C-05, C-07, C-08).
  /** Réglage require_phone du serveur (app_config) : l’étape du téléphone s’impose tant que la session n’a pas de numéro. */
  phoneRequired(): Promise<boolean>;
  /**
   * Ajout d’un numéro au compte connecté (changement de téléphone de Supabase) : un code est envoyé par SMS.
   * Numéro déjà vérifié sur un autre compte : PHONE_UNAVAILABLE, sans rien révéler de cet autre compte.
   */
  requestPhoneLink(phone: string): Promise<CodeSent>;
  /** Vérifie le code : le numéro devient celui du compte (recopié dans le profil, invitations en attente rattachées). */
  verifyPhoneLink(phone: string, code: string): Promise<Session>;
}

/** Code OTP accepté par la simulation. Passer `code: null` à MockAuth pour le désactiver (code aléatoire). */
export const MOCK_OTP_CODE = '123456';
export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 5 * 60_000;
export const OTP_RESEND_MS = 60_000;
/** Lot B : validité du code reçu par e-mail, comme Supabase (`otp_expiry` = 3 600 s, supabase/config.toml). */
export const EMAIL_OTP_TTL_MS = 60 * 60_000;
/** Lot B : longueur minimale du mot de passe (app_config.password_min_length, password_min_length du projet). */
export const PASSWORD_MIN_LENGTH = 10;

export type AuthErrorCode =
  | 'PHONE_INVALID' | 'OTP_FORMAT' | 'OTP_NOT_REQUESTED' | 'OTP_WRONG' | 'OTP_EXPIRED' | 'OTP_LOCKED'
  | 'OTP_RESEND_TOO_SOON' | 'NOT_AUTHENTICATED' | 'PROFILE_INVALID'
  // Lot B (T3)
  | 'EMAIL_INVALID' | 'PASSWORD_TOO_SHORT' | 'PASSWORD_SAME' | 'INVALID_CREDENTIALS' | 'EMAIL_NOT_CONFIRMED' | 'EMAIL_UNAVAILABLE'
  // Lot B (T4)
  | 'ACCOUNT_CONFLICT' | 'PROVIDER_UNAVAILABLE' | 'ID_TOKEN_INVALID'
  // Lot B (T5)
  | 'PHONE_UNAVAILABLE' | 'SMS_UNAVAILABLE';

/** Erreur d’authentification : une DomainError avec un code stable et des détails exploitables par l’écran. */
export class AuthError extends DomainError {
  constructor(
    code: AuthErrorCode,
    message: string,
    public readonly details: { remaining?: number; lockedUntil?: string; resendAt?: string } = {},
  ) {
    super(code, message);
  }
}

// Normalisation des numéros : déplacée dans @diaspay/domain (partagée avec la création d’un besoin).
export { composePhone, isValidPhone, normalizePhone } from '@diaspay/domain';

/** Lot B : adresse ramenée en minuscules, sans espaces ; EMAIL_INVALID si elle n’a pas la forme nom@domaine.ext. */
export function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new AuthError('EMAIL_INVALID', 'Adresse e-mail invalide');
  return email;
}

/** Lot B : longueur minimale (le serveur l’applique aussi : weak_password). */
export function checkPassword(password: string): void {
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new AuthError('PASSWORD_TOO_SHORT', `Le mot de passe comporte au moins ${PASSWORD_MIN_LENGTH} caractères`);
  }
}

export function checkCodeFormat(code: string): void {
  if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code)) throw new AuthError('OTP_FORMAT', `Le code comporte ${OTP_LENGTH} chiffres`);
}

// Lot X-C (T9) : aligné sur D5 et sur Supabase Auth — un code erroné répond OTP_WRONG, sans nombre d’essais restants ni
// verrouillage par numéro (Supabase limite le débit par IP : OTP_LOCKED sans heure, non simulé ici).
interface OtpState {
  code?: string;
  expiresAt?: number;
  resendAt?: number;
}

/** Compte simulé : identifiant, numéro vérifié, adresse (confirmée ou non) et préférences. */
interface Account {
  id: string;
  phone?: string;
  email?: string;
  emailConfirmed: boolean;
  password?: string;
  profile?: Profile;
  /** Nom connu avant le profil complet (donné par Apple ou Google). */
  name?: string;
  biometricEnabled: boolean;
  pushEnabled: boolean;
  /** Lot C (T7) : dernière vérification d’un code SMS (authentification renforcée). */
  smsAt?: string;
}

export interface MockAuthOptions {
  clock?: () => Date;
  /** Lot B (T5) : réglage require_phone simulé (défaut vrai, comme app_config). */
  requirePhone?: boolean;
  /** Code accepté. `null` : code aléatoire non communiqué (lisible par `peekCode` en test). */
  code?: string | null;
  /** Session à restaurer (lue depuis le stockage de l’appareil). */
  session?: Session | null;
}

/** Clé d’un code en attente : par canal (SMS, confirmation d’adresse, réinitialisation). */
type OtpKey = `sms:${string}` | `signup:${string}` | `recovery:${string}`;

export class MockAuth implements AuthApi {
  protected readonly clock: () => Date;
  private readonly fixedCode: string | null;
  protected session: Session | null;
  private readonly otps = new Map<string, OtpState>();
  /** Annuaire simulé : un utilisateur qui se reconnecte retrouve son compte (par numéro ou par adresse). */
  protected readonly accounts = new Map<string, Account>();
  private seq = 0;
  private readonly requirePhoneSetting: boolean;

  constructor(opts: MockAuthOptions = {}) {
    this.clock = opts.clock ?? (() => new Date());
    this.requirePhoneSetting = opts.requirePhone ?? true;
    this.fixedCode = opts.code === undefined ? MOCK_OTP_CODE : opts.code;
    this.session = opts.session ?? null;
    if (this.session) {
      const s = this.session;
      this.accounts.set(s.userId, {
        id: s.userId, phone: s.phone || undefined, email: s.email, emailConfirmed: !!s.email, profile: s.profile,
        biometricEnabled: s.biometricEnabled, pushEnabled: s.pushEnabled ?? true,
      });
    }
  }

  protected now(): number { return this.clock().getTime(); }
  protected iso(ms: number): string { return new Date(ms).toISOString(); }
  protected byPhone(phone: string): Account | undefined { return [...this.accounts.values()].find((a) => a.phone === phone); }
  protected byEmail(email: string): Account | undefined { return [...this.accounts.values()].find((a) => a.email === email); }

  private stateFor(key: string): OtpState {
    let st = this.otps.get(key);
    if (!st) { st = {}; this.otps.set(key, st); }
    return st;
  }

  /** Nouveau code (minuteur de renvoi de 60 s) ; `send: false` : même réponse, aucun code (compte à ne pas révéler). */
  protected issue(key: OtpKey | `phone_change:${string}`, ttlMs: number, send = true): CodeSent {
    const st = this.stateFor(key);
    const now = this.now();
    if (st.resendAt !== undefined && now < st.resendAt) {
      throw new AuthError('OTP_RESEND_TOO_SOON', 'Patientez avant de renvoyer un code', { resendAt: this.iso(st.resendAt) });
    }
    st.code = send ? this.fixedCode ?? String(Math.floor(Math.random() * 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0') : undefined;
    st.expiresAt = send ? now + ttlMs : undefined;
    st.resendAt = now + OTP_RESEND_MS;
    return { expiresAt: this.iso(now + ttlMs), resendAt: this.iso(st.resendAt) };
  }

  /** Vérifie un code ; `hideUnknown` : un code jamais envoyé répond OTP_WRONG (pas de révélation, comme Supabase). */
  protected consume(key: OtpKey | `phone_change:${string}`, code: string, hideUnknown: boolean): void {
    checkCodeFormat(code);
    const st = this.stateFor(key);
    if (st.code === undefined || st.expiresAt === undefined) {
      if (hideUnknown) throw new AuthError('OTP_WRONG', 'Code incorrect');
      throw new AuthError('OTP_NOT_REQUESTED', 'Aucun code envoyé à ce numéro');
    }
    if (this.now() >= st.expiresAt) {
      st.code = undefined;
      throw new AuthError('OTP_EXPIRED', 'Le code a expiré');
    }
    if (code !== st.code) throw new AuthError('OTP_WRONG', 'Code incorrect');   // D5 : ni compteur ni verrouillage
    this.otps.delete(key);
  }

  protected open(a: Account): Session {
    this.session = {
      userId: a.id, phone: a.phone ?? '', ...(a.email && a.emailConfirmed ? { email: a.email } : {}),
      profile: a.profile, ...(!a.profile && a.name ? { suggestedName: a.name } : {}),
      biometricEnabled: a.biometricEnabled, pushEnabled: a.pushEnabled, ...(a.smsAt ? { smsVerifiedAt: a.smsAt } : {}),
    };
    return { ...this.session };
  }

  protected newAccount(over: Partial<Account>): Account {
    const a: Account = { id: `u-mail-${++this.seq}`, emailConfirmed: false, biometricEnabled: false, pushEnabled: true, ...over };
    this.accounts.set(a.id, a);
    return a;
  }

  async requestOtp(raw: string) {
    return this.issue(`sms:${normalizePhone(raw)}`, OTP_TTL_MS);
  }

  async verifyOtp(raw: string, code: string) {
    const phone = normalizePhone(raw);
    this.consume(`sms:${phone}`, code, false);
    // Un numéro déjà rattaché à un compte (créé par e-mail puis vérifié) ouvre ce même compte.
    const a = this.byPhone(phone) ?? this.newAccount({ id: `u-${phone.slice(1)}`, phone });
    a.smsAt = new Date(this.now()).toISOString();
    return this.open(a);
  }

  // ——— Lot B (T3) : e-mail et mot de passe ———

  async signUpWithEmail(rawEmail: string, password: string) {
    const email = normalizeEmail(rawEmail);
    checkPassword(password);
    const known = this.byEmail(email);
    if (known?.emailConfirmed) return this.issue(`signup:${email}`, EMAIL_OTP_TTL_MS, false);   // rien d’envoyé, même réponse
    const a = known ?? this.newAccount({ email });
    a.password = password;
    return this.issue(`signup:${email}`, EMAIL_OTP_TTL_MS);
  }

  async verifyEmailCode(rawEmail: string, code: string) {
    const email = normalizeEmail(rawEmail);
    this.consume(`signup:${email}`, code, true);
    const a = this.byEmail(email);
    if (!a) throw new AuthError('OTP_WRONG', 'Code incorrect');
    a.emailConfirmed = true;
    return this.open(a);
  }

  async resendEmailCode(rawEmail: string) {
    const email = normalizeEmail(rawEmail);
    const a = this.byEmail(email);
    return this.issue(`signup:${email}`, EMAIL_OTP_TTL_MS, !!a && !a.emailConfirmed);
  }

  async signInWithPassword(rawEmail: string, password: string) {
    const email = normalizeEmail(rawEmail);
    const a = this.byEmail(email);
    if (!a || !a.password || a.password !== password) throw new AuthError('INVALID_CREDENTIALS', 'Adresse ou mot de passe incorrect');
    if (!a.emailConfirmed) throw new AuthError('EMAIL_NOT_CONFIRMED', 'Adresse e-mail non confirmée');
    return this.open(a);
  }

  async requestPasswordReset(rawEmail: string) {
    const email = normalizeEmail(rawEmail);
    const a = this.byEmail(email);
    return this.issue(`recovery:${email}`, EMAIL_OTP_TTL_MS, !!a?.emailConfirmed);
  }

  async resetPassword(rawEmail: string, code: string, newPassword: string) {
    const email = normalizeEmail(rawEmail);
    checkPassword(newPassword);
    this.consume(`recovery:${email}`, code, true);
    const a = this.byEmail(email);
    if (!a) throw new AuthError('OTP_WRONG', 'Code incorrect');
    if (a.password === newPassword) throw new AuthError('PASSWORD_SAME', 'Choisissez un mot de passe différent de l’ancien');
    a.password = newPassword;
    return this.open(a);
  }

  // ——— Lot B (T4) : Google et Apple ———

  /**
   * Jeton simulé : « mock-id:<fournisseur>:<adresse> » (adresse vérifiée par le fournisseur). Même rattachement que
   * Supabase : une adresse confirmée ouvre le compte existant ; une adresse inscrite mais jamais confirmée est un conflit
   * (le compte par mot de passe n’est pas pris par le fournisseur sans preuve).
   */
  async signInWithIdToken(input: IdTokenSignIn) {
    const m = /^mock-id:(google|apple):(.+)$/.exec(input.token);
    if (!m || m[1] !== input.provider) throw new AuthError('ID_TOKEN_INVALID', 'Jeton d’identité refusé');
    if (input.provider === 'apple' && !input.nonce) throw new AuthError('ID_TOKEN_INVALID', 'Nonce manquant');
    const email = normalizeEmail(m[2]!);
    const known = this.byEmail(email);
    if (known && !known.emailConfirmed) throw new AuthError('ACCOUNT_CONFLICT', 'Adresse en attente de confirmation sur un autre compte');
    const a = known ?? this.newAccount({ email, emailConfirmed: true });
    const name = input.fullName?.trim().replace(/\s+/g, ' ');
    if (name && !a.profile && !a.name) a.name = name;
    return this.open(a);
  }

  // ——— Lot B (T5) : numéro ajouté après coup ———

  async phoneRequired() { return this.requirePhoneSetting; }

  async requestPhoneLink(raw: string) {
    const a = this.requireAccount();
    const phone = normalizePhone(raw);
    const owner = this.byPhone(phone);
    if (owner && owner.id !== a.id) throw new AuthError('PHONE_UNAVAILABLE', 'Ce numéro ne peut pas être ajouté à ce compte');
    return this.issue(`phone_change:${a.id}:${phone}`, OTP_TTL_MS);
  }

  async verifyPhoneLink(raw: string, code: string) {
    const a = this.requireAccount();
    const phone = normalizePhone(raw);
    this.consume(`phone_change:${a.id}:${phone}`, code, false);
    const owner = this.byPhone(phone);
    if (owner && owner.id !== a.id) throw new AuthError('PHONE_UNAVAILABLE', 'Ce numéro ne peut pas être ajouté à ce compte');
    a.phone = phone;
    return this.open(a);
  }

  // ——— Profil et préférences ———

  protected requireAccount(): Account {
    const a = this.session && this.accounts.get(this.session.userId);
    if (!a) throw new AuthError('NOT_AUTHENTICATED', 'Aucune session');
    return a;
  }

  async saveProfile(profile: Profile) {
    const a = this.requireAccount();
    const fullName = profile.fullName.trim().replace(/\s+/g, ' ');
    if (fullName.length < 2 || !profile.country.trim()) throw new AuthError('PROFILE_INVALID', 'Profil incomplet');
    a.profile = { ...profile, fullName };
    return this.open(a);
  }

  async setBiometric(enabled: boolean) {
    return this.setPreferences({ biometricEnabled: enabled });
  }

  async setPreferences(p: { biometricEnabled?: boolean; pushEnabled?: boolean }) {
    const a = this.requireAccount();
    if (p.biometricEnabled !== undefined) a.biometricEnabled = p.biometricEnabled;
    if (p.pushEnabled !== undefined) a.pushEnabled = p.pushEnabled;
    return this.open(a);
  }

  async getSession() {
    return this.session ? { ...this.session } : null;
  }

  async signOut() {
    this.session = null;
  }

  /** Test uniquement : code SMS en attente pour un numéro. */
  peekCode(raw: string): string | undefined {
    return this.otps.get(`sms:${normalizePhone(raw)}`)?.code;
  }

  /** Test uniquement : code SMS d’ajout de numéro pour le compte connecté. */
  peekPhoneLinkCode(raw: string): string | undefined {
    return this.session ? this.otps.get(`phone_change:${this.session.userId}:${normalizePhone(raw)}`)?.code : undefined;
  }

  /** Test uniquement : code en attente pour une adresse (confirmation ou réinitialisation). */
  peekEmailCode(rawEmail: string, kind: 'signup' | 'recovery' = 'signup'): string | undefined {
    return this.otps.get(`${kind}:${normalizeEmail(rawEmail)}`)?.code;
  }
}
