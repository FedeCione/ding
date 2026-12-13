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

test('a shared link shows a picture in the page’s language', async ({
  request,
}) => {
  for (const lang of ['es', 'en']) {
    // Link previews read the raw HTML, as a crawler gets it.
    const html = await (await request.get(`/${lang}`)).text();
    const meta = (key: string) =>
      html.match(
        new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`),
      )?.[1];

    const image = meta('og:image');
    expect(image).toMatch(new RegExp(`^https?://[^/]+/og-${lang}\\.jpg$`));
    expect(meta('og:image:width')).toBe('1200');
    expect(meta('og:image:height')).toBe('630');
    expect(meta('og:image:alt')).toBeTruthy();
    expect(meta('og:title')).toBeTruthy();
    expect(meta('og:site_name')).toBe('Ding');
    expect(meta('twitter:card')).toBe('summary_large_image');

    const picture = await request.get(new URL(image!).pathname);
    expect(picture.ok()).toBe(true);
    expect(picture.headers()['content-type']).toBe('image/jpeg');
  }
});

test('a visitor whose demo is gone goes back to the start', async ({
  page,
}) => {
  await page.goto('/es/app/agenda');

  await expect(page).toHaveURL(/\/es\?expired=1/);
  await expect(page.getByText('Esta demo ya se borró')).toBeVisible();
});
