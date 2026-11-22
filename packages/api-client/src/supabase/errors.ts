import { DomainError, isErrorCode } from '@diaspay/domain';
import { ApiError } from '../need';
import { AuthError } from '../auth';

/** Journal des erreurs inattendues : jamais affichées brutes, toujours tracées. Remplaçable (Sentry…). */
export type ErrorLogger = (context: string, error: unknown) => void;
let logger: ErrorLogger = (context, error) => {
  // eslint-disable-next-line no-console
  console.warn(`[diaspay] ${context}`, error);
};
export function setErrorLogger(l: ErrorLogger): void { logger = l; }

/** Forme commune des erreurs PostgREST / Storage / Auth. */
interface RawError { code?: string; message?: string; details?: string | null; hint?: string | null; status?: number; name?: string }

function isNetworkError(e: RawError): boolean {
  const m = `${e.name ?? ''} ${e.message ?? ''}`;
  return /Network request failed|Failed to fetch|fetch failed|NetworkError|Load failed|ERR_INTERNET_DISCONNECTED/i.test(m)
    || e.name === 'AuthRetryableFetchError';
}

/** Détails exploitables par l’écran, tirés de « detail » (format fixé par 0005). */
function detailsFor(code: string, detail: string | null | undefined): Record<string, unknown> {
  if (!detail) return {};
  if (code === 'DOCUMENT_REQUIRED') return { kind: detail };
  // Lot C (T6) : raison précise d’un refus de paiement (statut de la demande, motif de révocation).
  if (code === 'PLAN_SUM_MISMATCH' || code === 'NOT_PAYABLE' || code === 'TOKEN_REVOKED') {
    try { return JSON.parse(detail) as Record<string, unknown>; } catch { return {}; }
  }
  return {};
}

/**
 * Toute erreur du serveur devient une DomainError à code stable, lu dans « hint » (errcode P0001).
 * Une erreur réseau devient OFFLINE ; toute autre erreur sans code reconnu devient UNEXPECTED, journalisée.
 */
export function toDomainError(error: unknown, context = 'supabase'): DomainError {
  if (error instanceof DomainError) return error;
  const e = (error ?? {}) as RawError;
  if (e.hint && isErrorCode(e.hint)) return new ApiError(e.hint, e.message ?? e.hint, detailsFor(e.hint, e.details));
  if (isNetworkError(e)) return new ApiError('OFFLINE', 'Hors connexion');
  // Droit refusé par RLS sur une écriture directe : traité comme introuvable, sans divulguer l’existence de la ligne.
  if (e.code === '42501') { logger(context, error); return new ApiError('NOT_FOUND', 'Accès refusé'); }
  logger(context, error);
  return new ApiError('UNEXPECTED', 'Erreur inattendue');
}

/** Lève l’erreur convertie si la réponse Supabase en porte une ; une réponse vide est inattendue. */
export function unwrap<R extends { data: unknown; error: unknown }>(res: R, context: string): NonNullable<R['data']> {
  if (res.error) throw toDomainError(res.error, context);
  if (res.data === null) { logger(context, 'réponse vide'); throw new ApiError('UNEXPECTED', 'Réponse vide'); }
  return res.data as NonNullable<R['data']>;
}

/** Comme unwrap, mais une absence de ligne (maybeSingle, jsonb null) est une réponse normale. */
export function unwrapMaybe<R extends { data: unknown; error: unknown }>(res: R, context: string): NonNullable<R['data']> | null {
  if (res.error) throw toDomainError(res.error, context);
  return (res.data ?? null) as NonNullable<R['data']> | null;
}

/** Étape d’authentification : précise la traduction d’une erreur de Supabase Auth. */
export type AuthStep = 'request' | 'verify' | 'signup' | 'email_verify' | 'signin' | 'reset_request' | 'reset' | 'resend' | 'id_token'
  | 'phone_link' | 'phone_link_verify';

/**
 * Erreurs de Supabase Auth → codes de l’application (décision D5 ; lot B pour l’e-mail).
 * Supabase ne distingue pas un code erroné d’un code expiré (`otp_expired` dans les deux cas) et ne
 * compte pas les essais : l’application tranche avec l’heure d’expiration locale, sans nombre d’essais restants.
 * Lot B (C-03) : aucune traduction ne révèle qu’une adresse a un compte (user_already_exists est absorbé par l’appelant).
 */
