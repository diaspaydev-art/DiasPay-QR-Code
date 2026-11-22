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
    // Le refus de la seule demande ferme l’opération (serveur et simulateur) : l’écran reste « Refusée par le client »,
    // avec « Refaire la vente », et non « Vente annulée ».
    expect(saleStage(sale({ status: 'CLOSED', group: 'DONE' }, 'REJECTED'))).toBe('REJECTED');
    expect(saleStage(sale({ status: 'CANCELLED', group: 'DONE' }, 'REJECTED'))).toBe('REJECTED');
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

import { readScanned, readerError, shouldHandle } from '../src/features/store/reader';

// Lot E (T4) : lecteur du client (F9-02b).
describe('lot E : lecteur du client', () => {
  const ref = '0123456789abcdef0123456789abcdef';
  it('seul un QR DPP1 part au serveur ; tout le reste : message neutre', () => {
    expect(readScanned(`DPP1:${ref}`)).toEqual({ kind: 'claim', reference: ref });
    for (const other of [ref, `https://diaspay.app/p/${ref}`, 'DPQ1:0123456789abcdef01:K1:sig', 'WIFI:S:x;;', '']) {
      expect(readScanned(other)).toEqual({ kind: 'notDiasPay' });
    }
  });
  it('refus explicites ; code inconnu : OTHER', () => {
    for (const c of ['TOKEN_EXPIRED', 'TOKEN_REVOKED', 'TOKEN_USED', 'UNKNOWN_REFERENCE', 'NOT_PAYABLE', 'TOO_MANY_ATTEMPTS']) expect(readerError(c)).toBe(c);
    expect(readerError('NETWORK')).toBe('OTHER');
    expect(readerError(undefined)).toBe('OTHER');
  });
  it('anti-rebond : même QR relu après 2 s seulement', () => {
    expect(shouldHandle(null, 'a', 0)).toBe(true);
    expect(shouldHandle({ text: 'a', at: 0 }, 'a', 1500)).toBe(false);
    expect(shouldHandle({ text: 'a', at: 0 }, 'a', 2000)).toBe(true);
    expect(shouldHandle({ text: 'a', at: 0 }, 'b', 10)).toBe(true);
  });
});

import { e2eScanReleaseViolation } from '../src/lib/releaseGuard';

// Lot E (T6, décision 6) : la garde de publication refuse un build de production qui contient l’injection de QR.
describe('lot E : garde de publication et injection de QR des tests', () => {
  it('build de production avec EXPO_PUBLIC_E2E_SCAN : bloqué ; build interne déclaré ou développement : permis', () => {
    expect(e2eScanReleaseViolation({ dev: false, e2eScan: '1' })).toBe(true);
    expect(e2eScanReleaseViolation({ dev: false, e2eScan: 'oui' })).toBe(true);
    expect(e2eScanReleaseViolation({ dev: false, e2eScan: '1', allow: '1' })).toBe(false);
    expect(e2eScanReleaseViolation({ dev: true, e2eScan: '1' })).toBe(false);
    expect(e2eScanReleaseViolation({ dev: false })).toBe(false);
    expect(e2eScanReleaseViolation({ dev: false, e2eScan: ' ' })).toBe(false);
  });
});

import { storeDecisionState } from '../src/features/store/reader';

// Lot E (T7) : le client voit une confirmation durable de son refus (F9-03).
describe('lot E : écran de décision du client', () => {
  it('refus : confirmation dès la réponse du serveur, et à la réouverture d’une vente refusée', () => {
    expect(storeDecisionState('SUBMITTED', false)).toBe('OPEN');
    expect(storeDecisionState('SUBMITTED', true)).toBe('REFUSED');
    expect(storeDecisionState('REJECTED', false)).toBe('REFUSED');
  });
  it('payée, paiement en cours, autre état', () => {
    expect(storeDecisionState('PAID', false)).toBe('PAID');
    expect(storeDecisionState('ACCEPTED', false)).toBe('PAYING');
    expect(storeDecisionState('CANCELLED', false)).toBe('CLOSED');
    expect(storeDecisionState(undefined, false)).toBe('CLOSED');
  });
});
