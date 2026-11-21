import { describe, expect, it } from 'vitest';
import type { RequestView, Transaction } from '@diaspay/api-client';
import { decisionsOf, initialsOf, openRoute, receiptAvailableForView, shortReference, trackingOfView } from '../src/features/request/model';
import { safeName } from '../src/lib/fileName';

const ME = 'u-payeur';
function tx(over: Partial<Transaction> = {}, statuses: Array<Transaction['tranches'][number]['status']> = ['SUBMITTED']): Transaction {
  return {
    id: 'tx-1', vertical: 'EDUCATION', settlementMode: 'DIRECT', purpose: 'Scolarité', amount: { amountMinor: 450_000, currency: 'XAF' },
    status: 'ACTIVE', providerName: 'Collège', beneficiaryName: 'Junior', createdAt: '2026-11-01T00:00:00.000Z', myRoles: ['PAYER'], initiatorId: 'u-autre',
    tranches: statuses.map((status, i) => ({
      id: `tr-${i + 1}`, seq: i + 1, label: `Échéance ${i + 1}`, amountMinor: 150_000, status, releaseMode: 'AUTO', contestHours: 0,
      fundsState: 'NONE', onHold: false, refundedMinor: 0,
    })) as Transaction['tranches'],
    ...over,
  } as Transaction;
}
function view(over: Partial<RequestView> = {}): RequestView {
  return {
    trancheId: 'tr-1', txId: 'tx-1', seq: 1, label: 'Échéance 1', trancheCount: 3, status: 'SUBMITTED', txStatus: 'ACTIVE', settlementMode: 'DIRECT',
    vertical: 'EDUCATION', purpose: 'Scolarité 2026-2027', amountMinor: 150_000, currency: 'XAF', totalAmountMinor: 450_000, refundedMinor: 0,
    onHold: false, disputeOpen: false, requester: { name: 'Awa Ndongo', level: 'N1', role: 'REQUESTER' },
    provider: { name: 'Collège Les Palmiers', verified: true }, documents: [], plan: { tranches: [] }, timeline: [], ...over,
  };
}

describe('lot C (T3) : ouverture depuis l’alerte, la liste ou l’accueil [P-01]', () => {
  it('payeur avec une demande à décider : espace de vérification de cette demande', () => {
    expect(openRoute(tx(), ME)).toBe('/request/tr-1');
    expect(openRoute(tx({}, ['PAID', 'INFO_REQUESTED']), ME)).toBe('/request/tr-2');
    expect(openRoute(tx({}, ['SUBMITTED', 'SUBMITTED']), ME, 'tr-2')).toBe('/request/tr-2');
  });
  it('rien à décider, ou pas payeur : détail de l’opération', () => {
    expect(openRoute(tx({}, ['PAID']), ME)).toBe('/tx/tx-1');
    expect(openRoute(tx({ myRoles: ['REQUESTER'], initiatorId: ME }), ME)).toBe('/tx/tx-1');
  });
});

describe('lot C (T3, T4) : décisions offertes selon l’état [P-09, P-10]', () => {
  it('demande soumise : les quatre décisions, et le principe de l’échéancier tant qu’il n’est pas accepté', () => {
    expect(decisionsOf(view())).toEqual({ pay: true, info: true, reject: true, contest: true, acceptPlan: true });
    expect(decisionsOf(view({ plan: { acceptedAt: '2026-11-20T10:00:00.000Z', tranches: [] } })).acceptPlan).toBe(false);
    expect(decisionsOf(view({ trancheCount: 1 })).acceptPlan).toBe(false);
  });
  it('payeur qui a créé la demande lui-même : pas de question (request_info refuse l’initiateur)', () => {
    expect(decisionsOf(view({ requester: { role: 'YOU' } }))).toMatchObject({ pay: true, info: false, reject: true });
  });
  it('informations demandées : ni paiement ni nouvelle question, refus et contestation possibles', () => {
    expect(decisionsOf(view({ status: 'INFO_REQUESTED' }))).toMatchObject({ pay: false, info: false, reject: true, contest: true });
  });
  it('litige, suspension ou demande terminée : aucun paiement', () => {
    expect(decisionsOf(view({ onHold: true, disputeOpen: true }))).toMatchObject({ pay: false, info: false, reject: false, contest: false });
    expect(decisionsOf(view({ txStatus: 'SUSPENDED' })).pay).toBe(false);
    expect(decisionsOf(view({ status: 'PAID' }))).toMatchObject({ pay: false, info: false, reject: false, contest: false });
  });
});

describe('lot C (T3) : affichage', () => {
  it('libellé de suivi : reçue, puis en cours de vérification après une pièce ouverte [P-02]', () => {
    const now = new Date('2026-11-21T10:00:00.000Z');
    expect(trackingOfView(view({ firstViewedAt: '2026-11-21T09:00:00.000Z' }), now).label).toBe('RECEIVED');
    expect(trackingOfView(view({ firstViewedAt: '2026-11-21T09:00:00.000Z', payerDocumentsViewedAt: '2026-11-21T09:05:00.000Z' }), now).label).toBe('UNDER_REVIEW');
  });
  it('initiales, référence courte, reçu, nom de fichier sûr', () => {
    expect(initialsOf('Awa Ndongo')).toBe('AN');
    expect(initialsOf(undefined)).toBe('?');
    expect(shortReference('7B31-9C02-44AF-1D8E-5A')).toBe('7B31-9C02…');
    expect(receiptAvailableForView(view({ status: 'PAID' }))).toBe(true);
    expect(receiptAvailableForView(view({ status: 'PAID', settlementMode: 'CONDITIONAL' }))).toBe(false);
    expect(safeName('../devis signé.pdf', 'application/pdf')).toBe('_devis_signé.pdf');
    expect(safeName('photo', 'image/jpeg')).toBe('photo.jpg');
  });
});