export function toAuthError(error: unknown, ctx: { step: AuthStep; otpExpiresAt?: number; now?: number }): DomainError {
  const e = (error ?? {}) as RawError;
  const now = ctx.now ?? Date.now();
  switch (e.code) {
    case 'otp_expired':
      if (ctx.otpExpiresAt !== undefined && now >= ctx.otpExpiresAt) return new AuthError('OTP_EXPIRED', 'Le code a expiré');
      return new AuthError('OTP_WRONG', 'Code incorrect');
    case 'invalid_credentials':
      if (ctx.step === 'signin') return new AuthError('INVALID_CREDENTIALS', 'Adresse ou mot de passe incorrect');
      if (ctx.otpExpiresAt !== undefined && now >= ctx.otpExpiresAt) return new AuthError('OTP_EXPIRED', 'Le code a expiré');
      return new AuthError('OTP_WRONG', 'Code incorrect');
    case 'email_not_confirmed':
      return new AuthError('EMAIL_NOT_CONFIRMED', 'Adresse e-mail non confirmée');
    case 'weak_password':
      return new AuthError('PASSWORD_TOO_SHORT', 'Mot de passe trop court');
    case 'same_password':
      return new AuthError('PASSWORD_SAME', 'Choisissez un mot de passe différent de l’ancien');
    case 'email_address_invalid':
      return new AuthError('EMAIL_INVALID', 'Adresse e-mail invalide');
    case 'email_address_not_authorized':
    case 'email_provider_disabled':
      // Service d’e-mail de développement (réservé aux membres de l’équipe) ou fournisseur désactivé.
      return new AuthError('EMAIL_UNAVAILABLE', 'Envoi d’e-mail indisponible');
    case 'over_sms_send_rate_limit':
    case 'over_email_send_rate_limit':
      return new AuthError('OTP_RESEND_TOO_SOON', 'Patientez avant de renvoyer un code');
    case 'over_request_rate_limit':
      return new AuthError('OTP_LOCKED', 'Trop de tentatives');
    case 'validation_failed':
    case 'phone_provider_disabled':
      if (ctx.step === 'request' && /phone/i.test(e.message ?? '')) return new AuthError('PHONE_INVALID', 'Numéro invalide');
      if (/email/i.test(e.message ?? '')) return new AuthError('EMAIL_INVALID', 'Adresse e-mail invalide');
      break;
    // Lot B (T5) : numéro déjà vérifié sur un autre compte (sans rien révéler de ce compte).
    case 'sms_send_failed':
      // Fournisseur SMS en échec (ou numéro hors de la liste des numéros de test en développement).
      logger(`auth.${ctx.step}`, error);
      return new AuthError('SMS_UNAVAILABLE', 'Envoi du SMS impossible');
    case 'phone_exists':
      return new AuthError('PHONE_UNAVAILABLE', 'Ce numéro ne peut pas être ajouté à ce compte');
    // Lot B (T4) : Google et Apple.
    case 'identity_already_exists':
    case 'email_exists':
    case 'user_already_exists':
      if (ctx.step === 'id_token') return new AuthError('ACCOUNT_CONFLICT', 'Identité déjà rattachée à un autre compte');
      break;
    case 'provider_disabled':
    case 'oauth_provider_not_supported':
      return new AuthError('PROVIDER_UNAVAILABLE', 'Fournisseur non configuré');
    case 'session_not_found':
    case 'refresh_token_not_found':
    case 'bad_jwt':
      return new AuthError('NOT_AUTHENTICATED', 'Session expirée');
    default:
      break;
  }
  // Numéro écrit autrement mais déjà porté par un autre profil : le déclencheur (0037) annule la mise à jour, Supabase
  // répond une erreur de base de données sans détail.
  if (ctx.step === 'phone_link_verify' && (e.status === 500 || e.code === 'unexpected_failure')) {
    logger('auth.phone_link_verify', error);
    return new AuthError('PHONE_UNAVAILABLE', 'Ce numéro ne peut pas être ajouté à ce compte');
  }
  if (ctx.step === 'phone_link' && /phone/i.test(e.message ?? '') && e.code === 'validation_failed') return new AuthError('PHONE_INVALID', 'Numéro invalide');
  if (ctx.step === 'id_token') {
    if (/not enabled|disabled|unsupported/i.test(e.message ?? '')) return new AuthError('PROVIDER_UNAVAILABLE', 'Fournisseur non configuré');
    if (e.status === 400 || e.code === 'bad_jwt' || /nonce|audience|id.?token|expired/i.test(e.message ?? '')) {
      logger('auth.id_token', error);
      return new AuthError('ID_TOKEN_INVALID', 'Jeton d’identité refusé');
    }
  }
  if (e.status === 429) return new AuthError('OTP_LOCKED', 'Trop de tentatives');
  if (isNetworkError(e)) return new ApiError('OFFLINE', 'Hors connexion');
  logger(`auth.${ctx.step}`, error);
  return new ApiError('UNEXPECTED', 'Erreur inattendue');
}
