import { expect, test } from '@playwright/test';

test('the production overview offers Options without E2E routes', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Options', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'E2E routes' })).toHaveCount(0);
});
