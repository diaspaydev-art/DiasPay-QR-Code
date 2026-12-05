import type { AppNotification, Transaction } from '@diaspay/api-client';

// Écran Alertes : logique pure (regroupement par jour, libellés par type d’événement). Testée.

/** Jour local AAAA-MM-JJ d’un instant ISO. */
export function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface AlertGroup {
  /** « today », « yesterday » ou le jour AAAA-MM-JJ. */
  key: string;
  day: string;
  items: AppNotification[];
}

/** Regroupe par jour local, du plus récent au plus ancien ; dans un jour, la plus récente d’abord. */
export function groupByDay(list: readonly AppNotification[], now: Date): AlertGroup[] {
  const today = localDay(now.toISOString());
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const yesterday = localDay(y.toISOString());
  const sorted = [...list].sort((a, b) => b.at.localeCompare(a.at));
  const groups: AlertGroup[] = [];
  for (const n of sorted) {
    const day = localDay(n.at);
    let g = groups[groups.length - 1];
    if (!g || g.day !== day) {
      g = { key: day === today ? 'today' : day === yesterday ? 'yesterday' : day, day, items: [] };
      groups.push(g);
    }
    g.items.push(n);
  }
  return groups;
}

export const unreadCount = (list: readonly AppNotification[]): number => list.filter((n) => !n.readAt).length;

/** Clés i18n du titre et du texte, et paramètres, d’une alerte. La langue courante fait le libellé. */
export interface AlertKeys { title: string; body: string; params: Record<string, string | number> }

/** Issue portée par l’alerte DISPUTE_RESOLVED. */
export type DisputeResolvedOutcome = Extract<AppNotification['event'], { type: 'DISPUTE_RESOLVED' }>['outcome'];

export interface AlertFormat {
  vertical: (tx: Transaction) => string;
  date: (iso: string) => string;
  dateTime: (iso: string) => string;
  /** Libellé traduit de l’issue d’un litige (lot X version 2 : « sans suite » possible). */
  outcome: (o: DisputeResolvedOutcome) => string;
}

/** Lot B (T6) : une alerte d’enrôlement ouvre le suivi de la vérification, les autres l’opération. */
export const isEnrolmentAlert = (n: AppNotification): boolean => n.event.type.startsWith('ENROLMENT_');

export function alertKeys(n: AppNotification, txs: readonly Transaction[], f: AlertFormat): AlertKeys {
  const e = n.event;
  const tx = txs.find((t) => t.id === e.txId);
  const tr = 'trancheId' in e ? tx?.tranches.find((x) => x.id === e.trancheId) : undefined;
  const base = {
    type: tx ? f.vertical(tx) : '',
    provider: tx?.providerName ?? '',
    n: tr?.seq ?? '',
  };
  switch (e.type) {
    case 'TX_VALIDATED': return { title: 'alert_TX_VALIDATED_title', body: 'alert_TX_VALIDATED_body', params: base };
    case 'TX_REJECTED': return { title: 'alert_TX_REJECTED_title', body: 'alert_TX_REJECTED_body', params: { ...base, reason: e.reason } };
    case 'PAYMENT_READY': return {
      title: 'alert_PAYMENT_READY_title', body: tr?.dueDate ? 'alert_PAYMENT_READY_body' : 'alert_PAYMENT_READY_body_nodate',
      params: { ...base, date: tr?.dueDate ? f.date(tr.dueDate) : '' },
    };
    case 'TRANCHE_CONFIRMED': return {
      title: 'alert_TRANCHE_CONFIRMED_title', body: e.releaseAt ? 'alert_TRANCHE_CONFIRMED_body' : 'alert_TRANCHE_CONFIRMED_body_noauto',
      params: { ...base, date: e.releaseAt ? f.dateTime(e.releaseAt) : '' },
    };
    case 'TRANCHE_RELEASED': return { title: 'alert_TRANCHE_RELEASED_title', body: 'alert_TRANCHE_RELEASED_body', params: base };
    case 'DISPUTE_OPENED': return { title: 'alert_DISPUTE_OPENED_title', body: 'alert_DISPUTE_OPENED_body', params: base };
    case 'DISPUTE_RESOLVED': return { title: 'alert_DISPUTE_RESOLVED_title', body: 'alert_DISPUTE_RESOLVED_body', params: { ...base, outcome: f.outcome(e.outcome) } };
    // Lot X : textes génériques, sans montant ni motif (le détail se lit dans le dossier).
    case 'PAYMENT_REQUEST_RECEIVED': return { title: 'alert_PAYMENT_REQUEST_RECEIVED_title', body: 'alert_PAYMENT_REQUEST_RECEIVED_body', params: base };
    case 'INFO_REQUESTED': return { title: 'alert_INFO_REQUESTED_title', body: 'alert_INFO_REQUESTED_body', params: base };
    case 'INFO_ANSWERED': return { title: 'alert_INFO_ANSWERED_title', body: 'alert_INFO_ANSWERED_body', params: base };
    case 'REQUEST_REJECTED': return { title: 'alert_REQUEST_REJECTED_title', body: 'alert_REQUEST_REJECTED_body', params: base };
    // Lot X version 2 : paiement exécuté (règlement direct ou fonds bloqués), plan accepté par le payeur.
    case 'REQUEST_PAID': return { title: 'alert_REQUEST_PAID_title', body: 'alert_REQUEST_PAID_body', params: base };
    case 'PLAN_ACCEPTED': return { title: 'alert_PLAN_ACCEPTED_title', body: 'alert_PLAN_ACCEPTED_body', params: base };
    // Lot B (T6) : dossier d’enrôlement (aucune opération).
    case 'ENROLMENT_SUBMITTED': case 'ENROLMENT_IN_REVIEW': case 'ENROLMENT_APPROVED':
      return { title: `alert_${e.type}_title`, body: `alert_${e.type}_body`, params: { level: e.level } };
    case 'ENROLMENT_RESUBMIT': case 'ENROLMENT_REJECTED':
      return { title: `alert_${e.type}_title`, body: `alert_${e.type}_body`, params: { level: e.level, reason: e.reason } };
    // Lot F : invitation (au témoin : aucune donnée de la demande dans l’alerte), réponse et déclaration (au payeur).
    case 'WITNESS_INVITED': return { title: 'alert_WITNESS_INVITED_title', body: 'alert_WITNESS_INVITED_body', params: {} };
    case 'WITNESS_ACCEPTED': case 'WITNESS_DECLINED': case 'WITNESS_DECLARED':
      return { title: `alert_${e.type}_title`, body: `alert_${e.type}_body`, params: base };
  }
}

