import { expect, test } from '@playwright/test';
import { pickFirstFreeTime } from './helpers';

test('the desk books a new client and charges the visit', async ({ page }) => {
  await page.goto('/es/app/agenda');
  await page.getByRole('button', { name: 'Nueva reserva' }).click();
  const panel = page.getByRole('region', { name: 'Nueva reserva' });
  await panel
    .getByLabel('Nombre', { exact: true })
    .fill('Prueba de punta a punta');
  await panel.getByLabel('Teléfono', { exact: true }).fill('(11) 5555-0100');
  await panel.getByRole('button', { name: /^Corte\s+\$/ }).click();
  await pickFirstFreeTime(panel);
  await panel.getByRole('button', { name: 'Reservar' }).click();

  // The new slip opens on its own, titled with the client's name.
  const slip = page.getByRole('region', { name: 'Prueba de punta a punta' });
  await expect(slip).toBeVisible();
  await slip.getByRole('button', { name: 'Cobrar', exact: true }).click();
  await slip.getByRole('button', { name: 'Tarjeta', exact: true }).click();
  await slip.getByRole('button', { name: /^Cobrar\s+\$/ }).click();

  await expect(page.getByText(/N\.º \d+: \$\s12\.500, Tarjeta/)).toBeVisible();
  await expect(slip.getByText('Cobrado')).toBeVisible();
});

test('a booking from the public page rings at the desk', async ({
  page,
  browser,
}) => {
  await page.goto('/es/app/agenda');
  await page.getByRole('button', { name: 'Página de reservas' }).click();
  const link = page.getByText(/\/es\/r\/[a-z0-9]+$/);
  const url = (await link.textContent())!.trim();

  // The client books from their own phone, with no session at all.
  const phone = await browser.newContext({
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    viewport: { width: 390, height: 844 },
  });
  const client = await phone.newPage();
  await client.goto(url);
  await client.getByRole('button', { name: /^Peinado 45 min/ }).click();
  await client.getByRole('button', { name: 'Cualquiera' }).click();
  await pickFirstFreeTime(client);
  await client.getByLabel('Nombre').fill('Clienta del QR');
  await client.getByLabel('Teléfono').fill('(11) 5555-0101');
  await client.getByRole('button', { name: 'Reservar' }).click();
  await expect(client.getByText('Reserva confirmada')).toBeVisible();
  await phone.close();

  // The bell polls every few seconds.
  await expect(
    page.getByRole('link', {
      name: /Nueva reserva en línea.*Clienta del QR, Peinado/,
    }),
  ).toBeVisible({ timeout: 10_000 });
  // The QR steps aside so the new booking can be seen.
  await expect(link).toBeHidden();
});

test('the front desk cannot see reports or download them', async ({ page }) => {
  await page.goto('/es/app/agenda');
  const desk = page.getByRole('button', { name: 'Recepción' });
  await desk.click();
  await expect(desk).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/es/app/reports');
  await expect(
    page.getByText('Los reportes los ve solo el dueño'),
  ).toBeVisible();
  const status = await page.evaluate(() =>
    fetch('/api/export?days=7&lang=es').then((r) => r.status),
  );
  expect(status).toBe(403);
});

test('the owner downloads the period as Excel', async ({ page }) => {
  await page.goto('/es/app/reports?days=7');
  await expect(page.getByText('Ventas por semana')).toBeVisible();

  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Descargar Excel' }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(
    /^timbre-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.xlsx$/,
  );
});

test('copies a win-back message for someone who stopped coming', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/es/app/clients?filter=lapsed');
  await page.getByRole('button', { name: 'Copiar mensaje' }).first().click();

  await expect(page.getByText('Mensaje copiado')).toBeVisible();
  const message = await page.evaluate(() => navigator.clipboard.readText());
  expect(message).toContain('Estudio Brisa');
});

test('records an expense and closes the till', async ({ page }) => {
  await page.goto('/es/app/cash');
  await page.getByLabel('Concepto').fill('Café');
  await page.getByLabel('Importe').fill('1500');
  await page.getByRole('button', { name: 'Registrar' }).click();
  await expect(page.getByText('Gasto: Café')).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar la caja' }).click();
  await expect(page.getByText(/Caja cerrada/)).toBeVisible();
});
