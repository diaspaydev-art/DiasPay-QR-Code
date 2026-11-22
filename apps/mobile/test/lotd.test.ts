import { describe, expect, it } from 'vitest';
import type { RequesterRequest } from '@diaspay/api-client';
import { cancelOptions, featured, firstName, groupCounts, providerCounts, sortForDashboard, stepsOf, trackingOfRequest, verticalBadge } from '../src/features/requests/model';

const now = new Date('2026-11-21T10:00:00.000Z');
function req(over: Partial<RequesterRequest> = {}): RequesterRequest {
  return {
    txId: 'tx', vertical: 'RENT', purpose: 'Loyer, novembre', status: 'ACTIVE', settlementMode: 'DIRECT', currency: 'XAF', totalAmountMinor: 85_000,
    createdAt: '2026-11-12T08:00:00.000Z', myRole: 'REQUESTER', payer: { name: 'Paul Ngono', invited: false }, provider: { name: 'Bailleur', verified: true },
    documents: [], tranches: [{ id: 't1', seq: 1, label: 'Loyer', amountMinor: 85_000, refundedMinor: 0, status: 'SUBMITTED', onHold: false, disputeOpen: false, overdue: false }],
    overdue: false, group: 'IN_PROGRESS', timeline: [], ...over,
  };
}

describe('lot D (T3) : tableau de bord du demandeur [S-01, S-02]', () => {
  it('trois groupes et leur nombre', () => {
    expect(groupCounts([req({ group: 'TO_DO' }), req({ group: 'TO_DO' }), req(), req({ group: 'DONE' })])).toEqual({ TO_DO: 2, IN_PROGRESS: 1, DONE: 1 });
    expect(groupCounts([])).toEqual({ TO_DO: 0, IN_PROGRESS: 0, DONE: 0 });
  });
  it('libellé du Dr de l’échéance mise en avant ; « En retard » à côté', () => {
    expect(trackingOfRequest(req(), now)?.label).toBe('SUBMITTED');
    const late = req({ tranches: [{ ...req().tranches[0]!, dueDate: '2026-11-15' }] });
    expect(trackingOfRequest(late, now)).toMatchObject({ label: 'SUBMITTED', overdue: true });
    const asked = req({ tranches: [{ ...req().tranches[0]!, status: 'PAID' }, { ...req().tranches[0]!, id: 't2', seq: 2, status: 'INFO_REQUESTED' }] });
    expect(featured(asked, now)?.id).toBe('t2');
    expect(trackingOfRequest(asked, now)?.label).toBe('INFO_REQUESTED');
  });
  it('questions et retards d’abord, puis les plus récentes ; pastille du type', () => {
    const list = sortForDashboard([req({ txId: 'a', createdAt: '2026-11-20T00:00:00.000Z' }), req({ txId: 'b', overdue: true }), req({ txId: 'c', question: { trancheId: 't1', seq: 1, body: '?', at: '' } })]);
    expect(list.map((r) => r.txId)).toEqual(['c', 'b', 'a']);
    expect(verticalBadge('Loyer')).toBe('LOY');
    expect(verticalBadge('Éducation')).toBe('EDU');
  });
});

describe('lot D (T4) : étapes de la fiche de suivi (F6-01) [S-01, S-03]', () => {
  const at = (h: number) => `2026-11-1${h}T08:00:00.000Z`;
  it('soumise, reçue, en vérification, question en cours ; payée à venir', () => {
    const r = req({ payerDocumentsViewedAt: at(3), timeline: [
      { at: at(2), event: 'REQUEST_SUBMITTED', actor: 'SYSTEM', trancheId: 't1' }, { at: at(4), event: 'INFO_REQUESTED', actor: 'PAYER', trancheId: 't1' }],
      tranches: [{ ...req().tranches[0]!, status: 'INFO_REQUESTED', firstViewedAt: at(2) }] });
    expect(stepsOf(r, now).map((s) => `${s.key}:${s.state}`)).toEqual(['SUBMITTED:done', 'RECEIVED:done', 'UNDER_REVIEW:done', 'INFO_REQUESTED:current', 'PAID:todo']);
  });
  it('soumise seulement : « Reçue » est l’étape en cours ; annulée : arrêt', () => {
    expect(stepsOf(req(), now).map((s) => s.state)).toEqual(['done', 'current', 'todo', 'todo']);
    const c = req({ tranches: [{ ...req().tranches[0]!, status: 'CANCELLED' }] });
    expect(stepsOf(c, now).at(-1)).toMatchObject({ key: 'CANCELLED', state: 'stopped' });
    expect(firstName('Paul Ngono')).toBe('Paul');
  });
});

describe('lot D (T5) : annulation [S-04]', () => {
  const t1 = req().tranches[0]!;
  it('avant tout paiement : « Annuler la demande »', () => {
    expect(cancelOptions(req())).toEqual({ request: true, remaining: false });
  });
  it('une échéance payée : seulement « Annuler les échéances restantes » ; en paiement ou terminée : rien', () => {
    const plan = req({ tranches: [{ ...t1, status: 'PAID' }, { ...t1, id: 't2', seq: 2, status: 'DRAFT' }] });
    expect(cancelOptions(plan)).toEqual({ request: false, remaining: true });
    expect(cancelOptions(req({ tranches: [{ ...t1, status: 'ACCEPTED' }] }))).toEqual({ request: false, remaining: false });
    expect(cancelOptions(req({ status: 'CANCELLED', tranches: [{ ...t1, status: 'CANCELLED' }] }))).toEqual({ request: false, remaining: false });
    expect(cancelOptions(req({ tranches: [{ ...t1, status: 'PAID' }] }))).toEqual({ request: false, remaining: false });
  });
});

describe('lot D (T7) : accueil du prestataire, décomptes réels [S-06]', () => {
  it('en attente de décision (soumises ou avec question, opération active) ; payées ce mois', () => {
    const t1 = req().tranches[0]!;
    const list = [
      req({ tranches: [{ ...t1, status: 'SUBMITTED' }] }),
      req({ tranches: [{ ...t1, status: 'INFO_REQUESTED' }] }),
      req({ tranches: [{ ...t1, status: 'PAID', paidAt: '2026-11-03T10:00:00.000Z' }] }),
      req({ tranches: [{ ...t1, status: 'PAID', paidAt: '2026-10-30T10:00:00.000Z' }] }),
      req({ status: 'CANCELLED', tranches: [{ ...t1, status: 'CANCELLED' }] }),
    ];
    expect(providerCounts(list, now)).toEqual({ awaitingDecision: 2, paidThisMonth: 1 });
  });
});
