import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WITNESS_CONSENT_TEXT, WITNESS_CONSENT_VERSION } from '@diaspay/domain';
import type { PayerWitness, RequestView, WitnessView } from '@diaspay/api-client';
import { canAddWitness, designateFormError, invitationStage, shownWitnesses, witnessActions, witnessStatusKey, witnessTone, witnessVerified } from '../src/features/witness/model';
import { ALERT_TYPES, alertKeys, witnessInvitationOf } from '../src/features/alerts/alerts';
import { fr, en } from '../src/i18n/messages';

function view(over: Partial<RequestView> = {}): RequestView {
  return {
    trancheId: 'tr-1', txId: 'tx-1', seq: 1, label: 'Scolarité', trancheCount: 1, status: 'SUBMITTED', txStatus: 'ACTIVE', settlementMode: 'DIRECT',
    vertical: 'EDUCATION', purpose: 'Scolarité', amountMinor: 150_000, currency: 'XAF', totalAmountMinor: 150_000, refundedMinor: 0,
    onHold: false, disputeOpen: false, requester: { name: 'Awa Ndongo', level: 'N1', role: 'REQUESTER' },
    provider: { name: 'Collège Les Palmiers', verified: true }, documents: [], plan: { tranches: [] }, timeline: [], witnesses: [], witnessPending: 0, ...over,
  };
}
const witness = (over: Partial<PayerWitness> = {}): PayerWitness => ({
  id: 'w-1', trancheId: 'tr-1', status: 'INVITED', blocking: true, subject: 'Inscription', removed: false, invitedAt: '2026-11-22T10:00:00.000Z', ...over,
});

describe('lot F (T3) : témoins, côté payeur [W-01, W-06]', () => {
  it('« Ajouter un témoin » tant que la demande attend la décision du payeur (P6)', () => {
    expect(canAddWitness(view())).toBe(true);
    expect(canAddWitness(view({ status: 'INFO_REQUESTED' }))).toBe(true);
    expect(canAddWitness(view({ status: 'ACCEPTED' }))).toBe(false);
    expect(canAddWitness(view({ status: 'PAID' }))).toBe(false);
    expect(canAddWitness(view({ onHold: true }))).toBe(false);
    expect(canAddWitness(view({ txStatus: 'SUSPENDED' }))).toBe(false);
  });

  it('actions : ne plus attendre, retirer tant qu’aucune déclaration ; refus : désigner un autre témoin (décision C, parcours 10)', () => {
    const v = view();
    expect(witnessActions(witness(), v)).toEqual({ awaited: true, stopWaiting: true, remove: true, anotherWitness: false });
    expect(witnessActions(witness({ blocking: false }), v)).toEqual({ awaited: false, stopWaiting: false, remove: true, anotherWitness: false });
    expect(witnessActions(witness({ status: 'CONFIRMED' }), v)).toEqual({ awaited: false, stopWaiting: false, remove: false, anotherWitness: false });
    expect(witnessActions(witness({ status: 'ANOMALY' }), v).awaited).toBe(false);   // toute déclaration lève l’attente
    expect(witnessActions(witness({ status: 'DECLINED' }), v)).toEqual({ awaited: false, stopWaiting: false, remove: false, anotherWitness: true });
    // Demande payée : plus aucune action.
    expect(witnessActions(witness(), view({ status: 'PAID' }))).toMatchObject({ stopWaiting: false, remove: false });
  });

  it('un témoin retiré disparaît de la carte', () => {
    expect(shownWitnesses(view({ witnesses: [witness(), witness({ id: 'w-2', removed: true })] })).map((w) => w.id)).toEqual(['w-1']);
  });

  it('pastille : jamais « certifié » ; ton selon la nature de la déclaration [W-05]', () => {
    for (const s of ['INVITED', 'ACCEPTED', 'DECLINED', 'CONFIRMED', 'PARTIAL', 'ANOMALY', 'REFUSED'] as const) {
      const key = witnessStatusKey(s) as keyof typeof fr;
      expect(fr[key]).toBeTruthy();
      expect(en[key]).toBeTruthy();
      expect(`${fr[key]} ${en[key]}`).not.toMatch(/certifi/i);
    }
    expect(witnessTone('CONFIRMED')).toBe('ok');
    expect(witnessTone('ANOMALY')).toBe('alert');
    expect(witnessTone('REFUSED')).toBe('alert');
    expect(witnessTone('PARTIAL')).toBe('wait');
    expect(witnessVerified('N1')).toBe(true);
    expect(witnessVerified('N0')).toBe(false);
    expect(witnessVerified(undefined)).toBe(false);
  });

  it('formulaire « Ajouter un témoin » : numéro valide et texte obligatoire (F10-01)', () => {
    expect(designateFormError('', 'Inscription')).toBe('phone');
    expect(designateFormError('12', 'Inscription')).toBe('phone');
    expect(designateFormError('+237 6 99 45 67 01', ' ')).toBe('subject');
    expect(designateFormError('+237 6 99 45 67 01', 'Inscription de Junior')).toBeNull();
  });

  it('textes : déclaration d’un témoin, jamais une certification [W-05, T-09]', () => {
    expect(fr.witnessNotCertification).toBe('Déclaration d’un témoin, pas une certification officielle.');
    expect(fr.witnessIntro).toContain('jamais une certification');
  });

  it('alertes de témoin : libellés en deux langues ; l’invitation n’affiche aucune donnée de la demande', () => {
    for (const type of ['WITNESS_INVITED', 'WITNESS_ACCEPTED', 'WITNESS_DECLINED', 'WITNESS_DECLARED'] as const) expect(ALERT_TYPES).toContain(type);
    const fmt = { vertical: () => 'Scolarité', date: (x: string) => x, dateTime: (x: string) => x, outcome: (x: string) => x };
    const inv = { id: 'n-1', at: '2026-11-22T10:00:00.000Z', event: { type: 'WITNESS_INVITED' as const, txId: 'tx-1', witnessId: 'w-1' } };
    expect(alertKeys(inv, [], fmt)).toEqual({ title: 'alert_WITNESS_INVITED_title', body: 'alert_WITNESS_INVITED_body', params: {} });
    expect(witnessInvitationOf(inv)).toBe('w-1');
    const dec = { id: 'n-2', at: '2026-11-22T10:00:00.000Z', event: { type: 'WITNESS_DECLARED' as const, txId: 'tx-1', trancheId: 'tr-1', witnessId: 'w-1' } };
    expect(alertKeys(dec, [], fmt).title).toBe('alert_WITNESS_DECLARED_title');
    expect(witnessInvitationOf(dec)).toBeUndefined();
  });
});

