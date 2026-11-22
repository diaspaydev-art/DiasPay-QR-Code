import type { PresentationQr, RequesterRequest } from '@diaspay/api-client';

/**
 * Lot E (T3) : étape d’une vente vue par le commerçant, tirée de sa lecture (requester_requests), rafraîchie en temps réel.
 *   SHOW_QR   demande soumise, aucun client inscrit : le QR est affiché et renouvelé ;
 *   SCANNED   un client a pris le QR en charge (payeur inscrit) ou la demande avance : il décide dans son application ;
 *   PAID      payée (reçu envoyé au client) ;  REJECTED  refusée par le client ;  CANCELLED  annulée ;  CLOSED  échue.
 */
export type SaleStage = 'LOADING' | 'SHOW_QR' | 'SCANNED' | 'PAID' | 'REJECTED' | 'CANCELLED' | 'CLOSED';

export function saleStage(r: RequesterRequest | undefined): SaleStage {
  const tr = r?.tranches[0];
  if (!r || !tr) return 'LOADING';
  if (tr.status === 'PAID' || tr.status === 'REFUNDED') return 'PAID';
  if (tr.status === 'REJECTED') return 'REJECTED';
  if (tr.status === 'CANCELLED' || r.status === 'CANCELLED') return 'CANCELLED';
  if (tr.status === 'EXPIRED' || r.status === 'CLOSED') return 'CLOSED';
  if (tr.status === 'SUBMITTED' && !r.payer) return 'SHOW_QR';
  return 'SCANNED';
}

/**
 * QR en cours de chaque vente, gardé en mémoire seulement (jamais dans l’adresse ni sur le disque) : la référence ne doit
 * circuler que dans le QR affiché. Perdu au redémarrage : l’écran en demande alors un nouveau (l’ancien est révoqué).
 */
const current = new Map<string, PresentationQr>();
export const saleQr = {
  get: (trancheId: string): PresentationQr | undefined => current.get(trancheId),
  set: (trancheId: string, qr: PresentationQr): void => { current.set(trancheId, qr); },
  clear: (trancheId: string): void => { current.delete(trancheId); },
};

/** Le QR doit-il être renouvelé ? Absent, ou expiré à la seconde près (renouvellement automatique, M-06). */
export function needsRenewal(qr: PresentationQr | undefined, now: Date): boolean {
  return !qr || Date.parse(qr.expiresAt) - now.getTime() <= 1000;
}
