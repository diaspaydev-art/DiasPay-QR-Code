'use client';
import { DomainError } from '@diaspay/domain';
import type { DisputeOutcome, DisputeStatus } from '@diaspay/domain';
import { toDomainError } from '@diaspay/api-client';

import { browserClient } from './supabase/browser';

/**
 * Accès aux données du bureau de contrôle : uniquement les vues et fonctions des migrations 0005, 0006 et 0014 (lot X v2),
 * avec le jeton de l’utilisateur connecté. Aucune règle métier ici : la base décide, l’écran affiche.
 * Toute erreur devient une DomainError à code stable (table des erreurs) ; une session expirée renvoie à la connexion.
 */

export type CheckResult = 'OK' | 'ATTENTION' | 'ECHEC';
export interface Check { code: string; result: CheckResult; detail: Record<string, unknown> }

export interface DossierRow {
  id: string; reference: string; vertical: string; purpose: string; amountMinor: number; currency: string; status: string;
  submittedAt: string | null; requesterName: string | null; payerName: string | null; providerName: string | null;
  beneficiaryName: string | null; required: number; received: number; decidedByMe: boolean; isParty: boolean;
}
export interface TrancheInfo { id: string; seq: number; label: string; amountMinor: number; dueDate: string | null; status: string; releaseMode: string; contestHours: number }
export interface DocumentInfo { id: string; kind: string; name: string; mimeType: string; sizeBytes: number; trancheId: string | null; uploadedAt: string }
export interface Decision { validatorId: string; validatorName: string; approved: boolean; reason: string | null; amountChecked: boolean; decidedAt: string; isMe: boolean }
/** settlementMode (lot X v2) : DIRECT (versé dès le paiement, la règle de déblocage ne sert pas) ou CONDITIONAL. */
export interface DossierDetail { settlementMode: string; tranches: TrancheInfo[]; documents: DocumentInfo[]; checks: Check[]; decisions: Decision[] }

export interface EvidenceRow {
  trancheId: string; txId: string; reference: string; seq: number; label: string; amountMinor: number; currency: string; vertical: string;
  purpose: string; providerName: string | null; submittedAt: string | null; required: number; received: number; decidedByMe: boolean; isParty: boolean;
}
export interface EvidenceDetail { documents: DocumentInfo[]; checks: Check[]; decisions: Decision[] }

export interface DisputeRow {
  id: string; txId: string; trancheId: string; reference: string; trancheSeq: number; trancheLabel: string; amountMinor: number; trancheStatus: string;
  currency: string; vertical: string; purpose: string; reasonCode: string; description: string; openedByRole: 'PAYER' | 'PROVIDER'; openedAt: string;
  status: DisputeStatus; response: string | null; respondedAt: string | null; notifiedAt: string | null;
  resolutionNote: string | null; resolvedAt: string | null; resolvedByName: string | null; payerName: string | null; providerName: string | null; isParty: boolean;
  /** Lot X v2 (0014) : issue, litige ouvert avant paiement, demande suspendue, mode de règlement, état des fonds, déjà remboursé. */
  outcome: DisputeOutcome | null; beforePayment: boolean; onHold: boolean; settlementMode: string; fundsState: string; refundedMinor: number;
}

export interface AuditRow {
  id: number; createdAt: string; actorId: string | null; actorName: string | null; actorRole: string | null; event: string;
  fromStatus: string | null; toStatus: string | null; trancheId: string | null; trancheSeq: number | null; payload: Record<string, unknown>;
  prevHash: string | null; hash: string;
}
export interface AuditCheck { valid: boolean; count: number; lastHash: string | null }
export interface FoundTransaction {
  id: string; reference: string; vertical: string; purpose: string; amountMinor: number; currency: string; status: string; createdAt: string;
  payerName: string | null; providerName: string | null;
}

const sb = () => browserClient();

/** Session expirée (jeton refusé par PostgREST) : retour à la connexion. */
function sessionExpired(e: { code?: string; status?: number; message?: string } | null | undefined): boolean {
  return !!e && (e.code === 'PGRST301' || e.code === 'PGRST303' || e.status === 401 || /JWT expired/i.test(e.message ?? ''));
}

