import { expect, Locator, Page, test } from '@playwright/test';

const getScreenshotTarget = (page: Page): Locator => page.getByTestId('e2eScreenshotTarget');
const getSkeletonCells = (page: Page): Locator => page.locator('.kbq-ag-grid-skeleton-cell');
const getDataRows = (page: Page): Locator => page.locator('.ag-row[row-index]');

test.describe('DevSkeletonCellRenderer', () => {
    test('renders skeleton cells on initial load', async ({ page }) => {
        await page.setViewportSize({ width: 1024, height: 600 });
        await page.goto('/e2e/skeleton-cell-renderer');
        await expect(getScreenshotTarget(page)).toHaveScreenshot('skeleton-cell-renderer-light.png');
    });

    test('skeleton cells are visible before data loads', async ({ page }) => {
        await page.goto('/e2e/skeleton-cell-renderer');
        await expect(getSkeletonCells(page).first()).toBeVisible();
    });

    test('data rows appear after block loads', async ({ page }) => {
        await page.goto('/e2e/skeleton-cell-renderer');
        await expect(getDataRows(page).first()).toBeVisible();
        const firstBlockSkeletons = Array.from(
            { length: 9 },
            (_, rowIndex) => `.ag-row[row-index="${rowIndex}"] .kbq-ag-grid-skeleton-cell`
        ).join(', ');
        await expect(page.locator(firstBlockSkeletons)).toHaveCount(0, { timeout: 5_000 });
    });

    test('subsequent blocks show skeletons while scrolling', async ({ page }) => {
        await page.setViewportSize({ width: 1024, height: 400 });
        await page.goto('/e2e/skeleton-cell-renderer');

        await expect(getDataRows(page).first()).toBeVisible();

        await getScreenshotTarget(page).evaluate((el) => el.querySelector('.ag-body-viewport')?.scrollTo(0, 10000));

        await expect(getSkeletonCells(page).first()).toBeVisible();
    });

    test('rows without data ignore the pointer from the moment they are inserted', async ({ page }) => {
        await page.setViewportSize({ width: 1024, height: 400 });
        await page.goto('/e2e/skeleton-cell-renderer');
        await expect(page.locator('.ag-row[row-id]').first()).toBeVisible({ timeout: 5_000 });

        const pointerEvents = await getScreenshotTarget(page).evaluate(
            async (grid) =>
                new Promise<string[]>((resolve) => {
                    const observer = new MutationObserver((records) => {
                        const rows = records
                            .flatMap(({ addedNodes }) => Array.from(addedNodes))
                            .filter((node): node is Element => node instanceof Element)
                            .filter((element) =>
                                element.matches('.ag-row:not([row-id]):not(:has(.kbq-ag-grid-skeleton-cell-renderer))')
                            );

                        if (rows.length > 0) {
                            observer.disconnect();
                            resolve(rows.map((row) => getComputedStyle(row).pointerEvents));
                        }
                    });

                    observer.observe(grid.querySelector('.ag-center-cols-container')!, { childList: true });
                    grid.querySelector('.ag-body-viewport')?.scrollTo(0, 10000);
                })
        );

        expect(new Set(pointerEvents)).toEqual(new Set(['none']));
    });

    test('back-dates the wave, so that rebuilding a row does not restart it', async ({ page }) => {
        await page.goto('/e2e/skeleton-cell-renderer');

        await expect
            .poll(
                async () =>
                    page.evaluate(() => {
                        const bar = document.querySelector('.kbq-ag-grid-skeleton-cell');

                        return bar === null ? 0 : Number.parseFloat(getComputedStyle(bar, '::after').animationDelay);
                    }),
                { timeout: 5_000 }
            )
            .toBeLessThan(0);
    });
});
