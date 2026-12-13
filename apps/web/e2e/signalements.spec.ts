import { expect, test } from '@playwright/test';

import { STAFF } from './env';
import { RUN, activeDossier, cleanup, seedSignal, staffClient, txRef } from './fixtures';
import { row, signIn, staffPage } from './helpers';

test.describe.configure({ mode: 'serial' });
test.afterAll(cleanup);

// Finition (T5) : écran « Signalements » (maquette « Bureau signalements », critère B-04 ; décisions Q4 a à d).

test('compte signalé (trop de références inconnues) : « Classer sans suite » seulement, motif obligatoire, décision journalisée', async ({ page }) => {
  const s = seedSignal(STAFF.USER.email);
  await signIn(page, STAFF.A.email, '/signalements');
  await expect(page.getByRole('heading', { name: 'Signalements', level: 1 })).toBeVisible();
  await expect(page.getByText('Comportements suspects et suspensions pour fraude', { exact: true })).toBeVisible();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Signalements' })).toHaveAttribute('aria-current', 'page');
  const line = row(page, `Compte ${s.account}…`).first();
  await expect(line).toContainText('Trop de références inconnues');
  await expect(line).toContainText('11 échecs en une heure');
  await line.click();
  const panel = page.locator('aside.panel');
  await expect(panel.getByRole('heading', { name: `Compte ${s.account}…, trop de références inconnues` })).toBeFocused();
  await expect(panel.getByRole('button', { name: 'Suspendre l’opération' })).toHaveCount(0);   // un compte ne se suspend pas (Q4 b)
  await panel.getByRole('button', { name: 'Classer sans suite' }).click();
  await expect(panel.getByRole('alert')).toHaveText('Indiquez le motif (3 caractères minimum).');
  const reason = `Erreurs de saisie, vérifié par téléphone ${RUN}`;
  await panel.getByLabel(/^Motif/).fill(reason);
  await panel.getByRole('button', { name: 'Classer sans suite' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Classer sans suite' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Signalement classé sans suite' })).toBeVisible();
  // Retiré de la file ; la décision reste lisible par le personnel, par signal_history (signal_decisions, en ajout seul, n’est
  // lisible que par les fonctions, 0057).
  const sb = await staffClient(STAFF.A.email);
  const queue = ((await sb.rpc('signal_queue')).data ?? []) as Array<{ id: string; accountRef?: string }>;
  expect(queue.map((r) => r.id)).not.toContain(s.signal);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Signalements', level: 1 })).toBeVisible();
  await expect(row(page, `Compte ${s.account}…`)).toHaveCount(queue.filter((r) => r.accountRef === s.account).length);
  expect((await sb.from('signal_decisions').select('id')).error?.code).toBe('42501');   // aucune lecture directe
  const { data } = await sb.rpc('signal_history', { p_signal: s.signal });
  expect(data).toMatchObject({ state: 'CLOSED', txId: null, decisions: [{ action: 'DISMISSED', reason, byMe: true }] });
});

test('son propre compte signalé : visible, aucune action ; un autre validateur le traite (Q4 d)', async ({ browser }) => {
  const s = seedSignal(STAFF.PARTY.email);
  const p = await staffPage(browser, STAFF.PARTY.email, '/signalements');
  await row(p, `Compte ${s.account}…`).first().click();
  const panel = p.locator('aside.panel');
  await expect(panel).toContainText('Ce signalement concerne votre propre compte : un autre validateur le traite.');
  await expect(panel.getByRole('button', { name: 'Classer sans suite' })).toHaveCount(0);
  await expect(panel.getByLabel(/^Motif/)).toHaveCount(0);
  // Par l’API aussi : refus.
  const own = await staffClient(STAFF.PARTY.email);
  const res = await own.rpc('decide_signal', { p_signal: s.signal, p_action: 'DISMISS', p_reason: 'Mes propres essais' });
  expect(res.error?.hint).toBe('VALIDATOR_IS_PARTY');
  // Nettoyage : un autre validateur le classe (le signalement ne reste pas dans la file des exécutions suivantes).
  const a = await staffClient(STAFF.A.email);
  expect((await a.rpc('decide_signal', { p_signal: s.signal, p_action: 'DISMISS', p_reason: 'Compte de test (e2e)' })).error).toBeNull();
});

