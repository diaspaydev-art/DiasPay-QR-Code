import type { PaymentQuote, RequestView, TimelineEntry } from '@diaspay/api-client';

// Lot C (T5, T6) : devis, refus et suivi du paiement côté payeur. Logique pure (sans React Native), testée.

/** Montant à afficher sur le bouton « Payer » : total débité ; sinon, en développement, le débit sans frais (dev_only). */
export function payableAmount(q: PaymentQuote): number | null {
  return q.totalDebitMinor ?? q.devOnlyTotalMinor ?? null;
}

/** Secondes restantes avant l’échéance du devis (0 : expiré). */
export function secondsLeft(expiresAt: string, now: Date): number {
  return Math.max(0, Math.floor((Date.parse(expiresAt) - now.getTime()) / 1000));
}
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Taux affiché « 1 {devise débitée} = x {devise de la demande} », à partir du taux du serveur (unités débitées pour une unité
 * de la demande) ; null quand il n’y a pas de change.
 */
export function inverseRate(q: PaymentQuote): number | null {
  if (q.debitCurrency === q.requestCurrency) return null;
  const r = Number(q.rate);
  return r > 0 ? 1 / r : null;
}

/** Message d’un refus de paiement : clé, paramètres et action proposée (P-05). Aucun chiffre de plafond n’est affiché. */
export interface PayRefusal { key: string; params?: Record<string, string>; action?: 'requote' | 'levels' | 'addPhone' | 'back' }
export function payRefusal(e: unknown): PayRefusal {
  const err = e as { code?: string; details?: { status?: string; reason?: string | null } };
  switch (err?.code) {
    case 'NOT_PAYABLE': {
      const s = err.details?.status;
      if (s === 'PAID' || s === 'ACCEPTED') return { key: s === 'PAID' ? 'payRefused_PAID' : 'err_PAYMENT_IN_PROGRESS', action: 'back' };
      if (s === 'CANCELLED' || s === 'REJECTED') return { key: 'payRefused_CANCELLED', action: 'back' };
      if (s === 'EXPIRED') return { key: 'err_REQUEST_EXPIRED', action: 'back' };
      return { key: 'err_NOT_PAYABLE', action: 'back' };
    }
    case 'TOKEN_REVOKED':
      return err.details?.reason ? { key: 'payRefused_TOKEN_REASON', params: { reason: err.details.reason }, action: 'back' } : { key: 'payRefused_TOKEN', action: 'back' };
    case 'QUOTE_EXPIRED': case 'QUOTE_USED': case 'QUOTE_INVALID':
      return { key: `err_${err.code}`, action: 'requote' };
    case 'LIMIT_EXCEEDED': case 'LIMITS_NOT_CONFIGURED':
      return { key: `err_${err.code}`, action: 'levels' };
    case 'PHONE_REQUIRED':
      return { key: 'err_PHONE_REQUIRED', action: 'addPhone' };
    case 'OPERATION_SUSPENDED': case 'REQUEST_EXPIRED': case 'REQUEST_ON_HOLD': case 'TX_NOT_ACTIVE':
      return { key: `err_${err.code}`, action: 'back' };
    default:
      return { key: err?.code ? `err_${err.code}` : 'err_generic' };
  }
}

/** Étape du paiement vue par le payeur (F5-09) : en cours, payée, ou échec (le partenaire a refusé, aucun débit). */
export type PayPhase = 'IN_PROGRESS' | 'PAID' | 'FAILED' | 'OTHER';
export function payPhase(v: RequestView): PayPhase {
  if (v.status === 'PAID' || v.status === 'REFUNDED') return 'PAID';
  if (v.status === 'ACCEPTED') return 'IN_PROGRESS';
  const pay = v.timeline.filter((e: TimelineEntry) => e.trancheId === v.trancheId
    && (e.event === 'PAYMENT_STARTED' || e.event === 'PAYMENT_FAILED' || e.event === 'REQUEST_PAID'));
  return v.status === 'SUBMITTED' && pay.at(-1)?.event === 'PAYMENT_FAILED' ? 'FAILED' : 'OTHER';
}