function fail(error: unknown, context: string): never {
  if (sessionExpired(error as { code?: string })) {
    if (typeof window !== 'undefined') window.location.assign('/connexion?motif=expiree');
    throw new DomainError('NOT_AUTHENTICATED', 'Session expirée');
  }
  throw toDomainError(error, `bo.${context}`);
}

async function call<T>(p: PromiseLike<{ data: unknown; error: unknown }>, context: string): Promise<T> {
  const { data, error } = await p;
  if (error) fail(error, context);
  return data as T;
}

const n = (v: unknown) => Number(v ?? 0);
const s = (v: unknown) => (v == null ? '' : String(v));
const sn = (v: unknown) => (v == null || v === '' ? null : String(v));

// ——— Dossiers à valider ———

export async function listDossiers(): Promise<DossierRow[]> {
  const rows = await call<Array<Record<string, unknown>>>(sb().from('bo_dossiers').select('*').order('submitted_at', { ascending: true }), 'listDossiers');
  return rows.map((r) => ({
    id: s(r.id), reference: s(r.reference), vertical: s(r.vertical), purpose: s(r.purpose), amountMinor: n(r.amount_minor), currency: s(r.currency),
    status: s(r.status), submittedAt: sn(r.submitted_at), requesterName: sn(r.requester_name), payerName: sn(r.payer_name), providerName: sn(r.provider_name),
    beneficiaryName: sn(r.beneficiary_name), required: n(r.validations_required), received: n(r.validations_received), decidedByMe: !!r.decided_by_me, isParty: !!r.is_party,
  }));
}

/** Prise en charge (D8) : PENDING_REVIEW → IN_REVIEW au nom du validateur ; sans effet sur un dossier déjà en validation. */
export async function claimDossier(txId: string): Promise<string> {
  const row = await call<{ status: string }>(sb().rpc('claim_dossier', { p_tx: txId }), 'claimDossier');
  return row.status;
}

const toDocs = (raw: unknown): DocumentInfo[] => (Array.isArray(raw) ? raw : []).map((d: Record<string, unknown>) => ({
  id: s(d.id), kind: s(d.kind), name: s(d.name), mimeType: s(d.mimeType), sizeBytes: n(d.sizeBytes), trancheId: sn(d.trancheId), uploadedAt: s(d.uploadedAt),
}));
const toChecks = (raw: unknown): Check[] => (raw as Array<Record<string, unknown>>).map((c) => ({
  code: s(c.code), result: s(c.result) as CheckResult, detail: (c.detail ?? {}) as Record<string, unknown>,
}));
const toDecisions = (raw: unknown): Decision[] => (raw as Array<Record<string, unknown>>).map((d) => ({
  validatorId: s(d.validator_id), validatorName: s(d.validator_name), approved: !!d.approved, reason: sn(d.reason),
  amountChecked: !!d.amount_checked, decidedAt: s(d.decided_at), isMe: !!d.is_me,
}));

export async function dossierDetail(txId: string): Promise<DossierDetail> {
  const [tx, tranches, documents, checks, decisions] = await Promise.all([
    call<{ settlement_mode: string | null }>(sb().from('transactions').select('settlement_mode').eq('id', txId).single(), 'settlementMode'),
    call<Array<Record<string, unknown>>>(sb().from('tranches').select('id, seq, label, amount_minor, due_date, status, release_mode, contest_hours').eq('tx_id', txId).order('seq'), 'tranches'),
    call<unknown>(sb().rpc('dossier_documents', { p_tx: txId }), 'dossierDocuments'),
    call<unknown>(sb().rpc('dossier_checks', { p_tx: txId }), 'dossierChecks'),
    call<unknown>(sb().rpc('bo_decisions', { p_tx: txId }), 'decisions'),
  ]);
  return {
    settlementMode: s(tx.settlement_mode) || 'DIRECT',
    tranches: tranches.map((r) => ({
      id: s(r.id), seq: n(r.seq), label: s(r.label), amountMinor: n(r.amount_minor), dueDate: sn(r.due_date), status: s(r.status),
      releaseMode: s(r.release_mode), contestHours: n(r.contest_hours),
    })),
    documents: toDocs(documents).filter((d) => d.trancheId === null),
    checks: toChecks(checks),
    decisions: toDecisions(decisions),
  };
}

