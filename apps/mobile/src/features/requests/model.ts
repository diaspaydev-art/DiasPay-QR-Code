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

/** Finition (T2) : groupe qui contient le dossier à mettre en évidence (retour après l’envoi) ; null s’il n’est pas encore arrivé. */
export function focusGroup(list: readonly RequesterRequest[], txId: string | undefined): DashboardGroup | null {
  if (!txId) return null;
  return list.find((r) => r.txId === txId)?.group ?? null;
}

/** Ordre d’affichage : retard et questions d’abord, puis les plus récentes. */
export function sortForDashboard(list: readonly RequesterRequest[]): RequesterRequest[] {
  return [...list].sort((a, b) => Number(!!b.question) - Number(!!a.question) || Number(b.overdue) - Number(a.overdue) || b.createdAt.localeCompare(a.createdAt));
}

/** Abréviation du type de besoin (pastille de P4 : « LOY »). */
export const verticalBadge = (label: string) => label.normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3).toUpperCase();

/** Lot D (T4) : étapes de la fiche de suivi (F6-01), d’après l’échéance mise en avant et la chronologie. */
export type StepState = 'done' | 'current' | 'todo' | 'stopped';
export interface TrackStep { key: 'SUBMITTED' | 'RECEIVED' | 'UNDER_REVIEW' | 'INFO_REQUESTED' | 'PAID' | 'CANCELLED' | 'REJECTED' | 'EXPIRED'; at?: string; state: StepState }
export function stepsOf(r: RequesterRequest, now: Date): TrackStep[] {
  const tr = featured(r, now);
  if (!tr) return [];
  const last = (ev: string) => [...r.timeline].reverse().find((e) => e.event === ev && (!e.trancheId || e.trancheId === tr.id))?.at;
  const submitted = last('REQUEST_SUBMITTED');
  const received = tr.firstViewedAt ?? last('REQUEST_VIEWED');
  const review = r.payerDocumentsViewedAt;
  const asked = tr.status === 'INFO_REQUESTED' ? last('INFO_REQUESTED') : undefined;
  const steps: TrackStep[] = [
    { key: 'SUBMITTED', at: submitted, state: 'done' },
    { key: 'RECEIVED', at: received, state: received ? 'done' : 'todo' },
    { key: 'UNDER_REVIEW', at: review, state: review ? 'done' : 'todo' },
  ];
  if (asked) steps.push({ key: 'INFO_REQUESTED', at: asked, state: 'current' });
  const final = tr.status === 'CANCELLED' || tr.status === 'REJECTED' || tr.status === 'EXPIRED' ? tr.status : null;
  if (final) steps.push({ key: final, at: undefined, state: 'stopped' });
  else steps.push({ key: 'PAID', at: tr.paidAt, state: tr.status === 'PAID' || tr.status === 'REFUNDED' ? 'done' : 'todo' });
  if (tr.status === 'DRAFT') steps[0] = { key: 'SUBMITTED', state: 'todo' };
  // Étape en cours : la première encore à venir après une étape faite (si aucune question ni fin).
  if (!asked && !final && !steps.some((s) => s.state === 'current')) {
    const i = steps.findIndex((s) => s.state === 'todo');
    if (i > 0) steps[i] = { ...steps[i]!, state: 'current' };
  }
  return steps;
}

/** Prénom affiché (« Répondre à Paul »). */
export const firstName = (name: string | undefined) => (name ?? '').trim().split(/\s+/)[0] ?? '';

/** Lot D (T5) : demandes encore annulables (non payées, non finales). */
const CANCELLABLE: readonly RequesterTranche['status'][] = ['DRAFT', 'SUBMITTED', 'INFO_REQUESTED'];
const ACTIVE_TX: readonly RequesterRequest['status'][] = ['ACTIVE'];
/**
 * Annuler la demande (F6-04) : avant tout paiement (aucune échéance payée, remboursée ni en paiement), opération active.
 * Annuler les échéances restantes (décision 2, depuis l’échéancier seulement) : au moins une payée, au moins une annulable,
 * aucune en paiement. Jamais une seule échéance d’un plan.
 */
export function cancelOptions(r: RequesterRequest): { request: boolean; remaining: boolean } {
  const open = ACTIVE_TX.includes(r.status) && !r.tranches.some((x) => x.status === 'ACCEPTED');
  const paid = r.tranches.some((x) => x.status === 'PAID' || x.status === 'REFUNDED');
  const left = r.tranches.some((x) => CANCELLABLE.includes(x.status));
  return { request: open && !paid && left, remaining: open && paid && left };
}

/**
 * Lot D (T7) : décomptes réels de l’accueil du prestataire (F7-01), jamais une statistique inventée. En attente de décision :
 * demandes soumises ou avec une question, d’une opération active. Payées ce mois : demandes payées depuis le 1er du mois.
 */
export function providerCounts(list: readonly RequesterRequest[], now: Date): { awaitingDecision: number; paidThisMonth: number } {
  const month = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  let awaiting = 0; let paid = 0;
  for (const r of list) {
    for (const x of r.tranches) {
      if (r.status === 'ACTIVE' && (x.status === 'SUBMITTED' || x.status === 'INFO_REQUESTED')) awaiting++;
      if (x.paidAt && Date.parse(x.paidAt) >= month) paid++;
    }
  }
  return { awaitingDecision: awaiting, paidThisMonth: paid };
}