test('pièce réutilisée par un autre demandeur : suspendre l’opération (paiement bloqué), puis lever la suspension, journal', async ({ page }) => {
  // Le demandeur et le payeur (pour lui-même) joignent la même attestation : même empreinte, deux initiateurs.
  // Seul test qui garde volontairement le même fichier (sameFile) : partout ailleurs, chaque pièce est unique.
  await activeDossier({ amountMinor: 120_000, purpose: `Collège A ${RUN}`, sameFile: true });
  const reused = await activeDossier({ by: 'PAYER', amountMinor: 130_000, purpose: `Collège B ${RUN}`, sameFile: true });
  const ref = txRef(reused.id);
  const sb = await staffClient(STAFF.A.email);
  const signal = (((await sb.rpc('signal_queue')).data ?? []) as Array<{ id: string; txId?: string }>).find((r) => r.txId === reused.id)?.id;
  expect(signal).toMatch(/^DOC-/);
  await signIn(page, STAFF.A.email, '/signalements');
  const line = row(page, ref);
  await expect(line).toContainText('Pièce réutilisée');
  await expect(line).toContainText('Même pièce que');
  await line.click();
  const panel = page.locator('aside.panel');
  await expect(panel.getByRole('heading', { name: `${ref}, pièce réutilisée` })).toBeFocused();
  await expect(panel).toContainText('a la même empreinte qu’une pièce de l’opération');
  await expect(panel).toContainText(`Scolarité · Collège B ${RUN}`);
  await expect(panel).toContainText('Une suspension bloque tout paiement et toute libération de fonds jusqu’à sa levée.');
  await panel.getByLabel(/^Motif/).fill('Attestation identique à celle d’un autre demandeur');
  await panel.getByRole('button', { name: 'Suspendre l’opération' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(`Suspendre l’opération ${ref} ?`);
  await dialog.getByRole('button', { name: 'Suspendre l’opération' }).click();
  await expect(page.getByRole('status').filter({ hasText: `${ref} : opération suspendue` })).toBeVisible();
  await expect(row(page, ref)).toContainText('Opération suspendue');

  // Suspendue : aucun devis, donc aucun paiement (B-04) ; la suspension est au journal de l’opération.
  expect((await sb.from('transactions').select('status').eq('id', reused.id).single()).data?.status).toBe('SUSPENDED');
  const audit = await sb.rpc('bo_audit', { p_tx: reused.id });
  expect(JSON.stringify(audit.data)).toContain('OPERATION_SUSPENDED');

  await row(page, ref).click();
  await expect(panel).toContainText('Opération suspendue depuis ce signalement');
  await expect(panel).toContainText('Opération suspendue par vous');
  await expect(panel.getByRole('button', { name: 'Suspendre l’opération' })).toHaveCount(0);
  await panel.getByLabel(/^Motif/).fill('Attestation authentique, confirmée par l’établissement');
  await panel.getByRole('button', { name: 'Lever la suspension' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Lever la suspension' }).click();
  await expect(page.getByRole('status').filter({ hasText: `${ref} : suspension levée` })).toBeVisible();
  await expect(row(page, ref)).toHaveCount(0);
  expect((await sb.from('transactions').select('status').eq('id', reused.id).single()).data?.status).toBe('ACTIVE');
  const { data } = await sb.rpc('signal_history', { p_signal: signal });
  expect(data).toMatchObject({ state: 'CLOSED', txId: reused.id });
  expect((data as { decisions: Array<{ action: string }> }).decisions.map((d) => d.action)).toEqual(['SUSPENDED', 'LIFTED']);
});
