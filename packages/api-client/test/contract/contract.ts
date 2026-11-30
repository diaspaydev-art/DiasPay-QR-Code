/**
 * Suite de contrat unique de TransactionApi : exécutée contre le simulateur (toujours) et contre SupabaseApi
 * (si SUPABASE_TEST_URL et SUPABASE_TEST_ANON_KEY sont définis). Toute différence de comportement entre les deux
 * implémentations fait échouer l’une des deux ; les écarts assumés sont nommés dans Harness (partyIsolation, refundSettlement) et documentés
 * dans docs/supabase-setup.md.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_MODULES, IDENTITY_CONSENT, SALE_MODULE_CODE, WITNESS_CONSENT_VERSION, decodePresentation, emptyDraft, encodePresentation, isErrorCode, trackingLabel } from '@diaspay/domain';
import type { DisputeOutcome, DraftDocumentInput, NeedDraft, Vertical } from '@diaspay/domain';
import { isSent, isToPay, newUuid, placeIn } from '../../src';
import type { Transaction, TransactionApi } from '../../src';

export type ContractApi = TransactionApi & {
  simulateReview(txId: string, d: { approved: boolean; reason?: string }): Promise<Transaction>;
  simulateDisputeResolution(trancheId: string, d: { outcome: DisputeOutcome; note: string }): Promise<Transaction>;
};
export type Who = 'PAYER' | 'REQUESTER' | 'OTHER';

export interface Harness {
  name: string;
  /** API agissant pour cet utilisateur (connexion faite par le harnais). */
  as(who: Who): Promise<ContractApi>;
  /** Recherche qui doit trouver au moins un prestataire vérifié, saisie sans accents ni majuscules. */
  provider: { query: string; vertical: Vertical; expectName: RegExp };
  /** Fichier à envoyer (URI lisible par l’implémentation). */
  file(kind: string): DraftDocumentInput;
  /**
   * Écart assumé : exécution d’un remboursement décidé par un litige. Le serveur crée un remboursement PENDING et attend
   * l’événement du partenaire (la demande reste PAID, refundedMinor 0) ; le simulateur, dont le partenaire simulé répond
   * aussitôt, l’applique tout de suite (REFUNDED, refundedMinor = montant). Seul ce point diffère ; le reste est commun.
   */
  refundSettlement: 'IMMEDIATE' | 'AWAITING_PARTNER_EVENT';
  /** Isolation des transactions par partie (RLS). Le simulateur n’a qu’un profil de démonstration à la fois : écart assumé. */
  partyIsolation: boolean;
  /** Numéros des comptes (E.164). Lot X : le payeur désigné par un demandeur ou un prestataire, refus de se désigner soi-même. */
  phones: Record<Who, string>;
  /** Identifiant du compte (préfixe des chemins de pièces d’identité, X4 v2). */
  userId(who: Who): Promise<string>;
  /**
   * Lot B (T5) : compte connecté sans numéro vérifié (créé par e-mail), require_phone actif. Absent : cas ignoré
   * (serveur sans E2E_STAFF_PASSWORD pour se connecter au compte e-mail de test).
   */
  withoutPhone?(): Promise<ContractApi>;
  /**
   * Lot B (T6) : compte N0 avec numéro vérifié, pour le dépôt N1 ; kyc : issue prévue du KYC simulé (le simulateur la
   * règle, le serveur la lit dans app_config.kyc_simulated_result).
   */
  enrolee?(): Promise<{ api: ContractApi; kyc: 'APPROVED' | 'RESUBMIT_BACK' }>;
  /** Lot B (T6) : fichier de pièce d’identité à envoyer (photo ou PDF). */
  identityFile(name: string): { uri: string; mimeType: string; sizeBytes: number };
  /** Lot C (T5) : fait expirer un devis (simulateur seulement ; côté serveur, contrôlé par 10_lotc.sql). */
  expireQuote?(quoteId: string): Promise<void>;
  /** Lot C (T6) : issue du partenaire simulé (simulateur seulement ; côté serveur, sim_payment_scenario dans 10_lotc.sql). */
  paymentScenario?(s: 'SUCCESS' | 'FAILURE'): Promise<void>;
  /**
   * Lot C (T7) : seuil de l’authentification renforcée et code SMS récent (simulateur seulement ; côté serveur, la revendication
   * amr du jeton est contrôlée par 10_lotc.sql).
   */
  stepUp?: { threshold(t: Record<string, number> | null): Promise<void>; smsVerified(at: string | undefined): Promise<void> };
  timeout: number;
}

async function code(p: Promise<unknown>): Promise<string> {
  try { await p; } catch (e) { return (e as { code?: string }).code ?? 'SANS_CODE'; }
  return 'OK';
}

/** Date AAAA-MM-JJ dans n jours (une demande à moins de 7 jours est soumise à l’activation, RG-12). */
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const tx = (t: Transaction) => t.id;

/** Brouillon santé prêt à soumettre (réutilisé par les tests propres à Supabase, lot X-C). */
export function healthDraft(id: string, over: Partial<NeedDraft> = {}): NeedDraft {
  const due = inDays(3);
  return {
    ...emptyDraft(id, new Date()), vertical: 'HEALTH', amountMinor: 180_000, currency: 'XAF', purpose: 'Soins (test de contrat)',
    beneficiaryReference: 'RM-12', desiredDate: due, provider: { name: 'Cabinet (test de contrat)', invitedPhone: '+237699000001' },
    planType: 'SINGLE', tranches: [{ label: 'Soins', amountMinor: 180_000, dueDate: due }], step: 'recap', ...over,
  };
}

