import { describe, expect, it } from 'vitest';
import type { PayerWitness, RequestView, RequesterRequest, Transaction } from '@diaspay/api-client';
import { TX_TAB_FILTERS, isTxTabFilter, txRow } from '../src/features/tx/row';
import { focusGroup } from '../src/features/requests/model';
import { noticeTone, witnessNotices } from '../src/features/witness/model';

// Finition avant le pilote : logique pure des écrans retouchés.

const now = new Date('2026-11-30T10:00:00.000Z');
const tranche = (seq: number, over: Partial<Transaction['tranches'][number]> = {}): Transaction['tranches'][number] => ({
  id: `t${seq}`, seq, label: '', amountMinor: 150_000, status: 'DRAFT', releaseMode: 'PROVIDER_CONFIRM', contestHours: 0,
  evidenceCount: 0, fundsState: 'NONE', onHold: false, refundedMinor: 0, ...over,
});
const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: 'tx', vertical: 'EDUCATION', settlementMode: 'DIRECT', purpose: 'Scolarité 2026', amount: { amountMinor: 450_000, currency: 'XAF' },
  status: 'ACTIVE', providerName: 'École', beneficiaryName: 'Aïcha', createdAt: '2026-11-19T00:00:00.000Z',
  tranches: [tranche(1, { status: 'SUBMITTED' }), tranche(2), tranche(3)], ...over,
});

describe('finition (T2) : onglet Transactions selon F3-02', () => {
  it('trois filtres seulement : Toutes, À payer, Envoyées', () => {
    expect(TX_TAB_FILTERS).toEqual(['ALL', 'TO_PAY', 'SENT']);
    expect(isTxTabFilter('SENT')).toBe(true);
    // Les anciens filtres (lien ancien, retour après l’envoi d’avant la finition) sont ignorés : l’onglet reste sur « Toutes ».
    for (const old of ['ACTIVE', 'REVIEW', 'CLOSED', undefined, '']) expect(isTxTabFilter(old)).toBe(false);
  });

  it('échéance mise en avant, son rang et son montant (titre « Scolarité, échéance 1 sur 3 »)', () => {
    const r = txRow(tx({ myRoles: ['PAYER'] }), 'me', now);
    expect([r.seq, r.count, r.amountMinor]).toEqual([1, 3, 150_000]);
    expect(r.place).toEqual({ kind: 'TO_PAY' });
    // La deuxième échéance porte une question : c’est elle qui est montrée (même règle que le tableau « Envoyées »).
    const asked = txRow(tx({ tranches: [tranche(1, { status: 'PAID' }), tranche(2, { status: 'INFO_REQUESTED', amountMinor: 120_000 }), tranche(3)] }), 'me', now);
    expect([asked.seq, asked.amountMinor, asked.tracking?.label]).toEqual([2, 120_000, 'INFO_REQUESTED']);
  });

  it('place : « À payer par vous », « Envoyée à … » (nom du payeur), envoyée sans payeur connu, prestataire', () => {
    expect(txRow(tx({ myRoles: ['REQUESTER'], initiatorId: 'me', payerName: ' Paul Ngono ' }), 'me', now).place).toEqual({ kind: 'SENT_TO', name: 'Paul Ngono' });
    expect(txRow(tx({ myRoles: ['REQUESTER'], initiatorId: 'me', payerName: '' }), 'me', now).place).toEqual({ kind: 'SENT' });
    expect(txRow(tx({ myRoles: ['PROVIDER'], initiatorId: 'other' }), 'me', now).place).toEqual({ kind: 'PROVIDER' });
    expect(txRow(tx({ myRoles: ['PAYER'], initiatorId: 'me' }), 'me', now).place).toEqual({ kind: 'TO_PAY' });   // payeur d’abord
  });

  it('« En retard » à part : le suivi garde son libellé, le retard est signalé à côté', () => {
    const late = txRow(tx({ tranches: [tranche(1, { status: 'SUBMITTED', dueDate: '2026-11-20' })] }), 'me', now);
    expect(late.tracking).toMatchObject({ label: 'SUBMITTED', overdue: true });
    expect([late.seq, late.count]).toEqual([1, 1]);
  });

  it('opération sans échéance : montant total', () => {
    const r = txRow(tx({ tranches: [] }), 'me', now);
    expect([r.tranche, r.tracking, r.amountMinor]).toEqual([undefined, null, 450_000]);
  });
});

