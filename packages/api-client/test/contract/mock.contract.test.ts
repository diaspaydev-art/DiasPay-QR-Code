import { MemoryDraftStore, MockApi } from '../../src';
import type { MockUser } from '../../src';
import { contractSuite } from './contract';
import type { Who } from './contract';

// Simulateur : un seul MockApi, l’utilisateur courant change selon l’appel (comme dans l’application).
const api = new MockApi(undefined, undefined, { drafts: new MemoryDraftStore(), uploadDelayMs: 0, seedNotifications: false });
const PHONES: Record<Who, string> = { PAYER: '+33639980011', REQUESTER: '+33639980012', OTHER: '+33639980013' };
// Niveaux d’enrôlement (X4 v2) comme les comptes de test du serveur (seed) : le demandeur est N2 (il initie aussi en prestataire).
const USERS: Record<Who, MockUser> = {
  PAYER: { id: 'u-contrat-payeur', role: 'PAYER', phone: PHONES.PAYER },
  REQUESTER: { id: 'u-contrat-demandeur', role: 'REQUESTER', phone: PHONES.REQUESTER, enrolmentLevel: 'N2' },
  OTHER: { id: 'u-contrat-tiers', role: 'PAYER', phone: PHONES.OTHER },
};

contractSuite({
  name: 'simulateur (MockApi)',
  as: async (who) => { api.setUser(USERS[who]); return api; },
  provider: { query: 'hopital', vertical: 'HEALTH', expectName: /Hôpital Central/ },
  file: (kind) => ({ kind: kind as never, name: `${kind}.pdf`, mimeType: 'application/pdf', sizeBytes: 1_000, uri: `file:///${kind}.pdf` }),
  refundSettlement: 'IMMEDIATE',   // partenaire simulé : le remboursement est appliqué aussitôt (voir Harness.refundSettlement)
  partyIsolation: false,
  phones: PHONES,
  userId: async (who) => USERS[who].id,
  withoutPhone: async () => { api.setUser({ id: 'u-contrat-email', role: 'PAYER' }); return api; },
  enrolee: async () => {
    api.setUser({ id: `u-contrat-n1-${Date.now()}`, role: 'PAYER', phone: '+33639980023' });
    api.setKycOutcome('RESUBMIT_BACK');
    return { api, kyc: 'RESUBMIT_BACK' };
  },
  expireQuote: async (id) => { api.expireQuoteForTest(id); },
  paymentScenario: async (sc) => { api.setPaymentScenario(sc); },
  stepUp: {
    threshold: async (th) => { api.setStepUpThreshold(th); },
    smsVerified: async (at) => { if (api.user) api.setUser({ ...api.user, smsVerifiedAt: at }); },
  },
  identityFile: (name) => ({ uri: `file:///${name}.jpg`, mimeType: 'image/jpeg', sizeBytes: 2_000 }),
  timeout: 5_000,
});