export function contractSuite(h: Harness): void {
  /** Dossier santé complet (devis et pièce du bénéficiaire), soumis : actif dès la soumission (platform_review NEVER). */
  async function submitHealth(api: ContractApi, over: Partial<NeedDraft> = {}, quote = h.file('QUOTE')): Promise<Transaction> {
    const id = newUuid();
    await api.saveDraft(healthDraft(id, over));
    await api.attachDocument(id, quote);
    return api.submitNeed(id);
  }
  const t = h.timeout;

  describe(`contrat TransactionApi : ${h.name}`, () => {
    if (h.withoutPhone) {
      it('lot B (T5) : sans numéro vérifié, consulter oui, agir comme partie non (PHONE_REQUIRED) [C-06]', async () => {
        const api = await h.withoutPhone!();
        expect(Array.isArray(await api.listTransactions())).toBe(true);
        expect(Array.isArray(await api.listDrafts())).toBe(true);
        expect((await api.getEnrolment()).level).toBe('N0');
        expect(await code(api.saveDraft({ ...emptyDraft(newUuid(), new Date()), vertical: 'HEALTH' }))).toBe('PHONE_REQUIRED');
        expect(await code(api.submitEnrolment({ level: 'N1', documents: [] }))).toBe('PHONE_REQUIRED');
      }, t);
    }

    it('recherche de prestataires sans accents ni casse, filtrée par verticale', async () => {
      const api = await h.as('PAYER');
      const found = await api.searchProviders(h.provider.query, h.provider.vertical);
      expect(found.some((p) => h.provider.expectName.test(p.name))).toBe(true);
      expect(found.every((p) => p.verticals.includes(h.provider.vertical))).toBe(true);
      expect(await api.searchProviders(h.provider.query, 'LAND')).toEqual([]);
    }, t);

    it('brouillon partiel : enregistré, relu à l’identique, supprimé', async () => {
      const api = await h.as('PAYER');
      const id = newUuid();
      const saved = await api.saveDraft({ ...emptyDraft(id, new Date()), vertical: 'EDUCATION', step: 'details', purpose: 'Sc' });
      expect(saved).toMatchObject({ id, vertical: 'EDUCATION', step: 'details', purpose: 'Sc' });
      expect((await api.getDraft(id)).purpose).toBe('Sc');
      expect((await api.listDrafts()).some((d) => d.id === id)).toBe(true);
      await api.deleteDraft(id);
      expect(await code(api.getDraft(id))).toBe('TX_NOT_FOUND');
    }, t);

    it('isolation : le brouillon d’un utilisateur est introuvable pour un autre', async () => {
      const mine = await h.as('PAYER');
      const id = newUuid();
      await mine.saveDraft({ ...emptyDraft(id, new Date()), vertical: 'RENT' });
      const other = await h.as('OTHER');
      expect(await code(other.getDraft(id))).toBe('TX_NOT_FOUND');
      expect((await other.listDrafts()).some((d) => d.id === id)).toBe(false);
      expect(await code(other.saveDraft({ ...emptyDraft(id, new Date()), vertical: 'RENT' }))).toBe('TX_NOT_FOUND');
      await (await h.as('PAYER')).deleteDraft(id);
    }, t);

    it('soumission : santé (K13) sans référence ni pièce d’identité, puis dossier complet activé directement (règlement direct)', async () => {
      const api = await h.as('PAYER');
      const id = newUuid();
      expect(await code(api.saveDraft({ ...healthDraft(id), beneficiaryName: 'Rose Mbarga' }))).toBe('BENEFICIARY_NAME_NOT_ALLOWED');
      await api.saveDraft({ ...healthDraft(id), beneficiaryReference: undefined });
      const doc = await api.attachDocument(id, h.file('QUOTE'));
      expect(doc).toMatchObject({ kind: 'QUOTE', status: 'UPLOADED' });
      expect(await code(api.attachDocument(id, h.file('BENEFICIARY_ID')))).toBe('DOCUMENT_KIND_NOT_ALLOWED');
      expect(await code(api.submitNeed(id))).toBe('BENEFICIARY_REFERENCE_REQUIRED');
      await api.saveDraft({ ...(await api.getDraft(id)), beneficiaryReference: 'rm-12' });
      const draft = await api.getDraft(id);
      expect(draft.documents.map((d) => d.kind)).toEqual(['QUOTE']);
      const tx = await api.submitNeed(id);
      expect(tx.beneficiaryReference).toBe('RM-12');
      expect(tx.beneficiaryName).toBe('');
      // Lot X v2 : module platform_review NEVER (défaut) : l’opération est active dès la soumission, la demande due est soumise.
      expect(tx.status).toBe('ACTIVE');
      expect(tx).toMatchObject({ vertical: 'HEALTH', settlementMode: 'DIRECT', amount: { amountMinor: 180_000, currency: 'XAF' }, purpose: 'Soins (test de contrat)' });
      expect(tx.tranches).toHaveLength(1);
      expect(tx.tranches[0]).toMatchObject({ status: 'SUBMITTED', fundsState: 'NONE', onHold: false, refundedMinor: 0 });
      expect(tx.tranches[0]!.paidAt).toBeUndefined();
      expect((await api.listTransactions()).some((x) => x.id === tx.id)).toBe(true);
      // Le dossier soumis n’est plus un brouillon.
      expect((await api.listDrafts()).some((d) => d.id === id)).toBe(false);
      // Aucune revue : la revue simulée est refusée, pas d’alerte TX_VALIDATED ; le payeur initiateur reçoit PAYMENT_READY.
      expect(await code(api.simulateReview(tx.id, { approved: true }))).toBe('NOT_IN_REVIEW');
      const alerts = await api.listNotifications();
      expect(alerts.some((n) => n.event.type === 'TX_VALIDATED' && n.event.txId === tx.id)).toBe(false);
      expect(alerts.some((n) => n.event.type === 'PAYMENT_READY' && n.event.txId === tx.id && n.event.trancheId === tx.tranches[0]!.id)).toBe(true);
      expect(alerts.some((n) => n.event.type === 'PAYMENT_REQUEST_RECEIVED' && n.event.txId === tx.id)).toBe(false);

      // Règlement direct : un TrustToken dès la soumission (lot X-C, T7), aucun eQR ; pas de reçu avant paiement ; un tiers n’y a pas accès.
      const tr = tx.tranches[0]!;
      expect((await api.getToken(tr.id)).reference).toMatch(/^[0-9a-f]{18}$/);
      expect(await code(api.getReceipt(tr.id))).toBe('NOT_RELEASED');
      if (h.partyIsolation) {
        const other = await h.as('OTHER');
        expect((await other.listTransactions()).some((x) => x.id === tx.id)).toBe(false);
        expect(await code(other.getReceipt(tr.id))).toBe('TRANCHE_NOT_FOUND');
      }
    }, t * 2);

    it('plan incohérent : PLAN_SUM_MISMATCH avec l’écart', async () => {
      const api = await h.as('PAYER');
      const id = newUuid();
      await api.saveDraft(healthDraft(id, { tranches: [{ label: 'Soins', amountMinor: 100_000, dueDate: inDays(3) }] }));
      await api.attachDocument(id, h.file('QUOTE'));
      const e = await api.submitNeed(id).catch((x: { code: string; details?: Record<string, unknown> }) => x);
      expect(e).toMatchObject({ code: 'PLAN_SUM_MISMATCH', details: { gap: 80_000 } });
      await api.deleteDraft(id);
    }, t);

    it('annulation par l’initiateur (remplace le rejet de démonstration D4) : CANCELLED sans paiement, CLOSED après un paiement', async () => {
      // Sans paiement : opération et demandes annulées ; plus rien n’est payable.
      const api = await h.as('PAYER');
      const tx = await submitHealth(api);
      expect(await code(api.simulateReview(tx.id, { approved: false, reason: 'Devis illisible' }))).toBe('NOT_IN_REVIEW');
      if (h.partyIsolation) expect(await code((await h.as('OTHER')).cancelOperation(tx.id, 'Intrus'))).toBe('TX_NOT_FOUND');
      const cancelled = await (await h.as('PAYER')).cancelOperation(tx.id, 'Plus nécessaire');
      expect(cancelled.status).toBe('CANCELLED');
      expect(cancelled.tranches.map((r) => r.status)).toEqual(['CANCELLED']);
      expect(await code(api.payTranche(cancelled.tranches[0]!.id, newUuid()))).toBe('TX_NOT_ACTIVE');
      expect(await code(api.cancelOperation(tx.id))).toBe('TRANSITION_UNKNOWN');

      // Avec une demande payée : la demande programmée est annulée, la payée reste payée, l’opération est close.
      const two = await submitHealth(api, {
        planType: 'PARTIAL', tranches: [
          { label: 'Acompte', amountMinor: 80_000, dueDate: inDays(3) },
          { label: 'Solde', amountMinor: 100_000, dueDate: inDays(60) },
        ],
      });
      expect(two.tranches.map((r) => r.status)).toEqual(['SUBMITTED', 'DRAFT']);
      expect((await api.payTranche(two.tranches[0]!.id, newUuid())).tranches[0]!.status).toBe('PAID');
      const closed = await api.cancelOperation(two.id, 'Solde réglé autrement');
      expect(closed.status).toBe('CLOSED');
      expect(closed.tranches.map((r) => r.status)).toEqual(['PAID', 'CANCELLED']);
    }, t * 3);

    it('alertes : marquées lues par le destinataire', async () => {
      const api = await h.as('PAYER');
      const before = await api.listNotifications();
      if (before.length === 0) return;
      await api.markAllNotificationsRead();
      expect((await api.listNotifications()).every((n) => n.readAt)).toBe(true);
    }, t);

    // ——— Lot X ———

    it('X1 (lot X-C, T7) : règlement direct, un TrustToken par demande (lecture, réémission, révocation, paiement)', async () => {
      const api = await h.as('PAYER');
      const tx = await submitHealth(api);
      const tr = tx.tranches[0]!;
      expect(tx.settlementMode).toBe('DIRECT');
      expect(await api.eqrImageEnabled()).toBe(false);   // lot X v2 (0015) : image du QR hors du parcours par défaut
      const first = await api.getToken(tr.id);
      expect(first.reference).toMatch(/^[0-9a-f]{18}$/);
      expect(first.expiresAt).toBeUndefined();            // le jeton suit la demande : aucune durée fixée pour la santé
      // Le payeur est ici l’initiateur : il réémet (nouvelle référence) puis révoque.
      await api.reissueToken(tr.id, 'Nouveau QR');
      // Lot C : chronologie en liste blanche, « TrustToken généré » (TOKEN_ISSUED, 0048) puis réémis (TOKEN_REISSUED).
      const events = (await api.timeline(tx.id)).map((e) => e.event);
      expect(events).toContain('TOKEN_ISSUED');
      expect(events).toContain('TOKEN_REISSUED');
      const second = await api.getToken(tr.id);
      expect(second.reference).not.toBe(first.reference);
      await api.revokeToken(tr.id, 'Lien compromis');
      expect(await code(api.getToken(tr.id))).toBe('NO_TOKEN');
      expect(await code(api.payTranche(tr.id, newUuid()))).toBe('TOKEN_REVOKED');   // un jeton révoqué bloque le paiement
      if (h.partyIsolation) {
        const other = await h.as('OTHER');
        expect(await code(other.reissueToken(tr.id, 'Intrus'))).toBe('TRANCHE_NOT_FOUND');
        expect(await code(other.revokeToken(tr.id, 'Intrus'))).toBe('TRANCHE_NOT_FOUND');
        expect(await code(other.resolveReference(second.reference))).toBe('UNKNOWN_REFERENCE');   // étranger : aucune information
      }
      // Nouveau jeton : le paiement passe ; payée en DIRECT, la demande n’a plus de jeton actif.
      await api.reissueToken(tr.id, 'Nouveau QR après révocation');
      expect((await api.payTranche(tr.id, newUuid())).tranches[0]!.status).toBe('PAID');
      expect(await code(api.getToken(tr.id))).toBe('NO_TOKEN');
    }, t * 2);

    it('X2 : le payeur ouvre, demande des informations, l’initiateur répond, le payeur rejette ; clôture', async () => {
      const requester = await h.as('REQUESTER');
      const done = await submitHealth(requester, { counterpartyPhone: h.phones.PAYER });
      expect(done.status).toBe('ACTIVE');
      const tr = done.tranches[0]!;
      expect(tr.status).toBe('SUBMITTED');
      expect(await code(requester.markReceived(tr.id))).toBe('PAYER_ONLY');
      expect(await code(requester.requestInfo(tr.id, 'Question'))).toBe('PAYER_ONLY');

      const payer = await h.as('PAYER');
      await payer.markReceived(tr.id);
      await payer.markReceived(tr.id);   // idempotent
      expect(await code(payer.requestInfo(tr.id, ' '))).toBe('REASON_REQUIRED');
      const asked = await payer.requestInfo(tr.id, 'Pouvez-vous joindre le devis signé ?');
      expect(asked.tranches[0]!.status).toBe('INFO_REQUESTED');
      expect(await code(payer.answerInfo(tr.id, 'Réponse'))).toBe('INITIATOR_ONLY');
      expect(await code(payer.payTranche(tr.id, newUuid()))).toBe('NOT_PAYABLE');   // en attente d’informations

      const back = await (await h.as('REQUESTER')).answerInfo(tr.id, 'Devis signé joint.');
      expect(back.tranches[0]!.status).toBe('SUBMITTED');
      expect((await (await h.as('REQUESTER')).listNotifications()).some((n) => n.event.type === 'INFO_REQUESTED' && n.event.txId === tx(done))).toBe(true);

      const p2 = await h.as('PAYER');
      const msgs = await p2.listMessages(tr.id);
      expect(msgs.map((m) => m.kind)).toEqual(['INFO_REQUEST', 'INFO_ANSWER']);
      expect(msgs.map((m) => m.mine)).toEqual([true, false]);
      expect((await p2.listNotifications()).some((n) => n.event.type === 'INFO_ANSWERED' && n.event.txId === tx(done))).toBe(true);
      // Lot C (T4) : motif stable obligatoire, précision facultative (3 caractères au moins si présente) [P-09].
      expect(await code(p2.rejectRequest(tr.id, '' as never))).toBe('REASON_REQUIRED');
      expect(await code(p2.rejectRequest(tr.id, 'PAS_UN_MOTIF' as never))).toBe('VALIDATION');
      expect(await code(p2.rejectRequest(tr.id, 'OTHER', 'ab'))).toBe('REASON_REQUIRED');
      expect(await code((await h.as('REQUESTER')).rejectRequest(tr.id, 'OTHER'))).toBe('PAYER_ONLY');
      const closed = await (await h.as('PAYER')).rejectRequest(tr.id, 'NOT_RECOGNISED', 'Je ne reconnais pas cette demande.');
      expect(closed.tranches[0]!.status).toBe('REJECTED');
      expect(closed.status).toBe('CLOSED');
      expect(await code(p2.requestInfo(tr.id, 'Encore ?'))).toBe('TX_NOT_ACTIVE');
      expect(await code(p2.payTranche(tr.id, newUuid()))).toBe('TX_NOT_ACTIVE');
      expect(await code(p2.getToken(tr.id))).toBe('NO_TOKEN');   // règlement direct : jamais de jeton
      expect((await p2.listMessages(tr.id)).map((m) => m.kind)).toEqual(['INFO_REQUEST', 'INFO_ANSWER', 'NOTE']);
      // Le demandeur voit le motif (code) et la précision du refus [P-09].
      const seen = (await (await h.as('REQUESTER')).listMessages(tr.id)).at(-1)!;
      expect(seen).toMatchObject({ kind: 'NOTE', reasonCode: 'NOT_RECOGNISED', body: 'Je ne reconnais pas cette demande.', mine: false });
      expect((await (await h.as('REQUESTER')).listNotifications()).some((n) => n.event.type === 'REQUEST_REJECTED' && n.event.txId === tx(done))).toBe(true);
    }, t * 3);

    it('X3 : demande initiée par un prestataire enrôlé N2, refusée sans le niveau requis', async () => {
      const other = await h.as('OTHER');
      expect(await code(other.createDraft({ vertical: 'EDUCATION', creatorRole: 'PROVIDER' }))).toBe('ENROLMENT_REQUIRED');
      const prov = await h.as('REQUESTER');   // compte de test enrôlé N2 (seed : enrolment_level)
      const draft = await prov.createDraft({ vertical: 'EDUCATION', creatorRole: 'PROVIDER' });
      expect(draft.creatorRole).toBe('PROVIDER');
      const due = inDays(3);
      const full: NeedDraft = {
        ...draft, amountMinor: 120_000, currency: 'XAF', purpose: 'Frais d’inscription (test de contrat)', beneficiaryName: 'Élève',
        counterpartyPhone: h.phones.REQUESTER, planType: 'SINGLE', tranches: [{ label: 'Inscription', amountMinor: 120_000, dueDate: due }], step: 'recap',
      };
      expect(await code(prov.saveDraft(full))).toBe('SELF_PAYER');
      await prov.saveDraft({ ...full, counterpartyPhone: h.phones.PAYER });
      await prov.attachDocument(draft.id, h.file('ENROLMENT_CERTIFICATE'));
      const sent = await prov.submitNeed(draft.id);
      expect(sent.status).toBe('ACTIVE');
      expect(sent).toMatchObject({ vertical: 'EDUCATION', settlementMode: 'DIRECT' });
      expect(sent.tranches[0]!.status).toBe('SUBMITTED');
      const payer = await h.as('PAYER');
      expect((await payer.listNotifications()).some((n) => n.event.type === 'PAYMENT_REQUEST_RECEIVED' && n.event.txId === sent.id)).toBe(true);
      expect((await payer.listTransactions()).some((x) => x.id === sent.id)).toBe(true);
      // Lot D (T7) : le payeur la voit avec l’identité vérifiée du prestataire ; le prestataire la suit dans sa lecture [S-06].
      expect((await payer.getRequestView(sent.tranches[0]!.id)).requester).toMatchObject({ role: 'PROVIDER', level: 'N2' });
      expect((await (await h.as('REQUESTER')).listMyRequests()).find((r) => r.txId === sent.id)?.myRole).toBe('PROVIDER');
    }, t * 2);

    it('X4 : empreinte enregistrée, réutilisation signalée par un nombre, consultation journalisée', async () => {
      const api = await h.as('PAYER');
      const a = newUuid();
      await api.saveDraft(healthDraft(a));
      const sameQuote = h.file('QUOTE');   // un seul fichier pour les deux dossiers (h.file peut rendre un contenu unique à chaque appel)
      const quote = await api.attachDocument(a, sameQuote);
      expect(quote.contentHash).toMatch(/^[0-9a-f]{64}$/);
      const txA = await api.submitNeed(a);
      // Second dossier avec le même devis (même fichier, donc même empreinte).
      const b = newUuid();
      await api.saveDraft(healthDraft(b, { amountMinor: 190_000, tranches: [{ label: 'Soins', amountMinor: 190_000, dueDate: inDays(3) }] }));
      const again = await api.attachDocument(b, sameQuote);
      expect(again.contentHash).toBe(quote.contentHash);
      const txB = await api.submitNeed(b);
      const reuse = await api.documentReuse(quote.contentHash!, txB.id);
      expect(reuse.reused).toBe(true);
      expect(reuse.count).toBeGreaterThanOrEqual(1);
      expect(Object.keys(reuse).sort()).toEqual(['count', 'reused']);   // un nombre, jamais les données des autres dossiers
      expect(await code(api.documentReuse('xyz'))).toBe('HASH_INVALID');
      if (h.partyIsolation) expect(await code((await h.as('OTHER')).documentReuse(quote.contentHash!))).toBe('NOT_FOUND');
      // Consultation : journalisée avant que l’adresse du fichier ne soit délivrée.
      const p2 = await h.as('PAYER');
      const access = await p2.getDocumentAccess(quote.id);
      expect(access).toMatchObject({ id: quote.id, mimeType: 'application/pdf', contentHash: quote.contentHash });
      expect(access.url).not.toBe('');
      expect((await p2.timeline(txA.id)).some((e) => e.event === 'DOCUMENT_VIEWED')).toBe(true);
      if (h.partyIsolation) expect(await code((await h.as('OTHER')).getDocumentAccess(quote.id))).toBe('NOT_FOUND');
    }, t * 2);

    it('X5 : paiement idempotent, appliqué par le même chemin que les événements du partenaire', async () => {
      const api = await h.as('PAYER');
      // Deux demandes dues : l’opération reste active après le premier paiement (le refus porte sur la demande, pas sur l’opération).
      const done = await submitHealth(api, {
        planType: 'PARTIAL', tranches: [
          { label: 'Consultation', amountMinor: 80_000, dueDate: inDays(3) },
          { label: 'Examens', amountMinor: 100_000, dueDate: inDays(5) },
        ],
      });
      expect(done.tranches.map((r) => r.status)).toEqual(['SUBMITTED', 'SUBMITTED']);
      const tr = done.tranches[0]!;
      const key = newUuid();
      const paid = await api.payTranche(tr.id, key);
      expect(paid.tranches[0]).toMatchObject({ status: 'PAID', fundsState: 'NONE' });
      expect(paid.tranches[1]!.status).toBe('SUBMITTED');
      expect(paid.status).toBe('ACTIVE');
      const again = await api.payTranche(tr.id, key);   // même clé : même résultat, rien de plus
      expect(again.tranches[0]!.status).toBe('PAID');
      expect(again.tranches[0]!.paidAt).toBe(paid.tranches[0]!.paidAt);
      expect(await code(api.payTranche(tr.id, newUuid()))).toBe('NOT_PAYABLE');
      expect(await code(api.payTranche(tr.id, 'court'))).toBe('VALIDATION');
      const events = (await api.timeline(done.id)).map((e) => e.event);
      expect(events.filter((e) => e === 'PAYMENT_STARTED')).toHaveLength(1);
      expect(events).toContain('REQUEST_PAID');
      if (h.partyIsolation) expect(await code((await h.as('OTHER')).payTranche(done.tranches[1]!.id, newUuid()))).toBe('TRANCHE_NOT_FOUND');
    }, t * 2);

    it('X6 : types de besoin lus dans les modules (valeurs du code par défaut), vague 2 refusée', async () => {
      const api = await h.as('PAYER');
      const mods = await api.listModules();
      const known = DEFAULT_MODULES.map((m) => m.code);
      expect(mods.filter((m) => known.includes(m.code))).toEqual(DEFAULT_MODULES);
      expect(mods.some((m) => m.code === SALE_MODULE_CODE)).toBe(false);   // lot E : la vente n’est pas un type de besoin
      expect(mods.map((m) => m.displayOrder)).toEqual([...mods.map((m) => m.displayOrder)].sort((a, b) => a - b));
      const id = newUuid();
      const due = inDays(3);
      await api.saveDraft({ ...healthDraft(id), vertical: 'AGRO', tranches: [{ label: 'Achat', amountMinor: 180_000, dueDate: due }] });
      await api.attachDocument(id, h.file('SUPPORTING_DOCUMENT'));
      expect(await code(api.submitNeed(id))).toBe('VERTICAL_UNAVAILABLE');
      await api.deleteDraft(id);
    }, t);

    it('références et tranches inconnues : codes stables de la table', async () => {
      const api = await h.as('PAYER');
      const e1 = await code(api.resolveReference('ffffffffffffffffff'));
      expect(e1).toBe('UNKNOWN_REFERENCE');
      const e2 = await code(api.getReceipt(newUuid()));
      expect(['TRANCHE_NOT_FOUND']).toContain(e2);
      for (const c of [e1, e2]) expect(isErrorCode(c)).toBe(true);
    }, t);

    // ——— Lot X version 2 : parcours par défaut (règlement direct) et litiges ———

    // Lot A (T5) : la place vient des parties de chaque opération, pas du rôle principal du profil.
    it('lot A (T5) : un même utilisateur, initiateur dans une opération et payeur dans une autre', async () => {
      const requester = await h.as('REQUESTER');
      const me = await h.userId('REQUESTER');
      const sent = await submitHealth(requester, { counterpartyPhone: h.phones.PAYER });
      const own = await submitHealth(requester, { creatorRole: 'PAYER' });
      const mine = await (await h.as('REQUESTER')).listTransactions();
      const s1 = mine.find((x) => x.id === sent.id)!;
      const s2 = mine.find((x) => x.id === own.id)!;
      expect(placeIn(s1, me)).toEqual({ payer: false, initiator: true, provider: false });
      expect(isSent(s1, me) && !isToPay(s1, me)).toBe(true);
      expect(placeIn(s2, me).payer).toBe(true);
      expect(isToPay(s2, me)).toBe(true);
      // Les règles du serveur suivent la même place : payer est refusé dans la première, permis dans la seconde.
      expect(await code((await h.as('REQUESTER')).payTranche(s1.tranches[0]!.id, newUuid()))).toBe('PAYER_ONLY');
      expect((await (await h.as('REQUESTER')).payTranche(s2.tranches[0]!.id, newUuid())).tranches[0]!.status).not.toBe('SUBMITTED');
      // Le payeur désigné voit l’opération envoyée comme « à payer », sans en être l’initiateur.
      const payerId = await h.userId('PAYER');
      const seen = (await (await h.as('PAYER')).listTransactions()).find((x) => x.id === sent.id)!;
      expect(placeIn(seen, payerId)).toEqual({ payer: true, initiator: false, provider: false });
      expect((await (await h.as('PAYER')).getTransaction(sent.id)).myRoles).toEqual(['PAYER']);
    }, t);

    it('lot A (T6) : libellés de suivi : soumise, reçue par le payeur, contestée', async () => {
      const requester = await h.as('REQUESTER');
      const tx0 = await submitHealth(requester, { counterpartyPhone: h.phones.PAYER });
      const label = (x: Transaction) => trackingLabel({ status: x.tranches[0]!.status, txStatus: x.status, amountMinor: x.tranches[0]!.amountMinor,
        refundedMinor: x.tranches[0]!.refundedMinor, firstViewedAt: x.tranches[0]!.firstViewedAt, payerDocumentsViewedAt: x.payerDocumentsViewedAt,
        disputeOpen: !!x.tranches[0]!.disputeOpen }, new Date()).label;
      expect(label(await (await h.as('PAYER')).getTransaction(tx0.id))).toBe('SUBMITTED');
      await (await h.as('PAYER')).markReceived(tx0.tranches[0]!.id);
      const seen = (await (await h.as('PAYER')).listTransactions()).find((x) => x.id === tx0.id)!;
      expect(seen.tranches[0]!.firstViewedAt).toBeTruthy();
      expect(label(seen)).toBe('RECEIVED');
      await (await h.as('PAYER')).openDispute(tx0.tranches[0]!.id, 'Montant différent du devis');
      const disputed = await (await h.as('REQUESTER')).getTransaction(tx0.id);
      expect(disputed.tranches[0]!.disputeOpen).toBe(true);
      expect(label(disputed)).toBe('DISPUTED');
    }, t);

    it('parcours direct : demande reçue, informations, plan accepté, paiement, reçu', async () => {
      const requester = await h.as('REQUESTER');
      const tx0 = await submitHealth(requester, { counterpartyPhone: h.phones.PAYER });
      expect(tx0).toMatchObject({ status: 'ACTIVE', settlementMode: 'DIRECT' });
      const tr = tx0.tranches[0]!;
      expect(await code(requester.acceptPlan(tx0.id))).toBe('PAYER_ONLY');
      expect(await code(requester.payTranche(tr.id, newUuid()))).toBe('PAYER_ONLY');

      const payer = await h.as('PAYER');
      expect((await payer.listNotifications()).some((n) => n.event.type === 'PAYMENT_REQUEST_RECEIVED' && n.event.txId === tx0.id)).toBe(true);
      expect((await payer.listTransactions()).some((x) => x.id === tx0.id)).toBe(true);
      await payer.markReceived(tr.id);
      expect((await payer.requestInfo(tr.id, 'Quel est le nom du médecin ?')).tranches[0]!.status).toBe('INFO_REQUESTED');
      expect((await (await h.as('REQUESTER')).answerInfo(tr.id, 'Docteur Ngono, service de cardiologie.')).tranches[0]!.status).toBe('SUBMITTED');

      // Acceptation du plan : une fois (idempotente), sans rien payer.
      const p2 = await h.as('PAYER');
      const accepted = await p2.acceptPlan(tx0.id);
      expect(accepted.acceptedAt).toBeTruthy();
      expect(accepted.status).toBe('ACTIVE');
      expect(accepted.tranches[0]!.status).toBe('SUBMITTED');
      const twice = await p2.acceptPlan(tx0.id);
      expect(twice.acceptedAt).toBe(accepted.acceptedAt);
      expect((await (await h.as('REQUESTER')).listNotifications()).some((n) => n.event.type === 'PLAN_ACCEPTED' && n.event.txId === tx0.id)).toBe(true);

      // Paiement : SUBMITTED → ACCEPTED → PAID (événement du partenaire simulé) ; versé directement, opération close.
      const p3 = await h.as('PAYER');
      const paid = await p3.payTranche(tr.id, newUuid());
      expect(paid.tranches[0]).toMatchObject({ status: 'PAID', fundsState: 'NONE', onHold: false, refundedMinor: 0 });
      expect(paid.tranches[0]!.paidAt).toBeTruthy();
      expect(paid.status).toBe('CLOSED');
      expect((await p3.listNotifications()).some((n) => n.event.type === 'REQUEST_PAID' && n.event.txId === tx0.id && n.event.trancheId === tr.id)).toBe(true);
      const receipt = await p3.getReceipt(tr.id);
      expect(receipt).toMatchObject({ trancheId: tr.id, txId: tx0.id, amountMinor: 180_000, currency: 'XAF', purpose: 'Soins (test de contrat)', chainValid: true });
      expect(receipt.entryCount).toBeGreaterThan(0);
      const events = (await p3.timeline(tx0.id)).map((e) => e.event);
      expect(events).toContain('PAYMENT_STARTED');
      expect(events).toContain('REQUEST_PAID');
      expect(events).toContain('PLAN_ACCEPTED');
      expect(events.indexOf('PAYMENT_STARTED')).toBeLessThan(events.indexOf('REQUEST_PAID'));
      expect(await code(p3.getToken(tr.id))).toBe('NO_TOKEN');
      // Le demandeur, partie au dossier, voit aussi le reçu.
      expect((await (await h.as('REQUESTER')).getReceipt(tr.id)).trancheId).toBe(tr.id);
      if (h.partyIsolation) expect(await code((await h.as('OTHER')).getReceipt(tr.id))).toBe('TRANCHE_NOT_FOUND');
    }, t * 4);

    it('litige avant paiement : demande suspendue, opération SUSPENDED, paiement et questions refusés ; levée sans suite', async () => {
      const requester = await h.as('REQUESTER');
      const tx0 = await submitHealth(requester, { counterpartyPhone: h.phones.PAYER });
      const tr = tx0.tranches[0]!;
      const payer = await h.as('PAYER');
      expect(await code(payer.openDispute(tr.id, 'OTHER', 'court'))).toBe('REASON_TOO_SHORT');
      const held = await payer.openDispute(tr.id, 'WRONG_AMOUNT', 'Le montant ne correspond pas au devis reçu.');
      expect(held.status).toBe('SUSPENDED');
      expect(held.tranches[0]).toMatchObject({ status: 'SUBMITTED', onHold: true });
      const d = await payer.getDispute(tr.id);
      expect(d).toMatchObject({ trancheId: tr.id, txId: tx0.id, status: 'OPEN', beforePayment: true, reason: 'WRONG_AMOUNT', openedBy: 'PAYER' });
      expect(await code(payer.payTranche(tr.id, newUuid()))).toBe('REQUEST_ON_HOLD');
      expect(await code(payer.requestInfo(tr.id, 'Pouvez-vous préciser ?'))).toBe('REQUEST_ON_HOLD');
      expect(await code(payer.openDispute(tr.id, 'OTHER', 'Un second litige sur la même demande.'))).toBe('DISPUTE_NOT_ALLOWED');
      expect((await (await h.as('REQUESTER')).listNotifications()).some((n) => n.event.type === 'DISPUTE_OPENED' && n.event.txId === tx0.id)).toBe(true);

      // Décision sans suite (administrateur simulé) : suspension levée, la demande redevient payable.
      const p2 = await h.as('PAYER');
      const resumed = await p2.simulateDisputeResolution(tr.id, { outcome: 'NO_ACTION', note: 'Montant confirmé par le devis.' });
      expect(resumed.status).toBe('ACTIVE');
      expect(resumed.tranches[0]).toMatchObject({ status: 'SUBMITTED', onHold: false });
      expect(await p2.getDispute(tr.id)).toMatchObject({ status: 'RESOLVED', outcome: 'NO_ACTION', beforePayment: true });
      expect((await p2.payTranche(tr.id, newUuid())).tranches[0]!.status).toBe('PAID');
    }, t * 3);

    it('litige après paiement : la demande reste PAID ; remboursement complet décidé', async () => {
      const api = await h.as('PAYER');
      const tx0 = await submitHealth(api);
      const tr = tx0.tranches[0]!;
      const paid = await api.payTranche(tr.id, newUuid());
      expect(paid.status).toBe('CLOSED');
      const after = await api.openDispute(tr.id, 'NOT_DELIVERED', 'Les soins n’ont pas été dispensés.');
      expect(after.status).toBe('CLOSED');
      expect(after.tranches[0]).toMatchObject({ status: 'PAID', onHold: false });
      expect(await api.getDispute(tr.id)).toMatchObject({ status: 'OPEN', beforePayment: false, reason: 'NOT_DELIVERED' });
      expect((await api.listNotifications()).some((n) => n.event.type === 'DISPUTE_OPENED' && n.event.txId === tx0.id)).toBe(true);

      const resolved = await api.simulateDisputeResolution(tr.id, { outcome: 'REFUND_FULL', note: 'Prestation non réalisée.' });
      expect(await api.getDispute(tr.id)).toMatchObject({ status: 'RESOLVED', outcome: 'REFUND_FULL', refundAmountMinor: 180_000 });
      expect((await api.listNotifications()).some((n) => n.event.type === 'DISPUTE_RESOLVED' && n.event.txId === tx0.id && n.event.outcome === 'REFUNDED')).toBe(true);
      // Écart nommé (refundSettlement) : le serveur attend l’événement du partenaire, le simulateur l’applique aussitôt.
      if (h.refundSettlement === 'IMMEDIATE') {
        expect(resolved.tranches[0]).toMatchObject({ status: 'REFUNDED', refundedMinor: 180_000 });
      } else {
        expect(resolved.tranches[0]).toMatchObject({ status: 'PAID', refundedMinor: 0 });
      }
      expect(await code(api.simulateDisputeResolution(tr.id, { outcome: 'NO_ACTION', note: 'Encore' }))).toBe('NO_OPEN_DISPUTE');
    }, t * 3);
  });

  describe('lot X version 2 (X4) et lot B (T6) : enrôlement', () => {
    const consents = [{ purpose: 'IDENTITY_VERIFICATION' as const, version: IDENTITY_CONSENT.version, locale: 'fr' as const }];
    const hash = () => newUuid().replace(/-/g, '').padEnd(64, '0');
    const docs = (owner: string) => [
      { kind: 'ID_DOCUMENT', documentType: 'ID_CARD' as const, side: 'FRONT' as const, path: `${owner}/contrat-recto-${newUuid()}.jpg`, contentHash: hash(), mimeType: 'image/jpeg', sizeBytes: 2_000 },
      { kind: 'ID_DOCUMENT', documentType: 'ID_CARD' as const, side: 'BACK' as const, path: `${owner}/contrat-verso-${newUuid()}.jpg`, contentHash: hash(), mimeType: 'image/jpeg', sizeBytes: 2_000 },
      { kind: 'SELFIE', path: `${owner}/contrat-selfie-${newUuid()}.jpg`, contentHash: hash(), mimeType: 'image/jpeg', sizeBytes: 2_000 },
    ];

    it('compte de contrat au niveau N1 ; pièces hors de son dossier refusées', async () => {
      const me = await h.as('PAYER');
      const uid = await h.userId('PAYER');
      // Le compte de test du serveur garde son niveau d’un passage à l’autre : N0 la première fois seulement.
      if ((await me.getEnrolment()).level === 'N0') {
        expect(await code(me.submitEnrolment({ level: 'N1', documents: docs('un-autre-compte'), consents }))).toBe('VALIDATION');
        expect(await code(me.submitEnrolment({ level: 'N1', documents: docs(uid).slice(0, 1), consents }))).toBe('DOCUMENT_REQUIRED');
        await me.submitEnrolment({ level: 'N1', documents: docs(uid), consents });
      }
      expect((await me.getEnrolment()).level).toBe('N1');
      expect(await code(me.submitEnrolment({ level: 'N1', documents: docs(uid), consents }))).toBe('ALREADY_ENROLLED');
      expect(await code(me.submitEnrolment({ level: 'N2', documents: [{ kind: 'BUSINESS_REGISTRATION', path: 'un-autre-compte/rc.pdf', contentHash: hash() }], consents }))).toBe('VALIDATION');
      expect(await code(me.submitEnrolment({ level: 'N2', documents: [{ kind: 'BUSINESS_REGISTRATION', path: `${uid}/rc.pdf`, contentHash: hash() }], consents }))).toBe('DOCUMENT_REQUIRED');
    }, h.timeout);

    if (h.enrolee) {
      it('lot B (T6) : N0 → N1 : pièces envoyées, consentement, KYC simulé (pièce à reprendre si prévu), nom figé [V-02, V-05, V-06]', async () => {
        const { api, kyc } = await h.enrolee!();
        expect((await api.getEnrolment()).level).toBe('N0');
        const up = async (name: string) => api.uploadIdentityFile(h.identityFile(name));
        const [front, back, selfie] = [await up('recto'), await up('verso'), await up('selfie')];
        expect(front.contentHash).toMatch(/^[0-9a-f]{64}$/);
        const documents = [
          { kind: 'ID_DOCUMENT', documentType: 'ID_CARD' as const, side: 'FRONT' as const, ...front },
          { kind: 'ID_DOCUMENT', documentType: 'ID_CARD' as const, side: 'BACK' as const, ...back },
          { kind: 'SELFIE', ...selfie },
        ];
        expect(await code(api.submitEnrolment({ level: 'N1', documents }))).toBe('CONSENT_REQUIRED');
        expect(await code(api.submitEnrolment({ level: 'N1', documents: [documents[0]!, documents[2]!], consents }))).toBe('DOCUMENT_REQUIRED');
        const c = await api.submitEnrolment({ level: 'N1', documents, consents });
        if (kyc === 'RESUBMIT_BACK') {
          expect(c.status).toBe('RESUBMIT_REQUESTED');
          const view = await api.getEnrolment();
          const back0 = view.case!.documents!.find((d) => d.side === 'BACK')!;
          expect(back0.status).toBe('RESUBMIT');
          expect(back0.reason!.length).toBeGreaterThan(3);
          expect(view.case!.documents!.filter((d) => d.status === 'ACCEPTED').length).toBe(2);
          const frontId = view.case!.documents!.find((d) => d.side === 'FRONT')!.id;
          expect(await code(api.resubmitEnrolmentDocument(frontId, await up('recto-bis')))).toBe('DOCUMENT_NOT_RESUBMITTABLE');
          const after = await api.resubmitEnrolmentDocument(back0.id, await up('verso-net'));
          expect(after.case!.status).toBe('APPROVED');
          expect(after.case!.documents!.find((d) => d.side === 'FRONT')!.id).toBe(frontId);   // pièce acceptée conservée
        } else {
          expect(c.status).toBe('APPROVED');
        }
        const final = await api.getEnrolment();
        expect(final.level).toBe('N1');
        expect(final.case!.documents!.every((d) => d.status === 'ACCEPTED')).toBe(true);
        const alerts = (await api.listNotifications()).map((n) => n.event.type);
        expect(alerts).toContain('ENROLMENT_APPROVED');
      }, h.timeout * 2);
    }
  });

  describe('lot X version 2 (X5) : devis, accepter et payer', () => {
    it('lot C (T2) : espace de vérification réservé au payeur ; pièce consultée ; chronologie sans identifiant [P-01, P-02, D-05, T-02]', async () => {
      const requester = await h.as('REQUESTER');
      // Le test crée lui-même la réutilisation (comme X4) : le même devis joint d’abord à un autre dossier. h.file peut rendre
      // un contenu unique à chaque appel (finition) : rien ne dépend des dossiers laissés par les autres tests.
      const sameQuote = h.file('QUOTE');
      await submitHealth(requester, { counterpartyPhone: h.phones.PAYER }, sameQuote);
      const tx0 = await submitHealth(requester, { counterpartyPhone: h.phones.PAYER }, sameQuote);
      const tr = tx0.tranches[0]!;
      expect(await code(requester.getRequestView(tr.id))).toBe('PAYER_ONLY');
      const payer = await h.as('PAYER');
      const view = await payer.getRequestView(tr.id);
      expect(view).toMatchObject({ trancheId: tr.id, txId: tx0.id, seq: 1, trancheCount: 1, status: 'SUBMITTED', txStatus: 'ACTIVE',
        amountMinor: 180_000, currency: 'XAF', purpose: 'Soins (test de contrat)', beneficiaryReference: 'RM-12', disputeOpen: false });
      expect(view.requester).toMatchObject({ role: 'REQUESTER', level: 'N2' });
      expect(view.provider.name).toBe('Cabinet (test de contrat)');
      expect(view.token?.state).toBe('ACTIVE');
      expect(view.plan.tranches.map((r) => r.id)).toEqual([tr.id]);
      expect(view.documents).toHaveLength(1);
      const doc = view.documents[0]!;
      expect(doc).toMatchObject({ kind: 'QUOTE', uploadedBy: 'REQUESTER' });
      expect(doc.reuseCount).toBeGreaterThanOrEqual(1);   // même fichier dans un autre dossier : signalé par un nombre (D-05)
      expect(doc.viewedAt).toBeUndefined();
      await payer.getDocumentAccess(doc.id);
      const after = await payer.getRequestView(tr.id);
      expect(after.documents[0]!.viewedAt).toBeTruthy();
      expect(after.payerDocumentsViewedAt).toBeTruthy();
      // Chronologie : liste blanche, l’acteur est un rôle vu par le payeur ; ni identifiant ni numéro d’une autre partie.
      expect(after.timeline.map((e) => e.event)).toEqual(expect.arrayContaining(['REQUEST_SUBMITTED', 'DOCUMENT_VIEWED']));
      expect(after.timeline.find((e) => e.event === 'DOCUMENT_VIEWED')).toMatchObject({ actor: 'YOU', documentKind: 'QUOTE' });
      expect(after.timeline.every((e) => ['YOU', 'PAYER', 'REQUESTER', 'PROVIDER', 'STAFF', 'SYSTEM'].includes(e.actor))).toBe(true);
      const raw = JSON.stringify(after);
      expect(raw).not.toContain(await h.userId('REQUESTER'));
      expect(raw).not.toContain(h.phones.REQUESTER.replace('+', ''));
      expect((await payer.timeline(tx0.id)).map((e) => e.event)).toContain('DOCUMENT_VIEWED');
      if (h.partyIsolation) {
        const other = await h.as('OTHER');
        expect(await code(other.getRequestView(tr.id))).toBe('TRANCHE_NOT_FOUND');
        expect(await code(other.getRequestView(newUuid()))).toBe('TRANCHE_NOT_FOUND');
        expect(await code(other.timeline(tx0.id))).toBe('TX_NOT_FOUND');
      }
    }, t);

    it('devis EUR simulé et figé, refus d’un devis inconnu, paiement avec le devis, rejeu de la même clé', async () => {
      const requester = await h.as('REQUESTER');
      const tx0 = await submitHealth(requester, { counterpartyPhone: h.phones.PAYER });
      const tr = tx0.tranches[0]!;
      expect(await code(requester.getQuote(tr.id))).toBe('PAYER_ONLY');
      const payer = await h.as('PAYER');
      const same = await payer.getQuote(tr.id);
      // Lot C (T5) : sans barème, frais et total « à fixer » (null) ; en développement, débit sans frais marqué dev_only [P-03].
      expect(same).toMatchObject({ source: 'IDENTITY', rate: '1', requestCurrency: 'XAF', debitCurrency: 'XAF', debitAmountMinor: 180_000,
        totalDebitMinor: null, feesConfigured: false, devOnlyTotalMinor: 180_000, fees: { serviceMinor: null, fxMinor: 0, methodMinor: null } });
      const eur = await payer.getQuote(tr.id, 'EUR');
      // 180 000 XAF / 655,957 = 274,41 € (arrondi au supérieur) ; aucun frais sans barème.
      expect(eur).toMatchObject({ source: 'SIMULATED', simulated: true, debitCurrency: 'EUR', debitAmountMinor: 27_441, totalDebitMinor: null,
        devOnlyTotalMinor: 27_441, fees: { serviceMinor: null, fxMinor: null, methodMinor: null } });
      expect(Date.parse(eur.expiresAt)).toBeGreaterThan(Date.parse(eur.quotedAt));
      expect(await code(payer.getQuote(tr.id, 'USD'))).toBe('QUOTE_UNAVAILABLE');
      expect(await code(payer.acceptAndPay(tr.id, newUuid(), newUuid()))).toBe('QUOTE_INVALID');
      const key = newUuid();
      const paid = await payer.acceptAndPay(tr.id, eur.id, key);
      expect(paid.tranches[0]).toMatchObject({ status: 'PAID', fundsState: 'NONE' });
      expect((await payer.acceptAndPay(tr.id, eur.id, key)).tranches[0]!.status).toBe('PAID');   // même clé : même résultat
      expect(await code(payer.getQuote(tr.id))).toBe('TX_NOT_ACTIVE');                            // opération close après paiement
    }, h.timeout);

    it('lot C (T5) : moyens déclarés par le serveur, moyen choisi dans le devis (tentative : 10_lotc.sql) ; devis expiré refusé, nouveau devis accepté [P-03, P-05]', async () => {
      const requester = await h.as('REQUESTER');
      const tx0 = await submitHealth(requester, { counterpartyPhone: h.phones.PAYER });
      const tr = tx0.tranches[0]!;
      const payer = await h.as('PAYER');
      const methods = await payer.paymentMethods('EUR');
      expect(methods.length).toBeGreaterThan(0);
      expect(methods).not.toContain('SIMULATED');
      const card = await payer.getQuote(tr.id, 'EUR', 'CARD');
      expect(card).toMatchObject({ method: 'CARD', debitCurrency: 'EUR', feesConfigured: false });
      if (h.expireQuote) {
        await h.expireQuote(card.id);
        expect(await code(payer.acceptAndPay(tr.id, card.id, newUuid()))).toBe('QUOTE_EXPIRED');
      }
      const fresh = await payer.getQuote(tr.id, 'EUR', 'MOBILE_MONEY');
      const paid = await payer.acceptAndPay(tr.id, fresh.id, newUuid());
      expect(paid.tranches[0]!.status).toBe('PAID');
      expect(await code(payer.acceptAndPay(tr.id, fresh.id, newUuid()))).not.toBe('OK');   // devis à usage unique
    }, h.timeout);

    it('lot C (T6) : référence révoquée : refus avec sa raison ; échec du partenaire : demande de nouveau soumise, nouvel essai avec un nouveau devis [P-05, P-08]', async () => {
      const requester = await h.as('REQUESTER');
      const revoked = await submitHealth(requester, { counterpartyPhone: h.phones.PAYER });
      const r = revoked.tranches[0]!;
      const payer = await h.as('PAYER');
      const q0 = await payer.getQuote(r.id, undefined, 'CARD');
      await (await h.as('REQUESTER')).revokeToken(r.id, 'Erreur de montant');
      const err = await (await h.as('PAYER')).acceptAndPay(r.id, q0.id, newUuid()).then(() => null, (e: { code?: string; details?: { reason?: string } }) => e);
      expect(err?.code).toBe('TOKEN_REVOKED');
      expect(err?.details?.reason).toBe('Erreur de montant');
      if (!h.paymentScenario) return;
      const tx0 = await submitHealth(await h.as('REQUESTER'), { counterpartyPhone: h.phones.PAYER });
      const tr = tx0.tranches[0]!;
      const p = await h.as('PAYER');
      await h.paymentScenario('FAILURE');
      try {
        const failed = await p.acceptAndPay(tr.id, (await p.getQuote(tr.id, undefined, 'CARD')).id, newUuid());
        expect(failed.tranches[0]!.status).toBe('SUBMITTED');
      } finally { await h.paymentScenario('SUCCESS'); }
      expect((await p.getRequestView(tr.id)).timeline.map((e) => e.event)).toContain('PAYMENT_FAILED');
      const ok = await p.acceptAndPay(tr.id, (await p.getQuote(tr.id, undefined, 'CARD')).id, newUuid());
      expect(ok.tranches[0]!.status).toBe('PAID');
    }, h.timeout);

    it('lot C (T7) : authentification renforcée inactive sans seuil ; au-delà du seuil, code SMS récent exigé puis paiement repris [exigence 5.2]', async () => {
      if (!h.stepUp) return;
      const tx0 = await submitHealth(await h.as('REQUESTER'), { counterpartyPhone: h.phones.PAYER });
      const tr = tx0.tranches[0]!;
      const payer = await h.as('PAYER');
      await h.stepUp.smsVerified(undefined);
      try {
        await h.stepUp.threshold({ XAF: 100_000 });
        const key = newUuid();
        expect(await code(payer.acceptAndPay(tr.id, (await payer.getQuote(tr.id, undefined, 'CARD')).id, key))).toBe('STEP_UP_REQUIRED');
        await h.stepUp.smsVerified(new Date(Date.now() - 10 * 60_000).toISOString());   // hors fenêtre
        expect(await code(payer.acceptAndPay(tr.id, (await payer.getQuote(tr.id, undefined, 'CARD')).id, key))).toBe('STEP_UP_REQUIRED');
        await h.stepUp.smsVerified(new Date().toISOString());
        expect((await payer.acceptAndPay(tr.id, (await payer.getQuote(tr.id, undefined, 'CARD')).id, key)).tranches[0]!.status).toBe('PAID');
      } finally {
        await h.stepUp.threshold(null);
      }
      const other = await submitHealth(await h.as('REQUESTER'), { counterpartyPhone: h.phones.PAYER });
      const p2 = await h.as('PAYER');
      expect((await p2.acceptAndPay(other.tranches[0]!.id, (await p2.getQuote(other.tranches[0]!.id, undefined, 'CARD')).id, newUuid())).tranches[0]!.status).toBe('PAID');
    }, h.timeout);

    it('lot D (T2) : lecture du demandeur : ses seules demandes, payeur par son nom (jamais son numéro), question en cours, groupe [S-01, S-02, S-07, T-02]', async () => {
      const requester = await h.as('REQUESTER');
      const tx0 = await submitHealth(requester, { counterpartyPhone: h.phones.PAYER });
      const tr = tx0.tranches[0]!;
      const mine = (await (await h.as('REQUESTER')).listMyRequests()).find((r) => r.txId === tx0.id);
      expect(mine).toMatchObject({ status: 'ACTIVE', group: 'IN_PROGRESS', myRole: 'REQUESTER', currency: 'XAF', totalAmountMinor: 180_000, overdue: false });
      expect(mine!.tranches.map((r) => r.id)).toEqual([tr.id]);
      expect(mine!.documents.map((d) => d.kind)).toContain('QUOTE');
      expect(mine!.payer).toBeDefined();
      expect(JSON.stringify(mine)).not.toContain(h.phones.PAYER.replace('+', ''));
      expect(mine!.timeline.map((e) => e.event)).toContain('REQUEST_SUBMITTED');
      // Le payeur n’en est pas l’initiateur : la demande n’est pas dans sa lecture (place tirée de l’opération).
      const payer = await h.as('PAYER');
      expect((await payer.listMyRequests()).some((r) => r.txId === tx0.id)).toBe(false);
      await payer.requestInfo(tr.id, 'Pouvez-vous joindre le devis signé ?');
      const asked = (await (await h.as('REQUESTER')).listMyRequests()).find((r) => r.txId === tx0.id)!;
      expect(asked.group).toBe('TO_DO');
      expect(asked.question).toMatchObject({ trancheId: tr.id, seq: 1, body: 'Pouvez-vous joindre le devis signé ?' });
      if (h.partyIsolation) expect((await (await h.as('OTHER')).listMyRequests()).some((r) => r.txId === tx0.id)).toBe(false);
    }, h.timeout);

    it('lot D (T4) : réponse avec une pièce nouvelle, seulement pendant « Informations demandées » ; la demande redevient « Soumise » [S-03]', async () => {
      const requester = await h.as('REQUESTER');
      const tx0 = await submitHealth(requester, { counterpartyPhone: h.phones.PAYER });
      const tr = tx0.tranches[0]!;
      expect(await code(requester.addInfoDocument(tr.id, h.file('QUOTE')))).toBe('DOCUMENT_LOCKED');   // aucune question : pièces immuables
      const payer = await h.as('PAYER');
      await payer.requestInfo(tr.id, 'Pouvez-vous joindre la quittance ?');
      expect(await code((await h.as('PAYER')).addInfoDocument(tr.id, h.file('QUOTE')))).toBe('INITIATOR_ONLY');
      if (h.partyIsolation) expect(await code((await h.as('OTHER')).addInfoDocument(tr.id, h.file('QUOTE')))).toBe('TRANCHE_NOT_FOUND');
      const doc = await (await h.as('REQUESTER')).addInfoDocument(tr.id, { ...h.file('QUOTE'), name: 'quittance.pdf' });
      expect(doc).toMatchObject({ trancheId: tr.id, name: 'quittance.pdf' });
      expect(doc.reuseCount).toBeGreaterThanOrEqual(0);
      const back = await (await h.as('REQUESTER')).answerInfo(tr.id, 'Voici la quittance signée.');
      expect(back.tranches[0]!.status).toBe('SUBMITTED');
      expect(await code((await h.as('REQUESTER')).addInfoDocument(tr.id, h.file('QUOTE')))).toBe('DOCUMENT_LOCKED');
      const mine = (await (await h.as('REQUESTER')).listMyRequests()).find((r) => r.txId === tx0.id)!;
      expect(mine.documents.map((d) => d.kind)).toEqual(expect.arrayContaining(['QUOTE', 'INFO_ANSWER']));
      expect(mine.question).toBeUndefined();
      const view = await (await h.as('PAYER')).getRequestView(tr.id);
      expect(view.documents.find((d) => d.id === doc.id)).toMatchObject({ kind: 'INFO_ANSWER', uploadedBy: 'REQUESTER' });
      expect(view.timeline.map((e) => e.event)).toEqual(expect.arrayContaining(['DOCUMENT_ADDED', 'INFO_ANSWERED']));
    }, h.timeout);

    it('lot D (T5) : annulation avant tout paiement par l’initiateur seulement ; « Terminées », chronologie [S-04, S-07]', async () => {
      const tx0 = await submitHealth(await h.as('REQUESTER'), { counterpartyPhone: h.phones.PAYER });
      if (h.partyIsolation) expect(await code((await h.as('PAYER')).cancelOperation(tx0.id))).not.toBe('OK');
      const done = await (await h.as('REQUESTER')).cancelOperation(tx0.id);
      expect(done.status).toBe('CANCELLED');
      expect(done.tranches[0]!.status).toBe('CANCELLED');
      const mine = (await (await h.as('REQUESTER')).listMyRequests()).find((r) => r.txId === tx0.id)!;
      expect(mine.group).toBe('DONE');
      expect(mine.timeline.map((e) => e.event)).toContain('REQUEST_CANCELLED');
      expect(await code((await h.as('PAYER')).getQuote(tx0.tranches[0]!.id, undefined, 'CARD'))).toBe('TX_NOT_ACTIVE');
    }, h.timeout);

    it('lot E (T2) : vente d’un commerçant N2, soumise avec son QR ; QR renouvelé, à usage unique ; prise en charge par le client [M-01, M-02, M-06]', async () => {
      expect(await code((await h.as('OTHER')).createSale({ amountMinor: 12_500, detail: 'Sac de riz' }))).toBe('ENROLMENT_REQUIRED');
      const merchant = await h.as('REQUESTER');   // compte de test enrôlé N2 : tout compte N2 vend (K8)
      expect(await code(merchant.createSale({ amountMinor: 0, detail: 'Sac de riz' }))).toBe('VALIDATION');
      expect(await code(merchant.createSale({ amountMinor: 12_500, detail: ' a ' }))).toBe('VALIDATION');
      expect(await code(merchant.createSale({ amountMinor: 12_500, detail: 'Sac de riz', payerPhone: h.phones.REQUESTER }))).toBe('SELF_PAYER');
      const sale = await merchant.createSale({ amountMinor: 12_500, detail: '  Sac de riz 25 kg (test de contrat) ' });
      expect(sale).toMatchObject({ amountMinor: 12_500, currency: 'XAF', detail: 'Sac de riz 25 kg (test de contrat)' });
      expect(sale.qr.reference).toMatch(/^[0-9a-f]{32}$/);
      expect(decodePresentation(encodePresentation(sale.qr.reference))).toBe(sale.qr.reference);
      const left = Date.parse(sale.qr.expiresAt) - Date.now();
      expect(left).toBeGreaterThan(0);
      expect(left).toBeLessThanOrEqual(120_000);   // 90 s en développement (paramètre ouvert 2), marge d’horloge
      const mine = (await (await h.as('REQUESTER')).listMyRequests()).find((r) => r.txId === sale.txId);
      expect(mine).toMatchObject({ vertical: SALE_MODULE_CODE, status: 'ACTIVE', settlementMode: 'DIRECT', myRole: 'PROVIDER', totalAmountMinor: 12_500 });
      expect(mine!.tranches.map((r) => [r.id, r.status])).toEqual([[sale.trancheId, 'SUBMITTED']]);
      // Le commerçant ne prend pas en charge sa propre vente (même réponse qu’une référence inconnue).
      expect(await code((await h.as('REQUESTER')).claimPresentation(sale.qr.reference))).toBe('UNKNOWN_REFERENCE');
      // Renouvellement : l’ancien QR est révoqué ; le nouveau est pris en charge une seule fois.
      const qr2 = await (await h.as('REQUESTER')).issuePresentationQr(sale.trancheId);
      expect(qr2.reference).not.toBe(sale.qr.reference);
      const payer = await h.as('PAYER');
      expect(await code(payer.claimPresentation(sale.qr.reference))).toBe('TOKEN_REVOKED');
      const claim = await (await h.as('PAYER')).claimPresentation(qr2.reference);
      expect(claim).toMatchObject({ trancheId: sale.trancheId, txId: sale.txId, amountMinor: 12_500, currency: 'XAF' });
      expect(typeof claim.initiatorName).toBe('string');
      expect(await code((await h.as('PAYER')).claimPresentation(qr2.reference))).toBe('TOKEN_USED');
      // Un tiers après la prise en charge : contrôlé par 12_lote.sql (pas ici : chaque échec compte dans la limite horaire du compte).
      // Le client décide dans son espace de vérification (lot C) : montant et commerçant lus auprès du serveur.
      const view = await (await h.as('PAYER')).getRequestView(sale.trancheId);
      expect(view).toMatchObject({ status: 'SUBMITTED', amountMinor: 12_500, currency: 'XAF', vertical: SALE_MODULE_CODE });
      expect(view.requester).toMatchObject({ role: 'PROVIDER' });
      expect(await code((await h.as('PAYER')).issuePresentationQr(sale.trancheId))).toBe('INITIATOR_ONLY');
    }, h.timeout);

    it('lot E (T4) : le client refuse la vente (motif OTHER, sans précision) ; le commerçant la voit refusée, QR sans valeur [M-05]', async () => {
      const sale = await (await h.as('REQUESTER')).createSale({ amountMinor: 3_000, detail: 'Savon (test de contrat)' });
      await (await h.as('PAYER')).claimPresentation(sale.qr.reference);
      const done = await (await h.as('PAYER')).rejectRequest(sale.trancheId, 'OTHER');
      expect(done.tranches.find((r) => r.id === sale.trancheId)?.status).toBe('REJECTED');
      const mine = (await (await h.as('REQUESTER')).listMyRequests()).find((r) => r.txId === sale.txId)!;
      expect(mine.tranches[0]!.status).toBe('REJECTED');
      expect(mine.refusal).toMatchObject({ trancheId: sale.trancheId, reasonCode: 'OTHER' });
      expect(mine.refusal?.note).toBeUndefined();
      // Le refus de la seule demande ferme l’opération : plus aucun QR (TX_NOT_ACTIVE, comme le serveur).
      expect(mine.status).not.toBe('ACTIVE');
      expect(await code((await h.as('REQUESTER')).issuePresentationQr(sale.trancheId))).toBe('TX_NOT_ACTIVE');
    }, h.timeout);

    // ——— Lot F : témoins. Demande créée par le payeur lui-même : le compte « demandeur » n’en est pas partie et sert de témoin. ———
    const consent = { consentVersion: WITNESS_CONSENT_VERSION, locale: 'fr' as const };
    it('lot F (T2) : témoin bloquant désigné par le payeur ; il accepte, déclare avec une pièce ; le paiement attend sa déclaration [W-01, W-02, W-04, W-06, W-07]', async () => {
      const payer = await h.as('PAYER');
      const tx = await submitHealth(payer, { creatorRole: 'PAYER' });
      const trancheId = tx.tranches[0]!.id;
      const subject = 'La facture des soins (test de contrat)';
      const w = await payer.designateWitness(trancheId, { phone: h.phones.REQUESTER, subject, blocking: true });
      expect(w).toMatchObject({ trancheId, status: 'INVITED', blocking: true, removed: false, subject });
      expect(await code(payer.designateWitness(trancheId, { phone: h.phones.REQUESTER, subject, blocking: false }))).toBe('WITNESS_DUPLICATE');
      expect(await code(payer.designateWitness(trancheId, { phone: h.phones.PAYER, subject, blocking: false }))).toBe('WITNESS_NOT_ALLOWED');
      expect((await payer.getRequestView(trancheId)).witnessPending).toBe(1);
      expect(await code(payer.payTranche(trancheId, newUuid()))).toBe('WITNESS_PENDING');
      if (h.partyIsolation) expect(await code((await h.as('OTHER')).getWitnessView(w.id))).toBe('WITNESS_NOT_FOUND');

      const witness = await h.as('REQUESTER');
      const inv = (await witness.listWitnessInvitations()).find((x) => x.id === w.id)!;
      expect(inv).toMatchObject({ status: 'INVITED', subject, open: true, request: { vertical: 'HEALTH', amountMinor: 180_000, currency: 'XAF' } });
      expect(inv.documents).toBeUndefined();   // aucune pièce avant l’acceptation [W-07]
      expect(await code(witness.submitWitnessStatement(w.id, { outcome: 'CONFIRMED', statement: 'Vu sur place' }))).toBe('WITNESS_CLOSED');
      expect(await code(witness.acceptWitness(w.id, { hasLink: false, notCertification: false, ...consent }))).toBe('CONSENT_REQUIRED');
      expect(await code(witness.acceptWitness(w.id, { hasLink: false, linkDetail: 'cousin', notCertification: true, ...consent }))).toBe('VALIDATION');
      const accepted = await witness.acceptWitness(w.id, { hasLink: false, notCertification: true, ...consent });
      expect(accepted.status).toBe('ACCEPTED');
      expect(accepted.documents).toEqual([]);   // module Santé : jamais de pièce pour le témoin (décision A)
      expect(await code(witness.submitWitnessStatement(w.id, { outcome: 'CONFIRMED', statement: ' ' }))).toBe('REASON_REQUIRED');
      const done = await witness.submitWitnessStatement(w.id, { outcome: 'CONFIRMED', statement: 'J’ai vu la facture à l’accueil.', files: [h.file('WITNESS')] });
      expect(done.status).toBe('CONFIRMED');
      expect(done.myDocuments).toHaveLength(1);
      expect(done.myDocuments![0]!.contentHash).toMatch(/^[0-9a-f]{64}$/);
      expect(await code(witness.submitWitnessStatement(w.id, { outcome: 'ANOMALY', statement: 'Autre chose' }))).toBe('WITNESS_CLOSED');

      const view = await payer.getRequestView(trancheId);
      expect(view.witnessPending).toBe(0);
      const seen = view.witnesses.find((x) => x.id === w.id)!;
      expect(seen).toMatchObject({ status: 'CONFIRMED', statement: 'J’ai vu la facture à l’accueil.', hasLink: false, blocking: true });
      expect(seen.documents).toHaveLength(1);
      expect(view.documents.some((d) => d.kind === 'WITNESS_EVIDENCE')).toBe(false);
      expect(await payer.getDocumentAccess(seen.documents![0]!.id)).toMatchObject({ contentHash: seen.documents![0]!.contentHash });
      expect(view.timeline.some((e) => e.event === 'WITNESS_DECLARED' && e.actor === 'WITNESS')).toBe(true);
      expect((await payer.payTranche(trancheId, newUuid())).tranches[0]!.status).not.toBe('SUBMITTED');
    }, h.timeout);
    it('lot F (T2) : lien déclaré ; le payeur ne veut plus attendre, ou retire le témoin, tant qu’il n’a pas déclaré (décision C) [W-03, W-06]', async () => {
      const payer = await h.as('PAYER');
      const tx = await submitHealth(payer, { creatorRole: 'PAYER' });
      const trancheId = tx.tranches[0]!.id;
      const w = await payer.designateWitness(trancheId, { phone: h.phones.REQUESTER, subject: 'Les soins (test de contrat)', blocking: true });
      const witness = await h.as('REQUESTER');
      const accepted = await witness.acceptWitness(w.id, { hasLink: true, linkDetail: 'Voisin du demandeur', notCertification: true, ...consent });
      expect(accepted).toMatchObject({ hasLink: true, linkDetail: 'Voisin du demandeur' });
      const back = await h.as('PAYER');
      expect((await back.getRequestView(trancheId)).witnesses.find((x) => x.id === w.id)).toMatchObject({ hasLink: true, linkDetail: 'Voisin du demandeur' });
      expect((await back.updateWitness(w.id, 'STOP_WAITING')).blocking).toBe(false);
      expect((await back.getRequestView(trancheId)).witnessPending).toBe(0);
      expect((await back.updateWitness(w.id, 'REMOVE')).removed).toBe(true);
      expect(await code(back.updateWitness(w.id, 'REMOVE'))).toBe('WITNESS_CLOSED');
      expect(await code((await h.as('REQUESTER')).getWitnessView(w.id))).toBe('WITNESS_NOT_FOUND');
    }, h.timeout);
  });
}
