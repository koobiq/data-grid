import { expect, Locator, Page, test } from '@playwright/test';
import { getAgGridApi } from './utils/api';
import { enableDarkTheme } from './utils/theme';

const row = (page: Page, id: string): Locator => page.locator(`.ag-center-cols-container .ag-row[row-id="${id}"]`);
const toggle = (page: Page, id: string): Locator => row(page, id).getByRole('button');

const menuAction = async (page: Page, label: string): Promise<void> => {
    await page.locator('.kbq-settings-menu-trigger').click();
    await page.getByRole('menuitem', { name: label }).click();
};

test.beforeEach(async ({ page }) => {
    await page.goto('/e2e/tree-data');
    await expect(row(page, 'copy')).toBeVisible();
});

test('exposes the hierarchy and operates the focused tree cell without selecting rows', async ({ page }) => {
    await expect(page.getByRole('treegrid')).toBeVisible();
    await expect(row(page, 'copy')).toHaveAttribute('aria-level', '3');
    await expect(toggle(page, 'copy')).toHaveAccessibleName('ProjectAlpha');
    await expect(toggle(page, 'copy')).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle(page, 'project')).toHaveAttribute('aria-expanded', 'true');
    const cell = row(page, 'copy').locator('[col-id="name"]');
    await cell.focus();
    await page.keyboard.press('ArrowRight');
    await expect(row(page, 'draft')).toHaveAttribute('aria-level', '4');
    await expect(toggle(page, 'draft')).toHaveCount(0);
    await expect(cell).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(row(page, 'draft')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(row(page, 'draft')).toBeVisible();
    await expect(row(page, 'copy')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.ag-row-selected')).toHaveCount(0);
});

test('lays out folder links after the chevron and keeps file names plain', async ({ page }) => {
    const folder = row(page, 'copy').locator('[col-id="name"]');
    await expect(folder.getByRole('link')).toHaveAccessibleName('ProjectAlpha');
    await expect(folder.locator('.kbq-folder_16')).toBeVisible();
    await expect(page.locator('.ag-row-drag')).toHaveCount(0);
    const cell = await folder.boundingBox();
    const button = await toggle(page, 'copy').boundingBox();
    const icon = await folder.locator('.kbq-folder_16').boundingBox();
    const link = await folder.getByRole('link').boundingBox();
    expect(button!.x - cell!.x).toBe(4 + 2 * 12);
    expect(button).toMatchObject({ width: 24, height: 24 });
    // The icon font applies a fractional rotation to the glyph.
    expect(icon!.width).toBeCloseTo(16);
    expect(icon!.height).toBeCloseTo(16);
    expect(icon!.x - button!.x - button!.width).toBeCloseTo(4);
    expect(link!.x - icon!.x - icon!.width).toBeCloseTo(8);
    expect(link!.height).toBe(20);
    await toggle(page, 'copy').click();
    await expect(folder.locator('.kbq-folder-open_16')).toBeVisible();
    await expect(row(page, 'draft').getByRole('link')).toHaveCount(0);
    await expect(row(page, 'draft').locator('.kbq-ag-grid-tree-value')).toHaveCSS('line-height', '20px');
});

test('keeps the demo and tree state unchanged when activating placeholder links', async ({ page }) => {
    const url = page.url();
    const cell = row(page, 'copy').locator('[col-id="name"]');
    await cell.focus();
    await page.keyboard.press('Tab');
    await expect(cell.getByRole('link')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(cell).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(url);
    await expect(cell.getByRole('link')).toBeFocused();
    await expect(toggle(page, 'copy')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.ag-row-selected')).toHaveCount(0);
    await row(page, 'desktop').getByRole('checkbox').click();
    await row(page, 'project').getByRole('link').click();
    await expect(page).toHaveURL(url);
    await expect(toggle(page, 'project')).toHaveAttribute('aria-expanded', 'true');
    await expect(row(page, 'timeline')).toBeVisible();
    await expect(row(page, 'desktop').getByRole('checkbox')).toBeChecked();
    await expect(row(page, 'project').getByRole('checkbox')).not.toBeChecked();
});

test('tabs through branch links in both directions before leaving the cell', async ({ page }) => {
    const folder = row(page, 'copy');
    const cell = folder.locator('[col-id="name"]');
    const links = cell.getByRole('link');
    await links.evaluate((link) => {
        const second = document.createElement('a');
        second.href = '#';
        second.textContent = 'Details';
        link.after(second);
    });
    await cell.focus();
    await page.keyboard.press('Tab');
    await expect(links.first()).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(links.last()).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(links.first()).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(cell).toBeFocused();
    await links.last().focus();
    await page.keyboard.press('Tab');
    await expect(folder.locator('[col-id="size"]')).toBeFocused();
});

test('follows positive tabindex values within a branch before links in DOM order', async ({ page }) => {
    const folder = row(page, 'copy');
    const cell = folder.locator('[col-id="name"]');
    const links = cell.getByRole('link');
    await links.evaluate((link) => {
        for (const [label, tabIndex] of [
            ['Details', 2],
            ['Open', 1],
            ['Edit', 1]
        ] as const) {
            const action = document.createElement('a');
            action.href = '#';
            action.textContent = label;
            action.tabIndex = tabIndex;
            link.parentElement!.append(action);
        }
    });
    await cell.focus();
    for (const index of [2, 3, 1, 0]) {
        await page.keyboard.press('Tab');
        await expect(links.nth(index)).toBeFocused();
    }
    for (const index of [1, 3, 2]) {
        await page.keyboard.press('Shift+Tab');
        await expect(links.nth(index)).toBeFocused();
    }
    await page.keyboard.press('Shift+Tab');
    await expect(cell).toBeFocused();
    await links.first().focus();
    await page.keyboard.press('Tab');
    await expect(folder.locator('[col-id="size"]')).toBeFocused();
});

test('skips disabled fieldset controls but keeps the first legend in the tab order', async ({ page }) => {
    const folder = row(page, 'copy');
    const link = folder.getByRole('link');
    await link.evaluate((element) => {
        const fieldset = document.createElement('fieldset');
        fieldset.disabled = true;
        const legend = document.createElement('legend');
        legend.append(document.createElement('input'));
        fieldset.append(legend, document.createElement('input'));
        element.after(fieldset);
    });
    await link.focus();
    await page.keyboard.press('Tab');
    await expect(folder.locator('legend input')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(folder.locator('[col-id="size"]')).toBeFocused();
});

test('tabs from the clicked tree toggle to the branch link', async ({ page }) => {
    const button = toggle(page, 'copy');
    await button.click();
    await expect(button).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(row(page, 'copy').getByRole('link')).toBeFocused();
});

test('keeps caret movement and Enter inside branch label controls', async ({ page }) => {
    const cell = row(page, 'copy').locator('[col-id="name"]');
    await cell.getByRole('link').evaluate((link) => {
        const input = document.createElement('input');
        input.value = 'Draft';
        link.replaceWith(input);
    });
    const input = cell.getByRole('textbox');
    await cell.focus();
    await page.keyboard.press('Tab');
    await expect(input).toBeFocused();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await expect(input).toHaveJSProperty('selectionStart', 1);
    await page.keyboard.press('Enter');
    await expect(input).toBeFocused();
    await expect(toggle(page, 'copy')).toHaveAttribute('aria-expanded', 'false');
});

test('handles arrow keys immediately after a pointer click on a tree toggle', async ({ page }) => {
    await toggle(page, 'copy').click();
    await expect(row(page, 'draft')).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(row(page, 'draft')).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(row(page, 'draft')).toBeVisible();
    await expect(page.locator('.ag-row-selected')).toHaveCount(0);
});

test('selects a row by checkbox and ignores plain cell clicks', async ({ page }) => {
    const file = row(page, 'proposal');
    await file.locator('[col-id="name"]').click();
    await expect(file.getByRole('checkbox')).not.toBeChecked();
    await file.getByRole('checkbox').click();
    await row(page, 'timeline').locator('[col-id="size"]').click();
    await expect(file.getByRole('checkbox')).toBeChecked();
    await expect(row(page, 'timeline').getByRole('checkbox')).not.toBeChecked();
});

test('keeps selection independent of the parent and preserves it when hidden', async ({ page }) => {
    await toggle(page, 'copy').click();
    await expect(page.locator('.ag-row-selected')).toHaveCount(0);
    await row(page, 'draft').getByRole('checkbox').click();
    await toggle(page, 'documents').click();
    await expect(row(page, 'draft')).toHaveCount(0);
    await toggle(page, 'documents').click();
    await expect(row(page, 'draft').getByRole('checkbox')).toBeChecked();
    await expect(row(page, 'copy').getByRole('checkbox')).not.toBeChecked();
    await expect(row(page, 'documents').getByRole('checkbox')).not.toBeChecked();
});

test('keeps both tree actions in view when the grid shrinks to its root rows', async ({ page }) => {
    await menuAction(page, 'Expand all');
    await menuAction(page, 'Collapse all');
    await expect(page.locator('.ag-row[row-index]')).toHaveCount(3);
    await page.locator('.kbq-settings-menu-trigger').click();
    const expand = page.getByRole('menuitem', { name: 'Expand all' });
    const collapse = page.getByRole('menuitem', { name: 'Collapse all' });
    await expect(expand).toBeInViewport({ ratio: 1 });
    await expect(collapse).toBeInViewport({ ratio: 1 });
    await expect(expand.locator('.kbq-chevrons-up-down_16')).toBeVisible();
    await expect(collapse.locator('.kbq-chevrons-down-up_16')).toBeVisible();
    await expand.click();
    await expect(page.locator('.ag-row[row-index]')).toHaveCount(9);
});

test('keeps the menu inside a short viewport and scrolls to the focused tree action', async ({ page }) => {
    await menuAction(page, 'Collapse all');
    await page.locator('.kbq-settings-menu-trigger').click();
    await page.setViewportSize({ width: 1200, height: 200 });
    await expect(page.locator('.kbq-settings-menu-panel')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('ArrowUp');
    const collapse = page.getByRole('menuitem', { name: 'Collapse all' });
    await expect(collapse).toBeFocused();
    await expect(collapse).toBeInViewport({ ratio: 1 });
});

test('collapses and expands all levels from table settings and sorts siblings by size', async ({ page }) => {
    await menuAction(page, 'Collapse all');
    await expect(page.locator('.ag-row[row-index]')).toHaveCount(3);
    await toggle(page, 'documents').click();
    await expect(toggle(page, 'work')).toHaveAttribute('aria-expanded', 'false');
    await menuAction(page, 'Expand all');
    await expect(page.locator('.ag-row[row-index]')).toHaveCount(9);
    await page.getByRole('columnheader', { name: 'Size' }).click();
    await expect
        .poll(async () =>
            page
                .locator('.ag-center-cols-container .ag-row')
                .evaluateAll((rows) => rows.map((item) => item.getAttribute('row-id')))
        )
        .toEqual(['project', 'proposal', 'timeline', 'desktop', 'notes', 'documents', 'work', 'copy', 'draft']);
});

test('tree data in light theme', async ({ page }) => {
    await row(page, 'copy').getByRole('checkbox').click();
    await page.mouse.move(0, 0);
    await expect(page.getByTestId('e2eScreenshotTarget')).toHaveScreenshot('tree-data-light.png');
});

test('tree data in dark theme', async ({ page }) => {
    await enableDarkTheme(page);
    await row(page, 'copy').getByRole('checkbox').click();
    await page.mouse.move(0, 0);
    await expect(page.getByTestId('e2eScreenshotTarget')).toHaveScreenshot('tree-data-dark.png');
});

const shiftClick = async (page: Page, id: string): Promise<void> =>
    row(page, id)
        .getByRole('checkbox')
        .click({ modifiers: ['Shift'] });

const shiftSpace = async (page: Page, id: string): Promise<void> => {
    await row(page, id).locator('[col-id="name"]').focus();
    await page.keyboard.press('Shift+Space');
};

const clickCheckbox = async (page: Page, id: string): Promise<void> => row(page, id).getByRole('checkbox').click();

const selection = async (page: Page): Promise<(string | undefined)[]> => {
    const api = await getAgGridApi(page);
    return api.evaluate((grid) =>
        grid
            .getSelectedNodes()
            .map((node) => node.id)
            .sort((a, b) => String(a).localeCompare(String(b), 'en-US'))
    );
};

test('keeps selected descendants after Select All and collapsing the original Shift anchor', async ({ page }) => {
    await clickCheckbox(page, 'timeline');
    await page.locator('.ag-header-select-all').getByRole('checkbox').click();
    await expect.poll(async () => (await selection(page)).length).toBe(9);
    await toggle(page, 'project').click();
    await shiftSpace(page, 'documents');
    await expect
        .poll(async () => selection(page))
        .toEqual(expect.arrayContaining(['proposal', 'timeline', 'documents']));
});

test('preserves the hidden end of a range when extending a visible origin', async ({ page }) => {
    await clickCheckbox(page, 'project');
    await shiftClick(page, 'timeline');
    await expect.poll(async () => selection(page)).toEqual(['project', 'proposal', 'timeline']);
    await toggle(page, 'project').click();
    await shiftClick(page, 'documents');
    await expect.poll(async () => selection(page)).toEqual(['documents', 'project', 'proposal', 'timeline']);
});

test('shrinks the visible part of a range when the end is collapsed', async ({ page }) => {
    await clickCheckbox(page, 'desktop');
    await shiftClick(page, 'copy');
    await toggle(page, 'documents').click();
    await shiftSpace(page, 'project');
    await expect.poll(async () => selection(page)).toEqual(['copy', 'desktop', 'project', 'work']);
});

test('keeps hidden rows when shrinking a range with both endpoints visible', async ({ page }) => {
    await clickCheckbox(page, 'copy');
    await shiftClick(page, 'project');
    await toggle(page, 'project').click();
    await shiftSpace(page, 'documents');
    await expect.poll(async () => selection(page)).toEqual(['copy', 'documents', 'proposal', 'timeline', 'work']);
});

test('includes a newly revealed Shift target and drops visible rows past it', async ({ page }) => {
    await toggle(page, 'project').click();
    await clickCheckbox(page, 'project');
    await shiftClick(page, 'copy');
    await toggle(page, 'project').click();
    await shiftClick(page, 'timeline');
    await expect.poll(async () => selection(page)).toEqual(['project', 'proposal', 'timeline']);
});

test('keeps a hidden range origin across a batch selection through the API', async ({ page }) => {
    await clickCheckbox(page, 'timeline');
    await toggle(page, 'project').click();
    const api = await getAgGridApi(page);
    await api.evaluate((grid) =>
        grid.setNodesSelected({
            nodes: [grid.getRowNode('desktop')!, grid.getRowNode('project')!],
            newValue: true
        })
    );
    await expect(row(page, 'desktop').getByRole('checkbox')).toBeChecked();
    await shiftClick(page, 'documents');
    await expect.poll(async () => selection(page)).toEqual(['desktop', 'documents', 'project', 'timeline']);
});

for (const { name, start, extend } of [
    { name: 'a checkbox click', start: clickCheckbox, extend: shiftClick },
    { name: 'an initial Shift+click', start: shiftClick, extend: shiftClick },
    { name: 'Shift+Space on the next branch', start: clickCheckbox, extend: shiftSpace }
]) {
    test('keeps ranges within visible rows after ' + name, async ({ page }) => {
        await start(page, 'timeline');
        await toggle(page, 'project').click();
        await extend(page, 'documents');
        await expect.poll(async () => selection(page)).toEqual(['documents', 'timeline']);
        await shiftClick(page, 'copy');
        await expect.poll(async () => selection(page)).toEqual(['copy', 'documents', 'timeline', 'work']);
    });
}

test('exposes escaped ids and unnamed parents after a partial redraw', async ({ page }) => {
    const api = await getAgGridApi(page);
    await api.evaluate((grid) => {
        grid.updateGridOptions({
            columnDefs: [{ field: 'name', type: 'kbqTreeData', valueFormatter: (): string => ' ' }],
            rowData: [
                { id: 'R&D', name: '' },
                { id: 'child', name: 'Report', parentId: 'R&D' }
            ]
        });
    });
    const parent = page.locator('.ag-center-cols-container .ag-row[row-index="0"]');
    await expect(parent).toHaveAttribute('aria-level', '1');
    await expect(parent.getByRole('button')).toHaveAccessibleName('R&D');
    await parent.getByRole('button').click();
    await expect(row(page, 'child')).toHaveAttribute('aria-level', '2');
    await api.evaluate((grid) => grid.redrawRows({ rowNodes: [grid.getRowNode('R&D')!] }));
    await expect(parent).toHaveAttribute('aria-level', '1');
    await expect(parent).toHaveAttribute('aria-expanded', 'true');
});

test('keeps deep toggles and text inside a narrow column', async ({ page }) => {
    const api = await getAgGridApi(page);
    await api.evaluate((grid) => {
        grid.updateGridOptions({
            columnDefs: [{ field: 'name', colId: 'narrow', type: 'kbqTreeData', width: 100, maxWidth: 100 }],
            rowData: Array.from({ length: 14 }, (_, index) => ({
                id: String(index),
                parentId: index ? String(index - 1) : undefined,
                name: 'Folder ' + String(index)
            }))
        });
    });
    await menuAction(page, 'Expand all');
    await expect(row(page, '12').locator('[col-id="narrow"]')).toHaveCSS('width', '100px');
    await expect(toggle(page, '12')).toBeInViewport({ ratio: 1 });
    expect(
        await row(page, '12')
            .getByRole('link')
            .evaluate((label) => label.clientWidth)
    ).toBeGreaterThanOrEqual(20);
    expect(
        await row(page, '13')
            .locator('.kbq-ag-grid-tree-value')
            .evaluate((label) => label.clientWidth)
    ).toBeGreaterThan(0);
    await toggle(page, '12').click();
    await expect(row(page, '13')).toHaveCount(0);
});
