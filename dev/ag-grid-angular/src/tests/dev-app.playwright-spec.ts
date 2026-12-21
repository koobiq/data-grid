import { expect, test } from '@playwright/test';
import type { GridApi } from 'ag-grid-community';
import type { DevRowData } from '../row-data';
import { getAgGridApi } from './utils/api';
import { waitForRows } from './utils/helpers';

test.describe('Dev app', () => {
    // A third-party request holds up the load event every navigation waits for, and its answer can change the page.
    // Covers `index.html` and the app shell shared by every e2e page, not what the dev component of each route loads.
    test('loads nothing from outside the dev server on an e2e page', async ({ page, baseURL }) => {
        const { origin } = new URL(baseURL!);
        const external: string[] = [];

        page.on('request', (request) => {
            const url = new URL(request.url());

            if (url.protocol.startsWith('http') && url.origin !== origin) external.push(url.href);
        });

        await page.goto('/e2e/theme');
        await waitForRows(page);

        expect(external).toEqual([]);
    });
});

test.describe('Overview dates', () => {
    test.use({ timezoneId: 'Europe/Moscow', permissions: ['clipboard-read', 'clipboard-write'] });

    test('edits and copies calendar dates while preserving the incident ID', async ({ page }) => {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await page.getByText('Options', { exact: true }).click();
        await page.getByLabel('Editable Cell', { exact: true }).check();
        await page.getByTestId('e2eCopyFormatSelect').selectOption('json');
        await page.getByText('Options', { exact: true }).click();

        const row = page.locator('.ag-center-cols-container .ag-row[row-index="0"]');
        await expect(row).toBeVisible();
        const rowId = await row.getAttribute('row-id');
        const incidentNumber = await row.locator('[col-id="incidentNumber"]').innerText();
        expect(incidentNumber).toMatch(/^INC-\d{8}-\d{4}$/);
        const api = await getAgGridApi(page);

        for (const field of ['detectedOn', 'reviewBy'] as const) {
            await api.evaluate((grid, col) => grid.ensureColumnVisible(col), field);
            const cell = row.locator(`[col-id="${field}"]`);
            await cell.dblclick();
            const editor = cell.locator('input[type="date"]');
            await editor.fill('2026-12-01');
            await editor.press('Enter');
            expect(
                await api.evaluate(
                    (grid: GridApi<DevRowData>, key: 'reviewBy' | 'detectedOn') =>
                        grid.getDisplayedRowAtIndex(0)?.data?.[key],
                    field
                )
            ).toBe('2026-12-01');
            await cell.dblclick();
            await expect(editor).toHaveValue('2026-12-01');
            await editor.press('Escape');
        }

        await api.evaluate((grid) => grid.ensureColumnVisible('incidentNumber'));
        const idCell = row.locator('[col-id="incidentNumber"]');
        await idCell.dblclick();
        await expect(idCell).toHaveText(incidentNumber);
        await expect(row).toHaveAttribute('row-id', rowId!);
        await expect(idCell.locator('input')).toHaveCount(0);

        await api.evaluate((grid) => {
            grid.deselectAll();
            grid.getDisplayedRowAtIndex(0)?.setSelected(true);
        });
        await idCell.click();
        await page.keyboard.press('ControlOrMeta+c');
        const clipboard = async (): Promise<string> => page.evaluate(async () => navigator.clipboard.readText());
        await expect.poll(clipboard).toContain('"detectedOn": "2026-12-01"');
        await expect.poll(clipboard).toContain('"reviewBy": "2026-12-01"');
    });
});

