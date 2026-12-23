import { expect, Locator, Page, test } from '@playwright/test';
import { getCell, toggleRowSelection, waitForRowSelected } from './utils/helpers';

const getCopyByCtrlCToggle = (page: Page): Locator => page.getByTestId('e2eCopyByCtrlCToggle');
const getCopyFormatSelect = (page: Page): Locator => page.getByTestId('e2eCopyFormatSelect');
const setClipboardText = async (page: Page, text: string): Promise<void> => {
    await page.evaluate(async (t) => navigator.clipboard.writeText(t), text);
};
const getClipboardText = async (page: Page): Promise<string> => {
    return page.evaluate(async () => navigator.clipboard.readText());
};
const openCopyExample = async (page: Page, format = 'tsv'): Promise<void> => {
    await page.goto('/e2e/copy-by-ctrl-c');
    await setClipboardText(page, '');
    if (format !== 'tsv') await getCopyFormatSelect(page).selectOption(format);
};
const pressCtrlC = async (page: Page): Promise<void> => page.keyboard.press('ControlOrMeta+c');

test.describe('KbqAgGridCopyByCtrlC', () => {
    test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

    test('does not copy when no rows are selected', async ({ page }) => {
        await openCopyExample(page);
        await setClipboardText(page, 'test');
        await getCell(page, 0, 'title').focus();
        await pressCtrlC(page);
        expect(await getClipboardText(page)).toBe('test');
    });

    for (const [format, description] of [
        ['tsv', 'TSV format by default'],
        ['csv', 'CSV'],
        ['json', 'JSON']
    ] as const) {
        test(`copies selected rows in ${description}`, async ({ page }) => {
            await openCopyExample(page, format);
            await toggleRowSelection(page, 2);
            await toggleRowSelection(page, 4);
            await toggleRowSelection(page, 5);
            await toggleRowSelection(page, 7);
            await waitForRowSelected(page, 7);
            await getCell(page, 4, 'title').focus();
            await pressCtrlC(page);
            await expect.poll(async () => getClipboardText(page)).not.toBe('');
            expect(await getClipboardText(page)).toMatchSnapshot(`selected-rows-${format}.txt`);
        });
    }

    test('copies selected rows in custom format', async ({ page }) => {
        await openCopyExample(page, 'custom');
        await toggleRowSelection(page, 8);
        await toggleRowSelection(page, 9);
        await waitForRowSelected(page, 8);
        await waitForRowSelected(page, 9);
        await getCell(page, 4, 'title').focus();
        await pressCtrlC(page);
        await expect.poll(async () => getClipboardText(page)).not.toBe('');
        expect(await getClipboardText(page)).toBe('Custom Copy Formatter Output. Selected Nodes: 2.');
    });

    test('does not copy when text is selected on the page', async ({ page }) => {
        await openCopyExample(page);
        await getCell(page, 4, 'title').click({ clickCount: 3 });
        await pressCtrlC(page);
        expect(await getClipboardText(page)).toMatch('Unexpected administrator sign-in');
    });

    test('does not copy when directive is disabled', async ({ page }) => {
        await openCopyExample(page);
        await getCopyByCtrlCToggle(page).evaluate((label: HTMLLabelElement) => label.click());
        await getCell(page, 4, 'title').focus();
        await pressCtrlC(page);
        expect(await getClipboardText(page)).toBe('');
    });
});