/** Lot F : l’invitation à témoigner ouvre l’invitation (le témoin n’est pas partie de l’opération). */
export const witnessInvitationOf = (n: AppNotification): string | undefined => (n.event.type === 'WITNESS_INVITED' ? n.event.witnessId : undefined);

/** Tous les types d’événement (parité des libellés). */
export const ALERT_TYPES = [
  'TX_VALIDATED', 'TX_REJECTED', 'PAYMENT_READY', 'TRANCHE_CONFIRMED', 'TRANCHE_RELEASED', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED',
  'PAYMENT_REQUEST_RECEIVED', 'INFO_REQUESTED', 'INFO_ANSWERED', 'REQUEST_REJECTED', 'REQUEST_PAID', 'PLAN_ACCEPTED',
  'ENROLMENT_SUBMITTED', 'ENROLMENT_IN_REVIEW', 'ENROLMENT_RESUBMIT', 'ENROLMENT_APPROVED', 'ENROLMENT_REJECTED',
  'WITNESS_INVITED', 'WITNESS_ACCEPTED', 'WITNESS_DECLINED', 'WITNESS_DECLARED',
] as const satisfies ReadonlyArray<AppNotification['event']['type']>;

/** Toutes les issues d’un litige portées par une alerte (parité des libellés outcome_*). */
export const ALERT_OUTCOMES = ['RELEASED', 'REFUNDED', 'NO_ACTION'] as const satisfies ReadonlyArray<DisputeResolvedOutcome>;

/** Charte v2 (F3-03) : pastille de chaque alerte (icône, teinte), selon le type d’événement. Décorative : le titre porte le sens. */
export type AlertVisual = { icon: 'doc' | 'check' | 'chat' | 'cal' | 'flag' | 'people' | 'shieldok' | 'xcircle' | 'info'; tone: 'info' | 'success' | 'pending' | 'error' };
export function alertVisual(type: AppNotification['event']['type']): AlertVisual {
  switch (type) {
    case 'PAYMENT_REQUEST_RECEIVED': case 'TX_VALIDATED': return { icon: 'doc', tone: 'info' };
    case 'REQUEST_PAID': case 'TRANCHE_CONFIRMED': case 'TRANCHE_RELEASED': case 'PLAN_ACCEPTED': return { icon: 'check', tone: 'success' };
    case 'INFO_REQUESTED': case 'INFO_ANSWERED': return { icon: 'chat', tone: 'pending' };
    case 'PAYMENT_READY': return { icon: 'cal', tone: 'info' };
    case 'DISPUTE_OPENED': case 'DISPUTE_RESOLVED': return { icon: 'flag', tone: 'error' };
    case 'TX_REJECTED': case 'REQUEST_REJECTED': case 'ENROLMENT_REJECTED': return { icon: 'xcircle', tone: 'error' };
    case 'WITNESS_INVITED': case 'WITNESS_ACCEPTED': case 'WITNESS_DECLINED': case 'WITNESS_DECLARED': return { icon: 'people', tone: 'info' };
    case 'ENROLMENT_APPROVED': return { icon: 'shieldok', tone: 'success' };
    case 'ENROLMENT_SUBMITTED': case 'ENROLMENT_IN_REVIEW': case 'ENROLMENT_RESUBMIT': return { icon: 'shieldok', tone: 'pending' };
    default: return { icon: 'info', tone: 'info' };
  }
}