/**
 * Décision sur un dossier (decide_tx, 0014) : la base exige la case pour approuver et un motif pour rejeter.
 * Renvoie le statut de l’opération : ACTIVE (approuvée), IN_REVIEW (une autre validation attendue), CANCELLED (rejetée).
 */
export async function decideDossier(txId: string, d: { approved: boolean; amountChecked: boolean; reason?: string }): Promise<string> {
  const row = await call<{ status: string }>(sb().rpc('decide_tx', {
    p_tx: txId, p_approved: d.approved, p_amount_checked: d.amountChecked, p_reason: d.reason?.trim() || undefined,
  }), 'decideDossier');
  return row.status;
}

// ——— Preuves de jalons ———

export async function listEvidence(): Promise<EvidenceRow[]> {
  const rows = await call<Array<Record<string, unknown>>>(sb().from('bo_evidence_queue').select('*').order('submitted_at', { ascending: true }), 'listEvidence');
  return rows.map((r) => ({
    trancheId: s(r.tranche_id), txId: s(r.tx_id), reference: s(r.reference), seq: n(r.seq), label: s(r.label), amountMinor: n(r.amount_minor),
    currency: s(r.currency), vertical: s(r.vertical), purpose: s(r.purpose), providerName: sn(r.provider_name), submittedAt: sn(r.submitted_at),
    required: n(r.validations_required), received: n(r.validations_received), decidedByMe: !!r.decided_by_me, isParty: !!r.is_party,
  }));
}

export async function evidenceDetail(txId: string, trancheId: string): Promise<EvidenceDetail> {
  const [documents, checks, decisions] = await Promise.all([
    call<unknown>(sb().rpc('dossier_documents', { p_tx: txId }), 'dossierDocuments'),
    call<unknown>(sb().rpc('evidence_checks', { p_tranche: trancheId }), 'evidenceChecks'),
    call<unknown>(sb().rpc('bo_decisions', { p_tx: txId, p_tranche: trancheId }), 'decisions'),
  ]);
  return { documents: toDocs(documents).filter((d) => d.trancheId === trancheId), checks: toChecks(checks), decisions: toDecisions(decisions) };
}

/**
 * Décision sur une preuve (decide_tranche, 0014). La demande reste PAID : l’approbation complète libère les fonds
 * (funds_state RELEASED) ; une approbation partielle les laisse bloqués (HELD). Renvoie l’état des fonds.
 */
export async function decideEvidence(trancheId: string, d: { approved: boolean; reason?: string }): Promise<string> {
  const row = await call<{ funds_state: string }>(sb().rpc('decide_tranche', { p_tranche: trancheId, p_approved: d.approved, p_reason: d.reason?.trim() || undefined }), 'decideEvidence');
  return s(row.funds_state);
}

// ——— Litiges (administrateurs) ———

export async function listDisputes(): Promise<DisputeRow[]> {
  const rows = await call<Array<Record<string, unknown>>>(sb().from('bo_disputes').select('*').order('opened_at', { ascending: true }), 'listDisputes');
  return rows.map((r) => ({
    id: s(r.id), txId: s(r.tx_id), trancheId: s(r.tranche_id), reference: s(r.reference), trancheSeq: n(r.tranche_seq), trancheLabel: s(r.tranche_label),
    amountMinor: n(r.amount_minor), trancheStatus: s(r.tranche_status), currency: s(r.currency), vertical: s(r.vertical), purpose: s(r.purpose),
    reasonCode: s(r.reason_code), description: s(r.description), openedByRole: s(r.opened_by_role) === 'PROVIDER' ? 'PROVIDER' : 'PAYER',
    openedAt: s(r.opened_at), status: s(r.status) as DisputeRow['status'], response: sn(r.response), respondedAt: sn(r.responded_at),
    notifiedAt: sn(r.notified_at), resolutionNote: sn(r.resolution_note), resolvedAt: sn(r.resolved_at), resolvedByName: sn(r.resolved_by_name),
    payerName: sn(r.payer_name), providerName: sn(r.provider_name), isParty: !!r.is_party,
    outcome: (sn(r.outcome) as DisputeOutcome | null), beforePayment: !!r.before_payment, onHold: !!r.on_hold,
    settlementMode: s(r.settlement_mode) || 'DIRECT', fundsState: s(r.funds_state) || 'NONE', refundedMinor: n(r.refunded_minor),
  }));
}

