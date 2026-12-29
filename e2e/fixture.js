import { test as base, expect } from '@playwright/test';

export { expect };

// Every browser test fails on a console error or an uncaught exception.
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await use(page);
    expect(errors).toEqual([]);
  },
});

export async function open(page) {
  await page.goto('/');
  await page.waitForFunction(() => window.tc);
}
