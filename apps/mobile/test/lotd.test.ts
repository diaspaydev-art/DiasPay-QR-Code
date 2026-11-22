import { describe, expect, it } from 'vitest';
import type { RequesterRequest } from '@diaspay/api-client';
import { featured, groupCounts, sortForDashboard, trackingOfRequest, verticalBadge } from '../src/features/requests/model';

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