export async function disputeDocuments(txId: string, trancheId: string): Promise<DocumentInfo[]> {
  const docs = toDocs(await call<unknown>(sb().rpc('dossier_documents', { p_tx: txId }), 'dossierDocuments'));
  return docs.filter((d) => d.trancheId === null || d.trancheId === trancheId);
}

/**
 * Décision de litige (resolve_dispute, 0014 : administrateur non partie, note obligatoire). Montant en unités mineures pour
 * REFUND_PARTIAL seulement. Le statut d’une demande payée ne change pas (K7) : le remboursement est demandé au partenaire.
 */
export async function resolveDispute(disputeId: string, outcome: DisputeOutcome, note: string, amountMinor?: number): Promise<void> {
  await call(sb().rpc('resolve_dispute', {
    p_dispute: disputeId, p_outcome: outcome, p_note: note.trim(), p_amount_minor: outcome === 'REFUND_PARTIAL' ? amountMinor : undefined,
  }), 'resolveDispute');
}

// ——— Pièces ———

/**
 * Ouverture d’une pièce : consultation journalisée par la base (open_document), puis URL signée de 60 secondes
 * (permise par la politique du stockage juste après la consultation), téléchargement et URL blob: locale.
 */
export async function openDocument(docId: string): Promise<{ url: string; name: string; mimeType: string }> {
  const info = await call<{ path: string; name: string; mimeType: string }>(sb().rpc('open_document', { p_doc: docId }), 'openDocument');
  const signed = await sb().storage.from('dossiers').createSignedUrl(info.path, 60);
  if (signed.error || !signed.data) fail(signed.error, 'signedUrl');
  const res = await fetch(signed.data.signedUrl, { referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!res.ok) throw new DomainError('NOT_FOUND', 'Fichier introuvable');
  const blob = new Blob([await res.arrayBuffer()], { type: info.mimeType });
  return { url: URL.createObjectURL(blob), name: info.name, mimeType: info.mimeType };
}

// ——— Journal d’audit ———

export async function findTransactions(query: string): Promise<FoundTransaction[]> {
  const rows = await call<Array<Record<string, unknown>>>(sb().rpc('bo_find_transactions', { p_query: query }), 'findTransactions');
  return rows.map((r) => ({
    id: s(r.id), reference: s(r.reference), vertical: s(r.vertical), purpose: s(r.purpose), amountMinor: n(r.amount_minor), currency: s(r.currency),
    status: s(r.status), createdAt: s(r.created_at), payerName: sn(r.payer_name), providerName: sn(r.provider_name),
  }));
}

export async function auditRows(txId: string): Promise<AuditRow[]> {
  const rows = await call<Array<Record<string, unknown>>>(sb().rpc('bo_audit', { p_tx: txId }), 'audit');
  return rows.map((r) => ({
    id: n(r.id), createdAt: s(r.created_at), actorId: sn(r.actor_id), actorName: sn(r.actor_name), actorRole: sn(r.actor_role), event: s(r.event),
    fromStatus: sn(r.from_status), toStatus: sn(r.to_status), trancheId: sn(r.tranche_id), trancheSeq: r.tranche_seq == null ? null : n(r.tranche_seq),
    payload: (r.payload ?? {}) as Record<string, unknown>, prevHash: sn(r.prev_hash), hash: s(r.hash),
  }));
}

export async function auditVerify(txId: string): Promise<AuditCheck> {
  const r = await call<Record<string, unknown>>(sb().rpc('bo_audit_verify', { p_tx: txId }), 'auditVerify');
  return { valid: r.valid === true, count: n(r.count), lastHash: sn(r.lastHash) };
}

export async function logAuditExport(txId: string, rows: number): Promise<void> {
  await call(sb().rpc('log_audit_export', { p_tx: txId, p_rows: rows }), 'logAuditExport');
}

// ——— Enrôlements (lot B, T7 : W-03) ———

export interface EnrolmentRow {
  id: string; level: string; status: string; route: string; applicantName: string | null; applicantLevel: string;
  legalName: string | null; businessType: string | null; documents: number; documentsRequired: number; documentsAccepted: number;
  reviewerName: string | null; reviewedByMe: boolean; submittedAt: string;
}
export interface EnrolmentDocument { id: string; kind: string; documentType: string | null; side: string | null; status: string; reason: string | null; mimeType: string | null }
export interface EnrolmentDetail extends EnrolmentRow { data: Record<string, string>; kycResult: string | null; documentList: EnrolmentDocument[] }

const toEnrolmentRow = (r: Record<string, unknown>): EnrolmentRow => ({
  id: s(r.id), level: s(r.level ?? r.requestedLevel), status: s(r.status), route: s(r.route), applicantName: sn(r.applicantName),
  applicantLevel: s(r.applicantLevel), legalName: sn(r.legalName ?? (r.data as Record<string, unknown> | undefined)?.legalName),
  businessType: sn(r.businessType ?? (r.data as Record<string, unknown> | undefined)?.businessType),
  documents: n(r.documents), documentsRequired: n(r.documentsRequired), documentsAccepted: n(r.documentsAccepted),
  reviewerName: sn(r.reviewerName), reviewedByMe: !!r.reviewedByMe, submittedAt: s(r.submittedAt),
});

/** File des dossiers à examiner (revue interne N2, N3, ou KYC « à revoir ») ; jamais les dossiers du validateur. */
export async function listEnrolments(): Promise<EnrolmentRow[]> {
  return (await call<Array<Record<string, unknown>>>(sb().rpc('enrolment_queue'), 'listEnrolments')).map(toEnrolmentRow);
}

export async function enrolmentDetail(caseId: string): Promise<EnrolmentDetail> {
  const o = await call<Record<string, unknown>>(sb().rpc('enrolment_case_detail', { p_case: caseId }), 'enrolmentDetail');
  const docs = (Array.isArray(o.documents) ? o.documents : []) as Array<Record<string, unknown>>;
  return {
    ...toEnrolmentRow(o), data: (o.data ?? {}) as Record<string, string>, kycResult: sn(o.kycResult),
    documents: docs.length, documentList: docs.map((d) => ({
      id: s(d.id), kind: s(d.kind), documentType: sn(d.documentType), side: sn(d.side), status: s(d.status), reason: sn(d.reason), mimeType: sn(d.mimeType),
    })),
  };
}

/** Prise en charge : le validateur devient le relecteur du dossier (claim_enrolment_case). */
export async function claimEnrolment(caseId: string): Promise<void> {
  await call(sb().rpc('claim_enrolment_case', { p_case: caseId }), 'claimEnrolment');
}

/** Décision du relecteur : accorder le niveau ou refuser avec un motif (decide_enrolment, consignée). */
export async function decideEnrolment(caseId: string, approve: boolean, reason?: string): Promise<void> {
  await call(sb().rpc('decide_enrolment', { p_case: caseId, p_approve: approve, ...(reason ? { p_reason: reason } : {}) }), 'decideEnrolment');
}

/** Pièce à reprendre, avec motif ; les autres pièces sont conservées. */
export async function requestEnrolmentDocument(caseId: string, documentId: string, reason: string): Promise<void> {
  await call(sb().rpc('request_enrolment_document', { p_case: caseId, p_document: documentId, p_reason: reason }), 'requestEnrolmentDocument');
}

/**
 * Ouverture d’une pièce d’identité ou d’activité : consultation journalisée par la base (get_enrolment_document_access),
 * puis URL signée de 60 secondes sur le bucket privé « identity », téléchargement et URL blob: locale.
 */
export async function openEnrolmentDocument(documentId: string): Promise<{ url: string; mimeType: string }> {
  const info = await call<{ path: string; mimeType?: string }>(sb().rpc('get_enrolment_document_access', { p_document: documentId }), 'openEnrolmentDocument');
  const signed = await sb().storage.from('identity').createSignedUrl(info.path, 60);
  if (signed.error || !signed.data) fail(signed.error, 'identitySignedUrl');
  const res = await fetch(signed.data.signedUrl, { referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!res.ok) throw new DomainError('NOT_FOUND', 'Fichier introuvable');
  const mimeType = info.mimeType ?? res.headers.get('content-type') ?? 'application/octet-stream';
  return { url: URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: mimeType })), mimeType };
}