describe('finition (T2) : retour après l’envoi vers « Envoyées », dossier mis en évidence dans son groupe', () => {
  const req = (txId: string, group: RequesterRequest['group']) => ({ txId, group }) as RequesterRequest;
  const list = [req('a', 'TO_DO'), req('b', 'IN_PROGRESS'), req('c', 'DONE')];
  it('groupe du dossier envoyé', () => {
    expect(focusGroup(list, 'b')).toBe('IN_PROGRESS');
    expect(focusGroup(list, 'c')).toBe('DONE');
  });
  it('dossier pas encore arrivé, ou aucun : aucun changement de groupe', () => {
    expect(focusGroup(list, 'z')).toBeNull();
    expect(focusGroup(list, undefined)).toBeNull();
    expect(focusGroup([], 'a')).toBeNull();
  });
});

describe('finition (T3) : réponse du témoin signalée en haut de l’espace de vérification (point 77)', () => {
  const w = (id: string, over: Partial<PayerWitness> = {}): PayerWitness => ({
    id, trancheId: 't1', status: 'INVITED', blocking: true, subject: 'Inscription', removed: false, invitedAt: '2026-11-29T10:00:00.000Z', ...over,
  });
  const view = (witnesses: PayerWitness[]) => ({ witnesses }) as unknown as RequestView;
  const declared = { declaredAt: '2026-11-30T09:00:00.000Z', respondedAt: '2026-11-30T08:00:00.000Z' };

  it('à la déclaration (toute nature) et au refus seulement ; jamais à l’invitation ni à la simple acceptation (décision Q3)', () => {
    const list = [
      w('invited'), w('accepted', { status: 'ACCEPTED', respondedAt: '2026-11-30T08:00:00.000Z' }),
      w('declined', { status: 'DECLINED', respondedAt: '2026-11-30T08:00:00.000Z' }),
      w('anomaly', { status: 'ANOMALY', ...declared }), w('confirmed', { status: 'CONFIRMED', ...declared }),
    ];
    expect(witnessNotices(view(list)).map((x) => x.id)).toEqual(['declined', 'anomaly', 'confirmed']);
  });
  it('un témoin retiré n’est jamais signalé', () => {
    expect(witnessNotices(view([w('gone', { status: 'CONFIRMED', removed: true, ...declared })]))).toEqual([]);
  });
  it('ton : alerte pour une anomalie, « ne peut pas confirmer » ou un lien déclaré ; vert si tout confirme ; sinon attente', () => {
    expect(noticeTone([w('a', { status: 'CONFIRMED', hasLink: false, ...declared })])).toBe('ok');
    expect(noticeTone([w('a', { status: 'CONFIRMED', hasLink: true, linkDetail: 'Voisin', ...declared })])).toBe('alert');
    expect(noticeTone([w('a', { status: 'ANOMALY', ...declared })])).toBe('alert');
    expect(noticeTone([w('a', { status: 'REFUSED', ...declared })])).toBe('alert');
    expect(noticeTone([w('a', { status: 'PARTIAL', ...declared })])).toBe('wait');
    expect(noticeTone([w('a', { status: 'DECLINED' })])).toBe('wait');
  });
});

describe('finition (T6) : mouvement réduit', () => {
  it('aucune feuille ne glisse si le mouvement est réduit', async () => {
    const { sheetAnimation } = await import('../src/ui/sheetAnimation');
    expect(sheetAnimation(true)).toBe('none');
    expect(sheetAnimation(false)).toBe('slide');
  });
});