test('overview assigns an operator and returns the incident to the unassigned queue', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByText('Options', { exact: true }).click();
    await page.getByLabel('Editable Cell', { exact: true }).check();
    await page.getByText('Options', { exact: true }).click();

    const row = page.locator('.ag-center-cols-container .ag-row[row-index="0"]');
    const operator = row.locator('[col-id="operator"]');
    await expect(operator).toHaveText('Unassigned');
    const rowId = await row.getAttribute('row-id');
    const api = await getAgGridApi(page);

    for (const name of ['Anna Petrova', 'Unassigned']) {
        await operator.dblclick();
        await operator.locator('.ag-picker-field-wrapper').click();
        await page.getByRole('option', { name, exact: true }).click();
        await expect(operator).toHaveText(name);
    }

    expect(
        await api.evaluate((grid: GridApi<DevRowData>, id) => grid.getRowNode(id!)?.data?.operator, rowId)
    ).toBeNull();
    await api.evaluate((grid) =>
        grid.setFilterModel({ operator: { filterType: 'text', type: 'equals', filter: 'Unassigned' } })
    );
    await expect(operator).toHaveText('Unassigned');
    await expect(page.locator('.ag-row [col-id="operator"]').filter({ hasText: 'Anna Petrova' })).toHaveCount(0);
});

test('overview shows the incident register through the detection date on its first screen', async ({ page }) => {
    await page.route('https://img.shields.io/**', async (route) => route.abort());
    await page.setViewportSize({ width: 1200, height: 500 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const grid = page.getByTestId('e2eScreenshotTarget');
    const row = grid.locator('.ag-center-cols-container .ag-row[row-index="0"]');
    await expect(row.locator('[col-id="title"]')).toHaveText('Phishing link in email');
    await expect(row.locator('[col-id="detectedOn"]')).toBeInViewport({ ratio: 1 });
    await expect(grid).toHaveScreenshot('overview-incidents-light.png');
});

test('overview preserves a resized column when tooltips are toggled', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const api = await getAgGridApi(page);
    await api.evaluate((grid) => grid.setColumnWidths([{ key: 'title', newWidth: 320 }]));
    await page.getByText('Options', { exact: true }).click();
    await page.getByTestId('e2eTooltipToggle').getByRole('checkbox').check();
    await expect.poll(async () => api.evaluate((grid) => grid.getColumnDef('title')?.headerTooltip)).toBe('Title');
    expect(await api.evaluate((grid) => grid.getColumn('title')?.getActualWidth())).toBe(320);
});

test('the gray trash button removes the hovered incident', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const row = page.locator('.ag-center-cols-container .ag-row[row-index="0"]');
    await row.hover();
    const id = await row.getAttribute('row-id');
    const remove = page.getByRole('button', { name: 'Delete row' });
    await remove.hover();
    await expect(remove.locator('.kbq-trash_16')).toBeVisible();
    await expect(remove).toHaveCSS(
        'color',
        await remove.evaluate((button) => {
            const probe = document.createElement('span');
            probe.style.color = 'var(--kbq-foreground-contrast-secondary)';
            button.append(probe);
            const { color } = getComputedStyle(probe);
            probe.remove();
            return color;
        })
    );
    await remove.click();
    await expect(row).not.toHaveAttribute('row-id', id!);
    expect(await (await getAgGridApi(page)).evaluate((grid, key) => grid.getRowNode(key!)?.id, id)).toBeUndefined();
});

test('E2E routes filter by path and open the selected grid', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const trigger = page.getByRole('button', { name: 'E2E routes' });
    const panel = page.getByRole('dialog', { name: 'E2E routes' });
    const search = panel.getByRole('searchbox');
    await trigger.press('Enter');
    await expect(search).toBeFocused();
    await search.fill('no such route');
    await expect(panel.getByRole('status')).toHaveText('No matching routes');
    await search.fill('Column State');
    await expect(panel.getByRole('link')).toHaveText(['/e2e/column-state', '/e2e/column-state-query-params']);
    await search.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/e2e/column-state');
    await expect(page.locator('.ag-row[row-index]').first()).toBeVisible();
    await expect(trigger).toHaveCount(0);
});