// ——— Signalements (finition, T5 ; 0056) ———

export type SignalAction = 'SUSPEND' | 'DISMISS' | 'LIFT';
export interface SignalDecision { action: 'SUSPENDED' | 'DISMISSED' | 'LIFTED'; reason: string; byName: string | null; byMe: boolean; at: string }
/**
 * Signalement à traiter : activité suspecte d’un compte (ACCOUNT) ou pièce réutilisée par un autre demandeur (DOCUMENT).
 * `actions` : ce que la base permet au validateur connecté (aucune règle n’est recalculée ici).
 */
export interface SignalRow {
  id: string; source: 'ACCOUNT' | 'DOCUMENT'; kind: string; state: 'OPEN' | 'SUSPENDED'; since: string; isParty: boolean;
  actions: SignalAction[]; decisions: SignalDecision[];
  accountRef: string | null; count: number; window: string | null;
  txId: string | null; reference: string | null; txStatus: string | null; documentKind: string | null;
  otherReference: string | null; otherCount: number; vertical: string | null; purpose: string | null;
}

const toSignal = (r: Record<string, unknown>): SignalRow => ({
  id: s(r.id), source: r.source === 'DOCUMENT' ? 'DOCUMENT' : 'ACCOUNT', kind: s(r.kind), state: r.state === 'SUSPENDED' ? 'SUSPENDED' : 'OPEN',
  since: s(r.since), isParty: r.isParty === true, actions: Array.isArray(r.actions) ? (r.actions as SignalAction[]) : [],
  decisions: Array.isArray(r.decisions) ? (r.decisions as Array<Record<string, unknown>>).map((d) => ({
    action: d.action as SignalDecision['action'], reason: s(d.reason), byName: sn(d.byName), byMe: d.byMe === true, at: s(d.at),
  })) : [],
  accountRef: sn(r.accountRef), count: n(r.count), window: sn(r.window),
  txId: sn(r.txId), reference: sn(r.reference), txStatus: sn(r.txStatus), documentKind: sn(r.documentKind),
  otherReference: sn(r.otherReference), otherCount: n(r.otherCount), vertical: sn(r.vertical), purpose: sn(r.purpose),
});

