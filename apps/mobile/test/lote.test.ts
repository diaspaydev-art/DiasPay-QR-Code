import { describe, expect, it } from 'vitest';
import type { RequesterRequest } from '@diaspay/api-client';
import { needsRenewal, saleStage } from '../src/features/sale/model';

// Lot E (T3) : étape d’une vente vue par le commerçant (F9-02, F9-04) et renouvellement du QR (M-06).
function sale(over: Partial<RequesterRequest> = {}, status: RequesterRequest['tranches'][number]['status'] = 'SUBMITTED'): RequesterRequest {
  return {
    txId: 'tx', vertical: 'RETAIL', purpose: 'Sac de riz', status: 'ACTIVE', settlementMode: 'DIRECT', currency: 'XAF', totalAmountMinor: 25_000,
    createdAt: '2026-11-22T10:00:00.000Z', myRole: 'PROVIDER', provider: { name: 'Pharmacie', verified: false }, documents: [],
    tranches: [{ id: 't1', seq: 1, label: 'Sac de riz', amountMinor: 25_000, refundedMinor: 0, status, onHold: false, disputeOpen: false, overdue: false }],
    overdue: false, group: 'IN_PROGRESS', timeline: [], ...over,
  };
}

describe('lot E : étape de la vente', () => {
  it('soumise sans client : QR affiché ; client inscrit : il décide', () => {
    expect(saleStage(undefined)).toBe('LOADING');
    expect(saleStage(sale())).toBe('SHOW_QR');
    expect(saleStage(sale({ payer: { name: 'Paul', invited: false } }))).toBe('SCANNED');
    expect(saleStage(sale({ payer: { name: 'Paul', invited: false } }, 'ACCEPTED'))).toBe('SCANNED');
  });
  it('payée, refusée, annulée, échue', () => {
    expect(saleStage(sale({ status: 'CLOSED' }, 'PAID'))).toBe('PAID');
    expect(saleStage(sale({}, 'REJECTED'))).toBe('REJECTED');
    expect(saleStage(sale({ status: 'CANCELLED' }, 'CANCELLED'))).toBe('CANCELLED');
    expect(saleStage(sale({}, 'EXPIRED'))).toBe('CLOSED');
  });
  it('renouvellement : QR absent ou expiré à la seconde près', () => {
    const now = new Date('2026-11-22T10:00:00.000Z');
    expect(needsRenewal(undefined, now)).toBe(true);
    expect(needsRenewal({ reference: 'r', expiresAt: '2026-11-22T10:00:01.000Z' }, now)).toBe(true);
    expect(needsRenewal({ reference: 'r', expiresAt: '2026-11-22T10:01:30.000Z' }, now)).toBe(false);
  });
});