describe('lot F (T4) : témoins, côté témoin [W-02, W-04, W-05]', () => {
  const inv = (over: Partial<WitnessView> = {}): WitnessView => ({
    id: 'w-1', txId: 'tx-1', status: 'INVITED', subject: 'Inscription', blocking: true, open: true, invitedAt: '2026-11-22T10:00:00.000Z',
    payer: { name: 'Samuel Etoga', level: 'N1' },
    request: { vertical: 'EDUCATION', purpose: 'Scolarité', amountMinor: 150_000, currency: 'XAF', label: 'Scolarité' }, ...over,
  });
  it('étapes : répondre, déclarer, terminé, demande close', () => {
    expect(invitationStage(inv())).toBe('ANSWER');
    expect(invitationStage(inv({ status: 'ACCEPTED' }))).toBe('DECLARE');
    expect(invitationStage(inv({ status: 'ACCEPTED', open: false }))).toBe('CLOSED');
    expect(invitationStage(inv({ open: false }))).toBe('CLOSED');
    expect(invitationStage(inv({ status: 'DECLINED' }))).toBe('DONE');
    expect(invitationStage(inv({ status: 'ANOMALY', open: false }))).toBe('DONE');
  });
  it('le texte du consentement affiché est exactement celui publié par le serveur (consent_texts, 0054) [W-02]', () => {
    const sql = readFileSync(join(__dirname, '../../../supabase/migrations/0054_lotf_t2.sql'), 'utf8');
    expect(sql).toContain(`'WITNESS_DECLARATION', '${WITNESS_CONSENT_VERSION}', 'fr',\n  '${WITNESS_CONSENT_TEXT.fr}'`);
    expect(sql).toContain(`'WITNESS_DECLARATION', '${WITNESS_CONSENT_VERSION}', 'en',\n  '${WITNESS_CONSENT_TEXT.en}'`);
    expect(WITNESS_CONSENT_TEXT.fr).toContain('n’est pas une certification officielle');
  });
  it('quatre choix de déclaration, libellés de la maquette F10-03, en deux langues', () => {
    expect([fr.witnessOutcome_CONFIRMED, fr.witnessOutcome_PARTIAL, fr.witnessOutcome_ANOMALY, fr.witnessOutcome_REFUSED])
      .toEqual(['Je confirme', 'Je confirme en partie', 'Je signale une anomalie', 'Je ne peux pas confirmer']);
    expect(en.witnessOutcome_REFUSED).toBe('I cannot confirm');
    expect(fr.witnessNoLinkBox).toBe('Je n’ai aucun lien d’intérêt avec le demandeur ni avec l’établissement.');
  });
});
