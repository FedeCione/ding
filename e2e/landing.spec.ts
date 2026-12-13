import { expect, test } from '@playwright/test';
import { pickFirstFreeTime } from './helpers';

test.use({ storageState: { cookies: [], origins: [] } });

test('a booking on the client’s phone lands on the front desk', async ({
  page,
}) => {
  await page.goto('/es');
  await page.getByRole('button', { name: /^Corte 30 min/ }).click();
  await page.getByRole('button', { name: 'Cualquiera' }).click();
  await pickFirstFreeTime(page);
  // The phone comes filled in with a sample client.
  await page.getByRole('button', { name: 'Reservar' }).click();

  await expect(page.getByText('Reserva confirmada')).toBeVisible();
  await expect(page.getByText(/Nueva reserva en línea:/)).toBeVisible();
});

test('a visitor whose demo is gone goes back to the start', async ({
  page,
}) => {
  await page.goto('/es/app/agenda');

  await expect(page).toHaveURL(/\/es\?expired=1/);
  await expect(page.getByText('Esta demo ya se borró')).toBeVisible();
});
