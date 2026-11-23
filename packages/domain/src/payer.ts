import type { Currency } from './types';

// Lot C : espace de vérification du payeur. Règles pures partagées par le simulateur, le serveur (miroir SQL) et l’application.

/**
 * Chronologie lisible par une partie (décision 8 du lot C) : seuls ces événements du journal sont montrés, dans cet ordre de
 * survenue ; miroir de _timeline_events (0041 ; TOKEN_ISSUED ajouté par 0048, DOCUMENT_ADDED par 0050, REQUEST_CANCELLED par 0051, événements de témoin par 0054). Tout le reste (devis, simulations, changements techniques) est écarté.
 */
export const TIMELINE_EVENTS = [
  'REQUEST_SUBMITTED', 'TOKEN_ISSUED', 'REQUEST_VIEWED', 'DOCUMENT_VIEWED', 'DOCUMENT_ADDED', 'INFO_REQUESTED', 'INFO_ANSWERED', 'PLAN_ACCEPTED',
  'REQUEST_ACCEPTED', 'PAYMENT_STARTED', 'PAYMENT_SUCCEEDED', 'PAYMENT_FAILED', 'REQUEST_PAID', 'REQUEST_REJECTED',
  'REQUEST_CANCELLED', 'REQUEST_EXPIRED', 'TOKEN_REVOKED', 'TOKEN_REISSUED', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED', 'OPERATION_SUSPENDED',
  'OPERATION_RESUMED', 'TX_VALIDATED', 'TX_CLOSED',
  // Lot F (0054) : événements de témoin, sans contenu (seul le payeur lit la déclaration).
  'WITNESS_INVITED', 'WITNESS_ACCEPTED', 'WITNESS_DECLINED', 'WITNESS_DECLARED', 'WITNESS_REMOVED', 'WITNESS_WAIVED',
] as const;
export type TimelineEvent = (typeof TIMELINE_EVENTS)[number];
export const isTimelineEvent = (e: string): e is TimelineEvent => (TIMELINE_EVENTS as readonly string[]).includes(e);

/** Acteur d’une ligne de chronologie : toujours un rôle, jamais un identifiant ni un nom. */
/** Lot F : WITNESS, témoin désigné par le payeur (jamais une partie de l’opération). */
export const TIMELINE_ACTORS = ['YOU', 'PAYER', 'REQUESTER', 'PROVIDER', 'STAFF', 'SYSTEM', 'WITNESS'] as const;
export type TimelineActor = (typeof TIMELINE_ACTORS)[number];

/**
 * Devise du montant indicatif (décision 3 du lot C) : déduite du pays du profil ; pays inconnu ou devise non prise en charge :
 * la devise de la demande. Aucun choix à l’écran.
 */
const EURO_COUNTRIES = ['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK'];
const CEMAC_COUNTRIES = ['CM', 'CF', 'CG', 'GA', 'GQ', 'TD'];
export const CURRENCY_BY_COUNTRY: Readonly<Record<string, Currency>> = Object.freeze({
  ...Object.fromEntries(EURO_COUNTRIES.map((c) => [c, 'EUR' as Currency])),
  ...Object.fromEntries(CEMAC_COUNTRIES.map((c) => [c, 'XAF' as Currency])),
  US: 'USD',
});
export function payerCurrency(country: string | undefined | null, requestCurrency: Currency): Currency {
  return (country && CURRENCY_BY_COUNTRY[country.trim().toUpperCase()]) || requestCurrency;
}

/** Motifs de refus d’une demande par le payeur (F5-05, décision 5 du lot C) : codes stables, précision facultative. */
export const REJECTION_REASONS = ['NOT_RECOGNISED', 'AMOUNT_MISMATCH', 'INSUFFICIENT_DOCUMENTS', 'OTHER'] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];
export const isRejectionReason = (r: string): r is RejectionReason => (REJECTION_REASONS as readonly string[]).includes(r);
