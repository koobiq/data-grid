// eslint-disable-next-line @eslint-community/eslint-comments/disable-enable-pair
/* eslint-disable @typescript-eslint/naming-convention */

import { expect, Locator, Page } from '@playwright/test';

export const getRow = (page: Page, rowIndex: number): Locator => page.locator(`.ag-row[row-index="${rowIndex}"]`);

export const getCell = (page: Page, rowIndex: number, colField: string): Locator =>
    getRow(page, rowIndex).locator(`.ag-cell[col-id="${colField}"]`);

export const isRowSelected = async (page: Page, rowIndex: number): Promise<boolean> =>
    getRow(page, rowIndex).evaluate((el: Element) => el.classList.contains('ag-row-selected'));

export const isCellFocused = async (page: Page, rowIndex: number, colField: string): Promise<boolean> =>
    getCell(page, rowIndex, colField).evaluate((el: Element) => el.classList.contains('ag-cell-focus'));

export const toggleRowSelection = async (page: Page, rowIndex: number): Promise<void> =>
    getRow(page, rowIndex).locator('.ag-checkbox-input').click();

export const waitForRowSelected = async (page: Page, rowIndex: number): Promise<void> =>
    // .first() avoids strict-mode violation when columns are pinned:
    // AG Grid renders one .ag-row element per pinned column group.
    expect(getRow(page, rowIndex).first()).toHaveClass(/ag-row-selected/);

/**
 * Waits for the grid to render its rows, which come over HTTP. Without it an assertion after a navigation shares its
 * timeout with loading the app, and `toBeHidden` passes before the grid exists. The column state may be restored
 * after the rows, so keep the assertions that follow it retrying.
 */
export const waitForRows = async (page: Page): Promise<void> => {
    await page.locator('.ag-row[row-index]').first().waitFor();
};

/** CDK DragDrop uses pointer events — manual mouse simulation is required. */
export const drag = async (page: Page, source: Locator, target: Locator): Promise<void> => {
    const from = await source.boundingBox();
    const to = await target.boundingBox();
    if (!from || !to) throw new Error('Bounding box not found');

    const srcX = from.x + from.width / 2;
    const srcY = from.y + from.height / 2;
    const tgtX = to.x + to.width / 2;
    const tgtY = to.y + to.height / 2;

    await page.mouse.move(srcX, srcY);
    await page.mouse.down();
    await page.mouse.move(srcX, srcY - 10); // past CDK's 5-px drag-start threshold
    await page.waitForTimeout(100);
    await page.mouse.move(tgtX, tgtY, { steps: 50 }); // slow enough for CDK to register each position
    await page.waitForTimeout(150); // hold so CDK registers the active drop list
    await page.mouse.up();
};

/** Read persisted JSON, letting malformed localStorage entries fail the test. */
export const storedJsonReader =
    <T>(key: string) =>
    async (page: Page): Promise<T | null> =>
        page.evaluate((name): T | null => {
            const stored = localStorage.getItem(name);
            // eslint-disable-next-line @typescript-eslint/no-unsafe-return
            return stored ? JSON.parse(stored) : null;
        }, key);

/** Treat missing or malformed JSON query parameters as absent state. */
export const queryJsonReader =
    <T>(key: string) =>
    async (page: Page): Promise<T | null> =>
        page.evaluate((name): T | null => {
            const item = new URLSearchParams(window.location.search).get(name);
            if (!item) return null;

            try {
                // eslint-disable-next-line @typescript-eslint/no-unsafe-return
                return JSON.parse(item);
            } catch {
                return null;
            }
        }, key);
