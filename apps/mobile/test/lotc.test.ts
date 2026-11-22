import { describe, expect, it } from 'vitest';
import type { PaymentQuote, RequestView, Transaction } from '@diaspay/api-client';
import { decisionsOf, initialsOf, openRoute, receiptAvailableForView, shortReference, trackingOfView } from '../src/features/request/model';
import { safeName } from '../src/lib/fileName';
import { inverseRate, mmss, payPhase, payRefusal, payableAmount, secondsLeft } from '../src/features/request/payment';
import { receiptRows } from '../src/features/receipt/receipt';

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
    provider: { name: 'Collège Les Palmiers', verified: true }, documents: [], plan: { tranches: [] }, timeline: [], witnesses: [], witnessPending: 0, ...over,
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
    expect(openRoute(tx({ myRoles: ['REQUESTER'], initiatorId: ME }), ME)).toBe('/sent/tx-1');   // lot D : fiche de suivi de l’initiateur
    expect(openRoute(tx({ myRoles: ['PROVIDER'] }), ME)).toBe('/tx/tx-1');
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


const quote = (over: Partial<PaymentQuote> = {}): PaymentQuote => ({
  id: 'q', trancheId: 'tr-1', requestCurrency: 'XAF', requestAmountMinor: 150_000, debitCurrency: 'EUR', rate: '0.001524490172', source: 'SIMULATED',
  simulated: true, method: 'CARD', debitAmountMinor: 22_867, fees: { serviceMinor: null, fxMinor: null, methodMinor: null }, totalDebitMinor: null,
  feesConfigured: false, devOnlyTotalMinor: 22_867, quotedAt: '2026-11-21T10:00:00.000Z', expiresAt: '2026-11-21T10:05:00.000Z', ...over,
});

describe('lot C (T5) : devis [P-03]', () => {
  it('montant du bouton : total débité, sinon débit dev_only, sinon rien (jamais un chiffre inventé)', () => {
    expect(payableAmount(quote({ totalDebitMinor: 23_500, feesConfigured: true, devOnlyTotalMinor: undefined }))).toBe(23_500);
    expect(payableAmount(quote())).toBe(22_867);
    expect(payableAmount(quote({ devOnlyTotalMinor: undefined }))).toBeNull();
  });
  it('taux affiché à partir du taux du serveur ; pas de change : aucun taux', () => {
    expect(Math.round(inverseRate(quote())! * 1000) / 1000).toBe(655.957);
    expect(inverseRate(quote({ debitCurrency: 'XAF', rate: '1' }))).toBeNull();
  });
  it('compte à rebours du devis', () => {
    expect(secondsLeft('2026-11-21T10:05:00.000Z', new Date('2026-11-21T10:03:30.000Z'))).toBe(90);
    expect(secondsLeft('2026-11-21T10:05:00.000Z', new Date('2026-11-21T10:06:00.000Z'))).toBe(0);
    expect(mmss(90)).toBe('1:30');
  });
});

describe('lot C (T6) : refus avant paiement, chacun avec sa raison [P-05]', () => {
  it('raison précise et action utile', () => {
    expect(payRefusal({ code: 'NOT_PAYABLE', details: { status: 'PAID' } })).toEqual({ key: 'payRefused_PAID', action: 'back' });
    expect(payRefusal({ code: 'NOT_PAYABLE', details: { status: 'CANCELLED' } }).key).toBe('payRefused_CANCELLED');
    expect(payRefusal({ code: 'NOT_PAYABLE', details: { status: 'EXPIRED' } }).key).toBe('err_REQUEST_EXPIRED');
    expect(payRefusal({ code: 'TOKEN_REVOKED', details: {} }).key).toBe('payRefused_TOKEN');
    expect(payRefusal({ code: 'TOKEN_REVOKED', details: { reason: 'Erreur de montant' } })).toMatchObject({ key: 'payRefused_TOKEN_REASON', params: { reason: 'Erreur de montant' } });
    expect(payRefusal({ code: 'OPERATION_SUSPENDED' }).key).toBe('err_OPERATION_SUSPENDED');
    expect(payRefusal({ code: 'LIMIT_EXCEEDED', details: { limit: 1 } })).toEqual({ key: 'err_LIMIT_EXCEEDED', action: 'levels' });
    expect(payRefusal({ code: 'QUOTE_EXPIRED' }).action).toBe('requote');
    expect(payRefusal({ code: 'PHONE_REQUIRED' }).action).toBe('addPhone');
  });
  it('suivi : en cours, payée, échec après une tentative refusée [P-07, P-08]', () => {
    expect(payPhase(view({ status: 'ACCEPTED' }))).toBe('IN_PROGRESS');
    expect(payPhase(view({ status: 'PAID' }))).toBe('PAID');
    const tl = (events: string[]) => events.map((event, i) => ({ at: `2026-11-21T10:0${i}:00.000Z`, event, trancheId: 'tr-1', actor: 'SYSTEM' })) as RequestView['timeline'];
    expect(payPhase(view({ timeline: tl(['PAYMENT_STARTED', 'PAYMENT_FAILED']) }))).toBe('FAILED');
    expect(payPhase(view({ timeline: tl(['PAYMENT_STARTED', 'PAYMENT_FAILED', 'PAYMENT_STARTED']), status: 'ACCEPTED' }))).toBe('IN_PROGRESS');
    expect(payPhase(view())).toBe('OTHER');
  });
  it('reçu : « Demandé par » quand le nom vérifié est connu [P-11]', () => {
    const r = { trancheId: 't', txId: 'x', label: 'É1', amountMinor: 1, currency: 'XAF' as const, releasedAt: '2026-11-20T10:12:00.000Z', payerName: 'P',
      providerName: 'Collège', purpose: 'Scolarité', reference: '7B31', lastHash: 'a'.repeat(64), chainValid: true, entryCount: 3 };
    const l = { title: '', date: 'Date', payer: 'Payeur', provider: 'Payé à', purpose: 'Objet', reference: 'Référence', fingerprint: 'Empreinte',
      verified: '', notVerified: '', heading: '', subtitle: '', footer: '', requestedBy: 'Demandé par' };
    const f = { money: () => '', dateTime: () => '20 nov.' };
    expect(receiptRows(r, l, f, { requesterName: 'Awa Ndongo' })).toContainEqual(['Demandé par', 'Awa Ndongo']);
    expect(receiptRows(r, l, f).some(([k]) => k === 'Demandé par')).toBe(false);
  });
});