test('E2E routes share the header with Options and restore focus on Escape', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 500 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const options = page.getByRole('button', { name: 'Options', exact: true });
    const trigger = page.getByRole('button', { name: 'E2E routes', exact: true });
    const panel = page.getByRole('dialog', { name: 'E2E routes' });
    const search = panel.getByRole('searchbox');
    const lightTheme = page.getByRole('checkbox', { name: 'Light Theme' });
    await options.click();
    await lightTheme.uncheck();
    await trigger.click();
    await expect(options).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toBeInViewport({ ratio: 1 });
    await expect(panel).toHaveCSS('color-scheme', 'dark');
    await search.fill('theme');
    await expect(panel.getByRole('link')).toHaveText([
        '/e2e/theme',
        '/e2e/theme-narrow-columns',
        '/e2e/theme-pinned-columns'
    ]);
    await search.press('Escape');
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(search).toHaveValue('');
    await expect(panel.getByRole('link', { name: '/e2e/column-state', exact: true })).toBeVisible();
    await options.click();
    await expect(panel).toBeHidden();
    await expect(page.getByRole('button', { name: 'Close options' })).toBeFocused();
    await expect(lightTheme).not.toBeChecked();
});

test('E2E routes keep focus inside the panel when rows arrive after a heading click', async ({ page }) => {
    const trigger = page.getByRole('button', { name: 'E2E routes' });
    const panel = page.getByRole('dialog', { name: 'E2E routes' });
    await page.route('**/security-incidents.json', async (route) => {
        await panel.getByRole('heading').click();
        await route.continue();
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await trigger.click();
    await expect(page.getByText('Selected: 2', { exact: true })).toBeVisible();
    await expect(panel).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
});

test('a blurred search keeps the grid from taking focus and Escape returns to the trigger', async ({ page }) => {
    await page.route('**/security-incidents.json', async (route) => {
        await page.getByRole('searchbox').blur();
        await route.continue();
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const trigger = page.getByRole('button', { name: 'E2E routes' });
    await trigger.click();
    await expect(page.getByText('Selected: 2', { exact: true })).toBeVisible();
    await expect(page.locator('.ag-cell-focus')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(trigger).toBeFocused();
});

test('the E2E close button highlights on hover and restores focus', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const trigger = page.getByRole('button', { name: 'E2E routes', exact: true });
    await trigger.click();
    const close = page.getByRole('button', { name: 'Close E2E routes' });
    const background = await close.evaluate((button) => getComputedStyle(button).backgroundColor);
    await close.hover();
    await expect(close).not.toHaveCSS('background-color', background);
    await close.click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(trigger).toBeFocused();
});

test('demo options retain focus when the first rows arrive', async ({ page }) => {
    const close = page.getByRole('button', { name: 'Close options' });
    await page.route('**/security-incidents.json', async (route) => {
        await close.waitFor();
        await route.continue();
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await expect(page.getByText('Selected: 2', { exact: true })).toBeVisible();
    await expect(close).toBeFocused();
});

test('demo options wrap focus through the last collapsed group', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForRows(page);
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'Demo options' });
    const first = panel.getByRole('button', { name: 'Reset all' });
    const last = panel.getByText('Saved state', { exact: true });
    await last.click();
    await first.press('Shift+Tab');
    await expect(last).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
});

test('demo options keep the grid in place and return focus on Escape', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForRows(page);
    const grid = page.getByTestId('e2eScreenshotTarget');
    const before = await grid.boundingBox();
    const trigger = page.getByRole('button', { name: 'Options', exact: true });
    const panel = page.getByRole('dialog', { name: 'Demo options' });

    await trigger.press('Enter');
    await expect(panel.getByRole('button', { name: 'Close options' })).toBeFocused();
    expect((await trigger.boundingBox())?.x).toBe(before?.x);
    expect((await panel.boundingBox())?.x).toBe(before?.x);
    const filters = panel.getByText('Filtering, sorting and pagination');
    await expect(filters).toBeInViewport();
    expect((await filters.boundingBox())?.y).toBe((await panel.getByText('Appearance').boundingBox())?.y);
    expect(await grid.boundingBox()).toEqual(before);
    await panel.getByText('Appearance', { exact: true }).click();
    await expect(panel.getByRole('checkbox', { name: 'Light Theme' })).toBeHidden();
    expect(await grid.boundingBox()).toEqual(before);

    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.click();
    const cell = page.locator('.ag-center-cols-container .ag-row[row-index="0"] [col-id="detectedOn"]');
    await cell.click();
    await expect(panel).toBeHidden();
    await expect(cell).toBeFocused();
});

test('demo options explain and preserve dependent controls on a narrow screen', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 500 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const trigger = page.getByRole('button', { name: 'Options', exact: true });
    await trigger.click();
    const panel = page.getByRole('dialog', { name: 'Demo options' });
    await expect(panel).toBeInViewport({ ratio: 1 });
    const filters = panel.getByText('Filtering, sorting and pagination');
    expect((await filters.boundingBox())?.x).toBe((await panel.getByText('Appearance').boundingBox())?.x);
    const body = panel.locator('.dev-options-body');
    expect(await body.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);

    const filter = panel.getByRole('checkbox', { name: 'Filter', exact: true });
    const floating = panel.getByRole('checkbox', { name: 'Floating Filter' });
    await expect(floating).toHaveAccessibleDescription(/clears active filters/);
    await expect(panel.getByText('defaultColDef.floatingFilter')).toBeVisible();
    await filter.uncheck();
    await floating.check();
    await expect(filter).toBeChecked();
    await expect(filter).toBeDisabled();
    await floating.uncheck();
    await expect(filter).toBeEnabled();

    const copy = panel.getByRole('checkbox', { name: 'Copy by Ctrl+C' });
    const format = panel.getByRole('combobox', { name: 'Copy Format' });
    await format.selectOption('json');
    await copy.uncheck();
    await expect(format).toBeDisabled();
    await copy.check();
    await expect(format).toBeEnabled();
    await expect(format).toHaveValue('json');
    await panel.getByRole('button', { name: 'Close options' }).click();
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
});

test('Reset all restores the page size when pagination is enabled again', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForRows(page);
    const trigger = page.getByRole('button', { name: 'Options', exact: true });
    const panel = page.getByRole('dialog', { name: 'Demo options' });
    const pagination = panel.getByRole('checkbox', { name: 'Pagination', exact: true });
    const size = page.locator('.ag-paging-page-size .ag-picker-field-wrapper');

    await trigger.click();
    await panel.getByRole('checkbox', { name: 'Row Drag', exact: true }).uncheck();
    await pagination.check();
    await trigger.click();
    await expect(size).toHaveText('100');

    for (const value of ['20', '50']) {
        await size.click();
        await page.getByRole('option', { name: value, exact: true }).click();
        await expect(size).toHaveText(value);
        await trigger.click();
        await panel.getByRole('button', { name: 'Reset all' }).click();
        await expect(pagination).not.toBeChecked();
        await panel.getByRole('checkbox', { name: 'Row Drag', exact: true }).uncheck();
        await pagination.check();
        await trigger.click();
        await expect(size).toHaveText('100');
    }
});

