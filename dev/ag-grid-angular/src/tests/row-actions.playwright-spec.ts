import { expect, Locator, Page, test } from '@playwright/test';
import { getAgGridApi } from './utils/api';
import { getRow } from './utils/helpers';

const getScreenshotTarget = (page: Page): Locator => page.getByTestId('e2eScreenshotTarget');

test.describe('KbqAgGridRowActions', () => {
    test('shows actions overlay on hover with horizontal scroll', async ({ page }) => {
        await page.setViewportSize({ width: 650, height: 500 });
        await page.goto('/e2e/row-actions');
        await (
            await getAgGridApi(page)
        ).evaluate((api) => {
            api.applyColumnState({
                state: [
                    { colId: 'title', pinned: 'left' },
                    { colId: 'affectedHosts', pinned: 'right' }
                ]
            });
        });
        await getRow(page, 1).first().waitFor({ state: 'visible' });
        await getRow(page, 1).first().hover();
        await page.getByTestId('e2eDeleteRowButton').waitFor({ state: 'visible' });
        await page
            .locator('.ag-center-cols-viewport')
            .evaluate((element: HTMLElement) => element.scrollTo({ left: 15 }));
        await expect(getScreenshotTarget(page)).toHaveScreenshot('row-actions-hover-light.png');
    });

    test('removes row when Delete button is clicked', async ({ page }) => {
        await page.goto('/e2e/row-actions');
        const gridApi = await getAgGridApi(page);
        await getRow(page, 0).waitFor({ state: 'visible' });
        const rowsBefore = await gridApi.evaluate((api) => api.getDisplayedRowCount());
        await getRow(page, 0).hover();
        await page.getByTestId('e2eDeleteRowButton').click();
        await expect.poll(async () => gridApi.evaluate((api) => api.getDisplayedRowCount())).toBe(rowsBefore - 1);
    });
});
