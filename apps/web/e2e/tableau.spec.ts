import { expect, test } from '@playwright/test';

import { STAFF } from './env';
import { staffClient } from './fixtures';
import { signIn } from './helpers';

// Refonte v2 (T8) : tableau de bord du bureau (maquette W-00, migration 0059, décision V2-7). Lecture seule.

test('validateur : indicateurs de la période, litiges « — » (réservés aux administrateurs), courbe au clavier, tableau des données', async ({ page }) => {
  await signIn(page, STAFF.A.email, '/tableau-de-bord');
  await expect(page.getByRole('heading', { name: 'Tableau de bord', level: 1 })).toBeVisible();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Tableau de bord' })).toHaveAttribute('aria-current', 'page');
  const kpis = page.getByRole('region', { name: 'Indicateurs de la période' });
  await expect(kpis).toContainText('Délai médian jusqu’à la première décision (question, refus, contestation ou paiement)');
  await expect(kpis).toContainText('Depuis la première ouverture par le payeur');
  await expect(kpis.locator('.kpi').filter({ hasText: 'Litiges ouverts' })).toContainText('—');
  await expect(kpis.locator('.kpi').filter({ hasText: 'Litiges ouverts' })).toContainText('Réservé aux administrateurs');
  await expect(page.getByText(/fuseau Africa\/Douala/)).toBeVisible();
  // Courbe : focus, flèche gauche, la valeur du jour est annoncée.
  const curve = page.getByRole('group', { name: /Demandes soumises et paiements confirmés par jour/ });
  await curve.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: /demandes soumises, \d+ paiements confirmés/ })).toHaveCount(1);
  await page.getByText('Voir les données en tableau').click();
  await expect(page.locator('.curve-table tbody tr')).toHaveCount(14);
  // Période : 7 jours, puis module.
  await page.getByRole('radio', { name: '7 jours' }).click();
  await expect(page.getByRole('radio', { name: '7 jours' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.curve-table tbody tr')).toHaveCount(7);
  await expect(page.getByText(/Délais cibles de traitement\s*:\s*à fixer avec le client/)).toBeVisible();
  await expect(page.getByText(/solde/i)).toHaveCount(0);
});

test('administrateur : litiges comptés ; la base refuse une période au-delà du plafond', async ({ page }) => {
  await signIn(page, STAFF.ADMIN.email, '/tableau-de-bord');
  const disputes = page.getByRole('region', { name: 'Indicateurs de la période' }).locator('.kpi').filter({ hasText: 'Litiges ouverts' });
  await expect(page.locator('.queue').filter({ hasText: 'Litiges' })).toHaveAttribute('href', '/litiges');
  await expect(disputes).toContainText(/Dont \d+ après paiement/);
  const sb = await staffClient(STAFF.ADMIN.email);
  const { error } = await sb.rpc('bo_dashboard', { p_from: '2020-01-01', p_to: '2026-12-31' });
  expect(error?.hint).toBe('PERIOD_INVALID');
});

test('utilisateur ordinaire : bo_dashboard refusé par la base', async () => {
  const sb = await staffClient(STAFF.USER.email);
  const { error } = await sb.rpc('bo_dashboard');
  expect(error?.hint).toBe('VALIDATOR_ONLY');
});
