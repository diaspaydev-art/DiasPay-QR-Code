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
