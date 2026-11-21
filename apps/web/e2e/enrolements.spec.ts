import { expect, test } from '@playwright/test';

import { STAFF } from './env';
import { RUN, seedEnrolment } from './fixtures';
import { row, staffPage } from './helpers';

test.describe.configure({ mode: 'serial' });

// Lot B (T7, W-03) : file des enrôlements N2, prise en charge, pièce demandée, accord, refus ; un validateur partie ne
// voit pas son propre dossier (critères V-07 et B-06).
test('enrôlement N2 : prise en charge, motif obligatoire, pièce demandée, puis le relecteur seul décide', async ({ browser }) => {
  const name = `Pharmacie ${RUN}`;
  seedEnrolment(name);
  const a = await staffPage(browser, STAFF.A.email, '/enrolements');
  await expect(a.getByRole('heading', { name: 'Enrôlements', level: 1 })).toBeVisible();
  const line = row(a, name);
  await expect(line).toContainText('N2');
  await expect(line).toContainText('Commerce');
  await expect(line).toContainText('3 sur 3');
  await expect(line).toContainText('À examiner');
  await line.click();
  const panel = a.locator('aside.panel');
  await expect(panel.getByRole('heading', { name: `${name}, N2` })).toBeFocused();
  await expect(panel).toContainText('RC/DLA/2026/B/0042');
  await expect(panel).toContainText('Prenez le dossier en charge');
  await panel.getByRole('button', { name: 'Prendre en charge' }).click();
  await expect(panel).toContainText('Vous examinez ce dossier.');
  // Motif obligatoire pour refuser ; pièce à choisir pour la demander.
  await panel.getByRole('button', { name: 'Refuser' }).click();
  await expect(panel.getByRole('alert')).toHaveText('Indiquez le motif (3 caractères minimum).');
  await panel.getByLabel(/^Motif/).fill('Attestation NIU illisible');
  await panel.getByRole('button', { name: 'Demander une pièce' }).click();
  await expect(panel.getByRole('alert')).toHaveText('Choisissez la pièce à reprendre.');
  await panel.getByLabel('Pièce à reprendre').selectOption({ label: 'Attestation NIU' });
  await panel.getByRole('button', { name: 'Demander une pièce' }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Demander une pièce' }).click();
  await expect(a.getByRole('status').filter({ hasText: `Pièce demandée à ${name}` })).toBeVisible();
  await expect(row(a, name)).toContainText('Pièce demandée');

  // Un autre validateur voit le dossier mais ne décide pas à la place du relecteur.
  const b = await staffPage(browser, STAFF.B.email, '/enrolements');
  await row(b, name).click();
  await expect(b.locator('aside.panel')).toContainText('en attente du demandeur');
  await expect(b.locator('aside.panel').getByRole('button', { name: /Accorder/ })).toHaveCount(0);
});

test('enrôlement N2 : accordé par un validateur non partie ; refusé avec motif', async ({ browser }) => {
  const grant = `Ets accordé ${RUN}`;
  seedEnrolment(grant);
  const a = await staffPage(browser, STAFF.A.email, '/enrolements');
  await row(a, grant).click();
  const panel = a.locator('aside.panel');
  await panel.getByRole('button', { name: 'Prendre en charge' }).click();
  await panel.getByRole('button', { name: 'Accorder N2' }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Accorder N2' }).click();
  await expect(a.getByRole('status').filter({ hasText: `${grant} : niveau N2 accordé` })).toBeVisible();
  await expect(row(a, grant)).toHaveCount(0);

  const refuse = `Ets refusé ${RUN}`;
  seedEnrolment(refuse);
  await a.reload();
  await row(a, refuse).click();
  await panel.getByRole('button', { name: 'Prendre en charge' }).click();
  await panel.getByLabel(/^Motif/).fill('Activité sans rapport avec les pièces');
  await panel.getByRole('button', { name: 'Refuser' }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Refuser' }).click();
  await expect(a.getByRole('status').filter({ hasText: `Demande de ${refuse} refusée` })).toBeVisible();
});

test('validateur partie : son propre dossier n’est pas dans sa file, un autre validateur le voit', async ({ browser }) => {
  const own = `Commerce du validateur ${RUN}`;
  seedEnrolment(own, STAFF.PARTY.email);
  const p = await staffPage(browser, STAFF.PARTY.email, '/enrolements');
  await expect(p.getByRole('heading', { name: 'Enrôlements', level: 1 })).toBeVisible();
  await expect(row(p, own)).toHaveCount(0);
  const a = await staffPage(browser, STAFF.A.email, '/enrolements');
  await expect(row(a, own)).toHaveCount(1);
});
