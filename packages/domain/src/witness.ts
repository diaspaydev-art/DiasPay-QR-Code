import { levelRank } from './enrolment';
import type { EnrolmentLevel } from './enrolment';
import { MESSAGE_MAX, messageError } from './requests';

// Lot F : témoins (parcours 10 ; critères W-01 à W-07). Règles pures partagées par le simulateur, le serveur (miroir de
// 0054) et l’application. Une déclaration de témoin n’est jamais une certification (W-05).

/** Statuts du modèle cible v2 : invitation, réponse, puis nature de la déclaration (immuable). */
export const WITNESS_STATUSES = ['INVITED', 'ACCEPTED', 'DECLINED', 'CONFIRMED', 'PARTIAL', 'ANOMALY', 'REFUSED'] as const;
export type WitnessStatus = (typeof WITNESS_STATUSES)[number];
/**
 * Nature de la déclaration : « Je confirme », « Je confirme en partie », « Je signale une anomalie », « Je ne peux pas
 * confirmer » (W-04). Aucune ne vaut certification.
 */
export const WITNESS_OUTCOMES = ['CONFIRMED', 'PARTIAL', 'ANOMALY', 'REFUSED'] as const;
export type WitnessOutcome = (typeof WITNESS_OUTCOMES)[number];
export const isWitnessOutcome = (s: string): s is WitnessOutcome => (WITNESS_OUTCOMES as readonly string[]).includes(s);

/** Consentement du témoin (décision D) : version à valider par le conseil juridique (paramètre ouvert). */
export const WITNESS_CONSENT_PURPOSE = 'WITNESS_DECLARATION';
export const WITNESS_CONSENT_VERSION = 'temoin-2026-11-22';
/** Texte exact publié dans consent_texts (0054) pour cette version : la case que le témoin coche. */
export const WITNESS_CONSENT_TEXT = {
  fr: 'Je comprends que ma déclaration n’est pas une certification officielle. Elle est conservée par DiasPay et transmise au payeur qui m’a désigné.',
  en: 'I understand that my statement is not an official certification. DiasPay keeps it and shares it with the payer who named me.',
} as const;
/** Identité vérifiée exigée dès l’acceptation (décision E). */
export const WITNESS_MIN_LEVEL: EnrolmentLevel = 'N1';
/** Pièces d’une déclaration : 3 au plus, comme une réponse à une question (lot D). */
export const WITNESS_MAX_FILES = 3;

/** Le témoin a-t-il rendu sa déclaration ? */
export const isWitnessDeclared = (s: WitnessStatus): boolean => isWitnessOutcome(s);

export interface WitnessState { status: WitnessStatus; blocking: boolean; removed: boolean }
/**
 * Témoin bloquant sans réponse : il retient le paiement (K2, W-06). Une déclaration, quelle que soit sa nature, ou un refus
 * de l’invitation lève l’attente ; un témoin retiré ou « non attendu » ne bloque plus.
 */
export const witnessAwaited = (w: WitnessState): boolean => w.blocking && !w.removed && (w.status === 'INVITED' || w.status === 'ACCEPTED');
export const witnessesPending = (ws: readonly WitnessState[]): number => ws.filter(witnessAwaited).length;
/** Le payeur peut retirer le témoin ou ne plus l’attendre tant qu’aucune déclaration n’est arrivée (décision C). */
export const witnessChangeable = (w: WitnessState): boolean => !w.removed && (w.status === 'INVITED' || w.status === 'ACCEPTED');

export interface WitnessAcceptInput {
  /** true : « J’ai un lien… » ; false : « Je n’ai aucun lien… » (cases exclusives, décision B) ; null : aucune cochée. */
  hasLink: boolean | null;
  linkDetail?: string;
  /** « Je comprends que ma déclaration n’est pas une certification officielle. » */
  notCertification: boolean;
}
/** Miroir de accept_witness : même ordre de contrôles, mêmes codes. */
export function witnessAcceptError(level: EnrolmentLevel | undefined, input: WitnessAcceptInput): 'ENROLMENT_REQUIRED' | 'VALIDATION' | 'CONSENT_REQUIRED' | null {
  if (levelRank(level) < levelRank(WITNESS_MIN_LEVEL)) return 'ENROLMENT_REQUIRED';
  const detail = (input.linkDetail ?? '').trim();
  if (input.hasLink === null) return 'VALIDATION';
  if (!input.hasLink && detail) return 'VALIDATION';
  if (detail.length > MESSAGE_MAX) return 'VALIDATION';
  if (!input.notCertification) return 'CONSENT_REQUIRED';
  return null;
}

/** Miroir de submit_witness_statement (avant l’envoi des fichiers). */
export function witnessStatementError(outcome: string | null | undefined, statement: string, fileCount: number): 'VALIDATION' | 'REASON_REQUIRED' | 'TOO_MANY_FILES' | null {
  if (!outcome || !isWitnessOutcome(outcome)) return 'VALIDATION';
  const m = messageError(statement);
  if (m) return m;
  if (fileCount > WITNESS_MAX_FILES) return 'TOO_MANY_FILES';
  return null;
}
