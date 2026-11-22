import { DASHBOARD_GROUPS, featuredTrancheIndex, trackingLabel } from '@diaspay/domain';
import type { DashboardGroup, Tracking } from '@diaspay/domain';
import type { RequesterRequest, RequesterTranche } from '@diaspay/api-client';

// Lot D (T3) : tableau de bord du demandeur (P4) et lignes « Vos demandes envoyées » (F3-01). Logique pure, testée.

/** Nombre de demandes par groupe (les trois tuiles de P4). */
export function groupCounts(list: readonly RequesterRequest[]): Record<DashboardGroup, number> {
  const out = Object.fromEntries(DASHBOARD_GROUPS.map((g) => [g, 0])) as Record<DashboardGroup, number>;
  for (const r of list) out[r.group]++;
  return out;
}

/** Échéance mise en avant pour une opération : celle qui porte la question, le retard, ou la prochaine. */
export function featured(r: RequesterRequest, now: Date): RequesterTranche | undefined {
  return r.tranches[featuredTrancheIndex(r.tranches, now)];
}

/** Libellé de suivi du Dr pour l’échéance mise en avant (mêmes règles que pour le payeur, lot A). */
export function trackingOfRequest(r: RequesterRequest, now: Date): Tracking | null {
  const tr = featured(r, now);
  if (!tr) return null;
  return trackingLabel({
    status: tr.status, txStatus: r.status, amountMinor: tr.amountMinor, refundedMinor: tr.refundedMinor, dueDate: tr.dueDate,
    firstViewedAt: tr.firstViewedAt, payerDocumentsViewedAt: r.payerDocumentsViewedAt, disputeOpen: tr.disputeOpen,
  }, now);
}

/** Ordre d’affichage : retard et questions d’abord, puis les plus récentes. */
export function sortForDashboard(list: readonly RequesterRequest[]): RequesterRequest[] {
  return [...list].sort((a, b) => Number(!!b.question) - Number(!!a.question) || Number(b.overdue) - Number(a.overdue) || b.createdAt.localeCompare(a.createdAt));
}

/** Abréviation du type de besoin (pastille de P4 : « LOY »). */
export const verticalBadge = (label: string) => label.normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3).toUpperCase();
