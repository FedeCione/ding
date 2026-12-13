import { expect, test as setup } from '@playwright/test';
import { OWNER } from './helpers';

setup('open the full system from the landing', async ({ page }) => {
  await page.goto('/es');
  await page.getByRole('button', { name: 'Abrir el sistema completo' }).click();

  await expect(page).toHaveURL(/\/es\/app\/agenda/);
  await expect(page.getByText('Estudio Brisa').first()).toBeVisible();
  await page.context().storageState({ path: OWNER });
});