/** File des signalements (signal_queue) : ouverts, ou opération suspendue à lever ; les plus récents d’abord. */
export async function listSignals(): Promise<SignalRow[]> {
  return (await call<Array<Record<string, unknown>>>(sb().rpc('signal_queue'), 'listSignals')).map(toSignal);
}

/** Suspendre l’opération, classer sans suite ou lever la suspension, avec un motif (decide_signal, journalisée). */
export async function decideSignal(id: string, action: SignalAction, reason: string): Promise<void> {
  await call(sb().rpc('decide_signal', { p_signal: id, p_action: action, p_reason: reason }), 'decideSignal');
}

// ——— Tableau de bord (refonte v2, T8 ; 0059, maquette W-00) ———

export interface DashboardSettled { currency: string; amountMinor: number; count: number }
export interface DashboardDay { day: string; submitted: number; paid: number }
export interface DashboardMethod { method: string; confirmed: number; failed: number; pending: number }
export interface DashboardModule { code: string; label: string; submitted: number }
/**
 * Indicateurs d’une période (bo_dashboard). `disputes` est nul sans droit sur les litiges (administrateurs seulement,
 * comme bo_disputes) : l’écran affiche « — ». Aucun solde : `settled` est le total des paiements confirmés, par devise.
 */
export interface Dashboard {
  period: { from: string; to: string; timezone: string; days: number };
  module: string | null;
  submitted: number; paymentsConfirmed: number;
  attempts: { confirmed: number; failed: number };
  settled: DashboardSettled[];
  decisionDelay: { medianHours: number | null; sample: number };
  infoRequests: number; newN1: number;
  disputes: { open: number; openAfterPayment: number; openedInPeriod: number } | null;
  byModule: DashboardModule[];
  payerDecisions: { accepted: number; rejected: number; info: number; disputed: number };
  byMethod: DashboardMethod[];
  series: DashboardDay[];
}
export type DashboardQueueKey = 'dossiers' | 'preuves' | 'enrolements' | 'signalements' | 'litiges';
/** File de travail : `count` nul sans droit (litiges pour un validateur). */
export interface DashboardQueue { queue: DashboardQueueKey; count: number | null; oldest: string | null }
export interface DashboardActivity { event: string; at: string; reference: string | null }
export interface DashboardServices { mockMode: boolean; requireStaffMfa: boolean; auditChain: { checked: number; invalid: number; cap: number } }
export interface DashboardData { dashboard: Dashboard; queues: DashboardQueue[]; activity: DashboardActivity[]; services: DashboardServices }

