import type { Locator, Page } from '@playwright/test';

export const OWNER = 'e2e/.auth/owner.json';

const DAY = /^(lun|mar|mié|jue|vie|sáb|dom)\.? \d{1,2}$/i;
const TIME = /^\d{1,2}:\d{2}$/;

/** Walks the days on offer until one has a free time, and picks the first. */
export async function pickFirstFreeTime(scope: Page | Locator) {
  const days = scope.getByRole('button', { name: DAY });
  const times = scope.getByRole('button', { name: TIME });
  const count = await days.count();
  for (let i = 0; i < count; i += 1) {
    const day = days.nth(i);
    if (await day.isDisabled()) continue;
    await day.click();
    if (await times.count()) {
      const time = times.first();
      const label = (await time.textContent()) ?? '';
      await time.click();
      return label;
    }
  }
  throw new Error('No free time in the days on offer');
}
