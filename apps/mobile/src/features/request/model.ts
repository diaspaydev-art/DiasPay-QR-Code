import { trackingLabel } from '@diaspay/domain';
import type { Tracking } from '@diaspay/domain';
import { placeIn } from '@diaspay/api-client';
import type { RequestView, TimelineEntry, Tranche, Transaction } from '@diaspay/api-client';
import type { Href } from 'expo-router';

// Lot C (T3) : espace de vérification du payeur. Logique pure (sans React Native), testée.

/** Demandes que le payeur examine dans l’espace de vérification (P3) : à décider. */
export const TO_DECIDE: readonly Tranche['status'][] = ['SUBMITTED', 'INFO_REQUESTED'];

/**
 * Où ouvrir une opération depuis l’alerte, la liste ou l’accueil : le payeur qui a une demande à décider arrive dans
 * l’espace de vérification (DiasPay Link, dans l’application seulement) ; l’initiateur, dans sa fiche de suivi (lot D) ;
 * sinon le détail de l’opération.
 */
export function openRoute(tx: Transaction, userId: string | undefined, trancheId?: string): Href {
  if (placeIn(tx, userId).payer && tx.status !== 'DRAFT') {
    const target = (trancheId ? tx.tranches.find((r) => r.id === trancheId && TO_DECIDE.includes(r.status)) : undefined)
      ?? tx.tranches.find((r) => TO_DECIDE.includes(r.status));
    if (target) return `/request/${target.id}` as Href;
  }
  // Lot D (T4) : l’initiateur (qui n’en est pas le payeur) suit sa demande dans sa fiche de suivi (F6-01).
  if (placeIn(tx, userId).initiator && !placeIn(tx, userId).payer && tx.status !== 'DRAFT') return `/sent/${tx.id}` as Href;
  return `/tx/${tx.id}` as Href;
}

/** Libellé de suivi du Dr (lot A) calculé à partir de la lecture du payeur. */
export function trackingOfView(v: RequestView, now: Date): Tracking {
  return trackingLabel({
    status: v.status, txStatus: v.txStatus, amountMinor: v.amountMinor, refundedMinor: v.refundedMinor, dueDate: v.dueDate,
    firstViewedAt: v.firstViewedAt, payerDocumentsViewedAt: v.payerDocumentsViewedAt, disputeOpen: v.disputeOpen,
  }, now);
}

/** Décisions offertes au payeur dans l’espace de vérification (P-09, P-10) : selon l’état de la demande, jamais en dur. */
export interface Decisions { pay: boolean; info: boolean; reject: boolean; contest: boolean; acceptPlan: boolean }
export function decisionsOf(v: RequestView): Decisions {
  const open = v.txStatus === 'ACTIVE' && !v.onHold && !v.disputeOpen;
  return {
    pay: open && v.status === 'SUBMITTED',
    // request_info refuse l’initiateur : le payeur qui a créé la demande lui-même ne se pose pas de question.
    info: open && v.status === 'SUBMITTED' && v.requester.role !== 'YOU',
    reject: open && TO_DECIDE.includes(v.status),
    contest: !v.disputeOpen && (v.txStatus === 'ACTIVE' || v.txStatus === 'SUSPENDED') && TO_DECIDE.includes(v.status),
    acceptPlan: v.trancheCount > 1 && !v.plan.acceptedAt && (v.txStatus === 'ACTIVE' || v.txStatus === 'SUSPENDED'),
  };
}

/** Initiales d’un nom (avatar), deux lettres au plus. */
export function initialsOf(name: string | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
}

/** Clés de traduction d’une ligne de chronologie : l’événement et l’acteur (toujours un rôle). */
export const timelineKey = (e: TimelineEntry): string => `tl_${e.event}`;
export const actorKey = (e: TimelineEntry): string => `actor_${e.actor}`;

/** Référence courte pour l’en-tête (P3) : les 8 premiers caractères, puis des points de suspension. */
export function shortReference(formatted: string): string {
  return formatted.length > 10 ? `${formatted.slice(0, 9)}…` : formatted;
}

/** Reçu disponible depuis l’espace (règlement direct : dès « payée » ; en CONDITIONAL, le détail de l’opération y mène). */
export function receiptAvailableForView(v: RequestView): boolean {
  return v.settlementMode === 'DIRECT' && (v.status === 'PAID' || v.status === 'REFUNDED');
}