const nn = (v: unknown) => (v == null ? null : Number(v));
const rec = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const arr = (v: unknown) => (Array.isArray(v) ? (v as Array<Record<string, unknown>>) : []);

export function toDashboard(raw: unknown): Dashboard {
  const r = rec(raw); const p = rec(r.period); const a = rec(r.attempts); const d = rec(r.decisionDelay); const pd = rec(r.payerDecisions);
  const disputes = r.disputes == null ? null : rec(r.disputes);
  return {
    period: { from: s(p.from), to: s(p.to), timezone: s(p.timezone), days: n(p.days) },
    module: sn(r.module),
    submitted: n(r.submitted), paymentsConfirmed: n(r.paymentsConfirmed),
    attempts: { confirmed: n(a.confirmed), failed: n(a.failed) },
    settled: arr(r.settled).map((x) => ({ currency: s(x.currency), amountMinor: n(x.amountMinor), count: n(x.count) })),
    decisionDelay: { medianHours: nn(d.medianHours), sample: n(d.sample) },
    infoRequests: n(r.infoRequests), newN1: n(r.newN1),
    disputes: disputes ? { open: n(disputes.open), openAfterPayment: n(disputes.openAfterPayment), openedInPeriod: n(disputes.openedInPeriod) } : null,
    byModule: arr(r.byModule).map((x) => ({ code: s(x.code), label: s(x.label), submitted: n(x.submitted) })),
    payerDecisions: { accepted: n(pd.accepted), rejected: n(pd.rejected), info: n(pd.info), disputed: n(pd.disputed) },
    byMethod: arr(r.byMethod).map((x) => ({ method: s(x.method), confirmed: n(x.confirmed), failed: n(x.failed), pending: n(x.pending) })),
    series: arr(r.series).map((x) => ({ day: s(x.day), submitted: n(x.submitted), paid: n(x.paid) })),
  };
}

/** Tableau de bord d’une période (dates locales AAAA-MM-JJ ; nulles : les 14 derniers jours) et d’un module (nul : tous). */
export async function loadDashboard(from: string | null, to: string | null, module: string | null): Promise<DashboardData> {
  const period = { p_from: from ?? undefined, p_to: to ?? undefined };
  const [dashboard, queues, activity, services] = await Promise.all([
    call<unknown>(sb().rpc('bo_dashboard', { ...period, p_module: module ?? undefined }), 'dashboard'),
    call<unknown>(sb().rpc('bo_dashboard_queues'), 'dashboardQueues'),
    call<unknown>(sb().rpc('bo_dashboard_activity', { p_limit: 6 }), 'dashboardActivity'),
    call<unknown>(sb().rpc('bo_dashboard_services', period), 'dashboardServices'),
  ]);
  const sv = rec(services); const chain = rec(sv.auditChain);
  return {
    dashboard: toDashboard(dashboard),
    queues: arr(queues).map((q) => ({ queue: s(q.queue) as DashboardQueueKey, count: nn(q.count), oldest: sn(q.oldest) })),
    activity: arr(activity).map((x) => ({ event: s(x.event), at: s(x.at), reference: sn(x.reference) })),
    services: { mockMode: sv.mockMode === true, requireStaffMfa: sv.requireStaffMfa === true,
      auditChain: { checked: n(chain.checked), invalid: n(chain.invalid), cap: n(chain.cap) } },
  };
}