test('Reset all restores the demo controls and clears both saved states without reloading', async ({ page }) => {
    const columns = [
        { colId: 'title', width: 320, sort: 'desc' },
        { colId: 'status', hide: true },
        { colId: 'source', pinned: 'left' },
        { colId: 'alerts', width: 415 }
    ];
    const filters = { title: { filterType: 'text', type: 'contains', filter: 'Phishing' } };
    const params = new URLSearchParams({
        keep: 'yes',
        'dev-ag-grid-column-state': JSON.stringify(columns),
        'dev-ag-grid-filter-state': JSON.stringify(filters)
    });

    await page.goto('/?keep=yes', { waitUntil: 'domcontentloaded' });
    await waitForRows(page);
    const defaults = await (await getAgGridApi(page)).evaluate((grid) => grid.getColumnState());

    await page.goto(`/?${params.toString()}`, { waitUntil: 'domcontentloaded' });
    const api = await getAgGridApi(page);
    await expect.poll(async () => api.evaluate((grid) => grid.getColumn('title')?.getActualWidth())).toBe(320);
    await expect.poll(async () => api.evaluate((grid) => grid.getFilterModel())).toEqual(filters);

    await page.getByRole('button', { name: 'Options', exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'Demo options' });
    const format = panel.getByRole('combobox', { name: 'Copy Format' });
    const theme = panel.getByRole('checkbox', { name: 'Light Theme' });
    const checkboxes = panel.getByRole('checkbox', { name: 'Checkboxes', exact: true });
    const editable = panel.getByRole('checkbox', { name: 'Editable Cell' });
    const multiple = panel.getByRole('checkbox', { name: 'Multiple Row Selection' });
    await theme.uncheck();
    await multiple.uncheck();
    await checkboxes.uncheck();
    await editable.check();
    await format.selectOption('custom');
    const incident = await api.evaluate((grid: GridApi<DevRowData>) => {
        const row = grid.getDisplayedRowAtIndex(0)!;
        row.setSelected(true);
        row.setDataValue('title', 'Phishing incident under review');
        return row.id!;
    });
    expect(await api.evaluate((grid) => grid.getSelectedNodes().map((node) => node.id))).toEqual([incident]);
    await panel.getByRole('button', { name: 'Reset all' }).click();

    await expect(theme).toBeChecked();
    await expect(multiple).toBeChecked();
    await expect(checkboxes).toBeChecked();
    await expect(editable).not.toBeChecked();
    await expect(format).toHaveValue('tsv');
    await expect.poll(async () => api.evaluate((grid) => grid.getColumnState())).toEqual(defaults);
    expect(await api.evaluate((grid) => grid.getFilterModel())).toEqual({});
    expect(await api.evaluate((grid) => grid.getSelectedNodes().map((node) => node.rowIndex))).toEqual([4, 5]);
    expect(await api.evaluate((grid: GridApi<DevRowData>, id) => grid.getRowNode(id)?.data?.title, incident)).toBe(
        'Phishing incident under review'
    );
    await expect(page).toHaveURL('/?keep=yes');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForRows(page);
    await expect(page).toHaveURL('/?keep=yes');
    expect(await (await getAgGridApi(page)).evaluate((grid) => grid.getColumnState())).toEqual(defaults);
});

