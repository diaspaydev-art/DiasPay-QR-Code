import { isOverdue } from './tracking';
import type { PaymentRequestStatus, TxStatus } from './types';

// Lot D : suivi du demandeur. Règles pures partagées par le simulateur, le serveur (miroir SQL) et l’application.

/** Groupes du tableau de bord du demandeur (P4, décision 3 du lot D). */
export const DASHBOARD_GROUPS = ['TO_DO', 'IN_PROGRESS', 'DONE'] as const;
export type DashboardGroup = (typeof DASHBOARD_GROUPS)[number];

/** Opération terminée : close, annulée (y compris rejetée par la revue du bureau), refusée, échue. */
export const DONE_TX_STATUSES: readonly TxStatus[] = ['CLOSED', 'CANCELLED'];   // (le serveur range aussi les anciens statuts REJECTED et EXPIRED)

/**
 * Groupe d’une opération (miroir de requester_requests, 0049) : terminée → DONE ; une question en cours ou une échéance en
 * retard → TO_DO ; sinon IN_PROGRESS.
 */
export function dashboardGroup(txStatus: TxStatus, tranches: ReadonlyArray<{ status: PaymentRequestStatus; dueDate?: string }>, now: Date): DashboardGroup {
  if (DONE_TX_STATUSES.includes(txStatus)) return 'DONE';
  if (tranches.some((r) => r.status === 'INFO_REQUESTED' || isOverdue(r.status, r.dueDate, now))) return 'TO_DO';
  return 'IN_PROGRESS';
}

/**
 * Demande mise en avant pour une opération (fiche de suivi, ligne du tableau de bord) : la question en cours, sinon la
 * première en retard, sinon la première ouverte (soumise, reçue, acceptée), sinon la première programmée, sinon la dernière.
 */
export function featuredTrancheIndex(tranches: ReadonlyArray<{ status: PaymentRequestStatus; dueDate?: string }>, now: Date): number {
  const find = (p: (r: { status: PaymentRequestStatus; dueDate?: string }) => boolean) => tranches.findIndex(p);
  for (const i of [
    find((r) => r.status === 'INFO_REQUESTED'),
    find((r) => isOverdue(r.status, r.dueDate, now)),
    find((r) => r.status === 'SUBMITTED' || r.status === 'ACCEPTED'),
    find((r) => r.status === 'DRAFT'),
  ]) if (i >= 0) return i;
  return Math.max(0, tranches.length - 1);
}

/**
 * Lot D (T6) : échéancier consolidé (F6-03, critère S-05). Payé = montants des échéances payées, nets des remboursements ;
 * remboursé = total des remboursements ; restant = échéances encore dues (soumises, programmées, en paiement) ; les échéances
 * annulées, refusées ou échues ne sont plus dues. Progression = payé / total.
 */
const STILL_DUE: readonly PaymentRequestStatus[] = ['DRAFT', 'SUBMITTED', 'INFO_REQUESTED', 'ACCEPTED'];
export interface PlanSummary { totalMinor: number; paidMinor: number; refundedMinor: number; remainingMinor: number; progress: number }
export function planSummary(totalMinor: number, tranches: ReadonlyArray<{ status: PaymentRequestStatus; amountMinor: number; refundedMinor?: number }>): PlanSummary {
  let paid = 0; let refunded = 0; let remaining = 0;
  for (const r of tranches) {
    if (r.status === 'PAID' || r.status === 'REFUNDED') { paid += r.amountMinor - (r.refundedMinor ?? 0); refunded += r.refundedMinor ?? 0; }
    else if (STILL_DUE.includes(r.status)) remaining += r.amountMinor;
  }
  return { totalMinor, paidMinor: paid, refundedMinor: refunded, remainingMinor: remaining, progress: totalMinor > 0 ? Math.min(1, Math.max(0, paid / totalMinor)) : 0 };
}
