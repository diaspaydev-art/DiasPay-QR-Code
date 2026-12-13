import { expect, test } from '@playwright/test';

// Lot B : réinitialisation du mot de passe du personnel par code à 6 chiffres, jamais par lien ; même réponse que
// l’adresse ait un compte ou non (adresse inconnue : rien n’est envoyé).
test('mot de passe oublié : code à 6 chiffres, même message pour une adresse inconnue', async ({ page }) => {
  await page.goto('/mot-de-passe-oublie');
  await expect(page.getByText('DiasPay n’envoie jamais de lien.', { exact: false })).toBeVisible();
  await page.getByLabel('E-mail professionnel').fill(`inconnu.${Date.now()}@example.test`);
  await page.getByRole('button', { name: 'Recevoir un code' }).click();
  await expect(page.getByRole('status')).toContainText('un code vient d’être envoyé');
  await page.getByLabel('Code reçu par e-mail').fill('12');
  await page.getByLabel('Nouveau mot de passe').fill('un mot de passe assez long');
  await page.getByLabel('Confirmez le mot de passe').fill('un mot de passe assez long');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('p.banner.err')).toHaveText('Le code comporte 6 chiffres.');
  await page.getByLabel('Code reçu par e-mail').fill('000000');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('p.banner.err')).toHaveText('Code incorrect ou expiré. Demandez un nouveau code.');
});