test('the demo saves new column widths after Reset all', async ({ page }) => {
    await page.goto('/?keep=yes', { waitUntil: 'domcontentloaded' });
    await waitForRows(page);
    const api = await getAgGridApi(page);
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await page.getByRole('button', { name: 'Reset all' }).click();
    await page.keyboard.press('Escape');
    const resizer = page.locator('.ag-header-cell[col-id="title"] .ag-header-cell-resize');
    const bounds = (await resizer.boundingBox())!;
    await resizer.hover();
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width / 2 + 60, bounds.y);
    await page.mouse.up();
    const width = await api.evaluate((grid) => grid.getColumn('title')?.getActualWidth());
    expect(width).toBeGreaterThan(250);
    await expect(page).toHaveURL(
        ({ searchParams }) =>
            searchParams.get('keep') === 'yes' &&
            !!searchParams.get('dev-ag-grid-column-state')?.includes(`"width":${width}`)
    );
    await page.reload({ waitUntil: 'domcontentloaded' });
    const restored = await getAgGridApi(page);
    await expect.poll(async () => restored.evaluate((grid) => grid.getColumn('title')?.getActualWidth())).toBe(width);
});

for (const target of ['columns', 'filters']) {
    test(`Reset ${target} clears only its own saved state`, async ({ page }) => {
        const params = new URLSearchParams({
            'dev-ag-grid-column-state': JSON.stringify([{ colId: 'title', width: 320 }]),
            'dev-ag-grid-filter-state': JSON.stringify({
                title: { filterType: 'text', type: 'contains', filter: 'Phishing' }
            })
        });
        await page.goto(`/?${params.toString()}`, { waitUntil: 'domcontentloaded' });
        await waitForRows(page);
        await page.getByRole('button', { name: 'Options', exact: true }).click();
        await page.getByRole('button', { name: `Reset ${target}` }).click();
        params.delete(target === 'columns' ? 'dev-ag-grid-column-state' : 'dev-ag-grid-filter-state');
        await expect(page).toHaveURL(({ searchParams }) => searchParams.toString() === params.toString());
    });
}
