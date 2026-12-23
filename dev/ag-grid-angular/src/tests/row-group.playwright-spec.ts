import { expect, Locator, Page, test } from '@playwright/test';
import { getAgGridApi } from './utils/api';
import { isRowSelected, storedJsonReader, waitForRowSelected } from './utils/helpers';
import { enableDarkTheme } from './utils/theme';

const getScreenshotTarget = (page: Page): Locator => page.getByTestId('e2eScreenshotTarget');

const getGroupCheckbox = (page: Page, headerName: string): Locator =>
    page.locator('label').filter({ hasText: headerName }).locator('input[type="checkbox"]');

const getGroupCellInner = (page: Page, rowIndex: number): Locator =>
    page.locator(`.ag-row[row-index="${rowIndex}"] .kbq-ag-grid-group-cell-renderer__inner`);

const getRowCheckbox = (page: Page, rowIndex: number): Locator =>
    page.locator(`.ag-row[row-index="${rowIndex}"] input[type="checkbox"]:visible`);

const waitForDataLoaded = async (page: Page): Promise<void> => {
    await expect(page.locator('.ag-row[row-index="0"]')).toBeVisible({ timeout: 10_000 });
};

const waitForGroupsVisible = async (page: Page): Promise<void> => {
    await expect(getGroupCellInner(page, 0)).toBeVisible({ timeout: 5_000 });
};

const getGroupRowByKey = (page: Page, key: string): Locator =>
    page.locator('.ag-row').filter({ has: page.locator('.kbq-ag-grid-group-cell-renderer__key', { hasText: key }) });

const getDataRowByText = (page: Page, text: string): Locator =>
    page
        .locator('.ag-row')
        .filter({ hasText: text })
        .filter({ hasNot: page.locator('.kbq-ag-grid-group-cell-renderer__inner') });

const getGroupHeaderCell = (page: Page): Locator => page.locator('.ag-header-cell[col-id="KbqAgGridRowGroup"]');

const getDataHeaderCell = (page: Page, colId: string): Locator => page.locator(`.ag-header-cell[col-id="${colId}"]`);

const getLeafAlertsValues = async (page: Page): Promise<number[]> => {
    const cells = await page.locator('.ag-row [col-id="alerts"]').allTextContents();
    return cells.filter((text) => text !== '').map(Number);
};

const naturalCompare = (a: string, b: string): number => a.localeCompare(b, undefined, { numeric: true });

const getUseCustomCellContentCheckbox = (page: Page): Locator => page.getByTestId('useCustomCellContentCheckbox');

const rowGroupCollapsedStateStorageKey = 'dev-ag-grid-row-group-collapsed-state';
const rowGroupSelectionStateStorageKey = 'dev-ag-grid-row-group-selection-state';

const clearRowGroupPersistedState = async (page: Page): Promise<void> => {
    await page.evaluate(
        ({ collapseKey, selectionKey }) => {
            localStorage.removeItem(collapseKey);
            localStorage.removeItem(selectionKey);
        },
        { collapseKey: rowGroupCollapsedStateStorageKey, selectionKey: rowGroupSelectionStateStorageKey }
    );
};

const getStoredCollapsedPaths = storedJsonReader<string[]>(rowGroupCollapsedStateStorageKey);

const getStoredSelectedIds = storedJsonReader<string[]>(rowGroupSelectionStateStorageKey);

const getCustomCellContentCount = (page: Page, rowIndex: number): Locator =>
    page.locator(`.ag-row[row-index="${rowIndex}"] .dev-row-group-custom-cell-content__count`);

test.describe('KbqAgGridRowGroup', () => {
    test('screenshot — grouped, expanded, and with selection', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await getGroupRowByKey(page, 'High').locator('.kbq-ag-grid-group-cell-renderer__inner').click();
        const malwareGroup = getGroupRowByKey(page, 'Malware');
        await expect(malwareGroup).toBeVisible();
        await malwareGroup.locator('.kbq-ag-grid-group-cell-renderer__inner').click();

        const titleRow = getDataRowByText(page, 'INC-20261116-0013');
        await expect(titleRow).toBeVisible();
        await titleRow.locator('input[type="checkbox"]:visible').click();
        await expect(titleRow).toHaveClass(/ag-row-selected/);

        await expect(getScreenshotTarget(page)).toHaveScreenshot('row-group-light.png');
        await enableDarkTheme(page);
        await expect(getScreenshotTarget(page)).toHaveScreenshot('row-group-dark.png');
    });

    test('initial state shows grouped and collapsed rows from kbqAgGridRowGroupCols', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        const totalRows = await page.locator('.ag-row').count();
        const groupRows = page.locator('.kbq-ag-grid-group-cell-renderer__inner');
        await expect(groupRows).toHaveCount(totalRows);
    });

    test('checking a column checkbox groups rows by that column', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForDataLoaded(page);

        await getGroupCheckbox(page, 'Severity').click();
        await getGroupCheckbox(page, 'Attack type').click();
        await expect(page.locator('.kbq-ag-grid-group-cell-renderer__inner')).toHaveCount(0, { timeout: 5_000 });

        await getGroupCheckbox(page, 'Severity').click();
        await waitForGroupsVisible(page);

        await expect(getGroupCellInner(page, 0)).toBeVisible();
    });

    test('clicking a group header expands it to show child rows', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForDataLoaded(page);

        await getGroupCheckbox(page, 'Severity').click();
        await expect(getGroupRowByKey(page, 'Phishing')).toBeVisible();

        await expect(
            page.locator('.ag-row').filter({ hasNot: page.locator('.kbq-ag-grid-group-cell-renderer__inner') })
        ).toHaveCount(0);

        await getGroupCellInner(page, 0).click();

        await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();
        await expect(getGroupCellInner(page, 1)).toHaveCount(0);
    });

    test('clicking an expanded group header collapses it', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForDataLoaded(page);

        await getGroupCheckbox(page, 'Severity').click();
        await expect(getGroupRowByKey(page, 'Phishing')).toBeVisible();

        await getGroupCellInner(page, 0).click();
        await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();
        await expect(getGroupCellInner(page, 1)).toHaveCount(0);

        await getGroupCellInner(page, 0).click();

        await expect(getGroupCellInner(page, 1)).toBeVisible();
    });

    test('group header toggle is keyboard-operable via Enter and Space', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        const firstGroup = getGroupCellInner(page, 0);
        await expect(firstGroup).toHaveAttribute('aria-expanded', 'false');

        await firstGroup.focus();
        await firstGroup.press('Enter');
        await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();
        await expect(firstGroup).toHaveAttribute('aria-expanded', 'true');

        await firstGroup.press(' ');
        await expect(firstGroup).toHaveAttribute('aria-expanded', 'false');
        await expect(getGroupCellInner(page, 1)).toBeVisible();
    });

    test('two group columns produce a nested group structure', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await getGroupCellInner(page, 0).click();

        await expect(getGroupCellInner(page, 1)).toBeVisible();

        await getGroupCellInner(page, 1).click();

        await expect(page.locator('.ag-row[row-index="2"]')).toBeVisible();
        await expect(getGroupCellInner(page, 2)).toHaveCount(0);
    });

    test('selecting a group row selects all its expanded children', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForDataLoaded(page);

        await getGroupCheckbox(page, 'Severity').click();
        await expect(getGroupRowByKey(page, 'Phishing')).toBeVisible();

        await getGroupCellInner(page, 0).click();
        await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();

        await getRowCheckbox(page, 0).click();

        await waitForRowSelected(page, 1);
        await waitForRowSelected(page, 2);
        await expect.poll(async () => isRowSelected(page, 0)).toBe(true);
    });

    test('deselecting a group row deselects all its children', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForDataLoaded(page);

        await getGroupCheckbox(page, 'Severity').click();
        await expect(getGroupRowByKey(page, 'Phishing')).toBeVisible();

        await getGroupCellInner(page, 0).click();
        await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();

        await getRowCheckbox(page, 0).click();
        await waitForRowSelected(page, 1);

        await getRowCheckbox(page, 0).click();

        await expect(page.locator('.ag-row[row-index="0"]')).not.toHaveClass(/ag-row-selected/);
        await expect(page.locator('.ag-row[row-index="1"]')).not.toHaveClass(/ag-row-selected/);
    });

    test('selection is preserved when a collapsed group is expanded', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForDataLoaded(page);

        await getGroupCheckbox(page, 'Severity').click();
        await expect(getGroupRowByKey(page, 'Phishing')).toBeVisible();

        await getRowCheckbox(page, 0).click();
        await waitForRowSelected(page, 0);

        await getGroupCellInner(page, 0).click();
        await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();

        await waitForRowSelected(page, 0);
        await waitForRowSelected(page, 1);
    });

    test('deselecting one child unchecks the parent group but keeps all siblings selected', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForDataLoaded(page);

        await getGroupCheckbox(page, 'Severity').click();
        await expect(getGroupRowByKey(page, 'Phishing')).toBeVisible();

        await getGroupCellInner(page, 0).click();
        await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();

        await getRowCheckbox(page, 0).click();
        await waitForRowSelected(page, 1);
        await waitForRowSelected(page, 2);

        await getRowCheckbox(page, 1).click();

        await expect(page.locator('.ag-row[row-index="0"]')).not.toHaveClass(/ag-row-selected/);
        await expect(page.locator('.ag-row[row-index="1"]')).not.toHaveClass(/ag-row-selected/);

        await waitForRowSelected(page, 2);
        await waitForRowSelected(page, 3);
    });

    test('all visible children are selected after expanding a previously selected collapsed group', async ({
        page
    }) => {
        await page.goto('/e2e/row-group');
        await waitForDataLoaded(page);

        await getGroupCheckbox(page, 'Severity').click();
        await expect(getGroupRowByKey(page, 'Phishing')).toBeVisible();

        await getRowCheckbox(page, 0).click();
        await waitForRowSelected(page, 0);

        await getGroupCellInner(page, 0).click();
        await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();

        await waitForRowSelected(page, 0);
        await waitForRowSelected(page, 1);
        await waitForRowSelected(page, 2);
        await waitForRowSelected(page, 3);

        const totalRows = await page.locator('.ag-row').count();
        const selectedRows = page.locator('.ag-row-selected');
        await expect(selectedRows).toHaveCount(totalRows);
    });

    test('preserves a partial selection when the group is collapsed and re-expanded', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForDataLoaded(page);

        await getGroupCheckbox(page, 'Severity').click();
        await expect(getGroupRowByKey(page, 'Phishing')).toBeVisible();

        await getGroupCellInner(page, 0).click();
        await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();

        await getRowCheckbox(page, 1).click();
        await waitForRowSelected(page, 1);
        await expect(page.locator('.ag-row[row-index="0"]')).not.toHaveClass(/ag-row-selected/);

        await getGroupCellInner(page, 0).click();
        await expect(getGroupCellInner(page, 1)).toBeVisible();

        await getGroupCellInner(page, 0).click();
        await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();
        await waitForRowSelected(page, 1);
        await expect(page.locator('.ag-row[row-index="0"]')).not.toHaveClass(/ag-row-selected/);
    });

    test('two group levels: deselecting one sub-group unchecks parent but keeps siblings selected', async ({
        page
    }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await getGroupCellInner(page, 0).click();
        await expect(getGroupCellInner(page, 1)).toBeVisible();

        await getRowCheckbox(page, 0).click();
        await waitForRowSelected(page, 1);
        await waitForRowSelected(page, 2);

        await getRowCheckbox(page, 1).click();

        await expect(page.locator('.ag-row[row-index="0"]')).not.toHaveClass(/ag-row-selected/);
        await expect(page.locator('.ag-row[row-index="1"]')).not.toHaveClass(/ag-row-selected/);

        await waitForRowSelected(page, 2);
        await waitForRowSelected(page, 3);
    });

    test('kbqAgGridRowGroupSelectionChanged reports the full selection across collapsed groups, not just visible rows', async ({
        page
    }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await getRowCheckbox(page, 0).click();

        const selectedCount = page.getByTestId('selectedCount');
        await expect(selectedCount).not.toHaveText('0');
        const total = Number(await selectedCount.textContent());

        await getGroupCellInner(page, 0).click();
        await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();
        await getGroupCellInner(page, 1).click();
        await expect(page.locator('.ag-row[row-index="2"]')).toBeVisible();

        await getRowCheckbox(page, 2).click();

        await expect(page.getByTestId('selectedCount')).toHaveText(String(total - 1));
    });

    test('expandAll expands every group at every level', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await page.getByTestId('expandAllBtn').click();

        await expect(getGroupCellInner(page, 0)).toBeVisible();
        await expect(getGroupCellInner(page, 1)).toBeVisible();
        await expect(page.locator('.ag-row[row-index="2"]')).toBeVisible();
        await expect(getGroupCellInner(page, 2)).toHaveCount(0);
    });

    test('collapseAll collapses every group back down to the top level', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await page.getByTestId('expandAllBtn').click();
        await expect(page.locator('.ag-row[row-index="2"]')).toBeVisible();

        await page.getByTestId('collapseAllBtn').click();

        const totalRows = await page.locator('.ag-row').count();
        await expect(page.locator('.kbq-ag-grid-group-cell-renderer__inner')).toHaveCount(totalRows);
    });

    test('setExpanded(groupPath, true) auto-expands every ancestor of a nested group', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await page.getByTestId('expandHighMalwareBtn').click();

        await expect(getDataRowByText(page, 'INC-20261116-0013')).toBeVisible();

        const phishingGroup = getGroupRowByKey(page, 'Phishing');
        await expect(phishingGroup).toBeVisible();
        await expect(phishingGroup.locator('.kbq-chevron-right_16')).toBeVisible();
    });

    test('setExpanded(groupPath, false) collapses only the target group, ancestors stay expanded', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await page.getByTestId('expandHighMalwareBtn').click();
        await expect(getDataRowByText(page, 'INC-20261116-0013')).toBeVisible();

        await page.getByTestId('collapseHighMalwareBtn').click();

        await expect(getDataRowByText(page, 'INC-20261116-0013')).toHaveCount(0);
        await expect(getGroupRowByKey(page, 'Malware')).toBeVisible();
    });

    test('setRowSelected selects a row hidden inside a collapsed group, and it shows selected once expanded', async ({
        page
    }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await page.getByTestId('selectMalwareIncidentBtn').click();

        await expect(page.getByTestId('selectedCount')).toHaveText('1');

        await page.getByTestId('expandHighMalwareBtn').click();
        const titleRow = getDataRowByText(page, 'INC-20261116-0013');
        await expect(titleRow).toBeVisible();
        await expect(titleRow).toHaveClass(/ag-row-selected/);
    });

    test('setRowSelected(id, false) deselects a row', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await page.getByTestId('selectMalwareIncidentBtn').click();
        await expect(page.getByTestId('selectedCount')).toHaveText('1');

        await page.getByTestId('deselectMalwareIncidentBtn').click();
        await expect(page.getByTestId('selectedCount')).toHaveText('0');

        await page.getByTestId('expandHighMalwareBtn').click();
        const titleRow = getDataRowByText(page, 'INC-20261116-0013');
        await expect(titleRow).toBeVisible();
        await expect(titleRow).not.toHaveClass(/ag-row-selected/);
    });

    test('clicking the group column header cycles asc/desc/none, reordering top-level groups', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        const headerCell = getGroupHeaderCell(page);
        const headerLabel = headerCell.locator('.ag-header-cell-label');
        const firstGroupKey = page.locator('.kbq-ag-grid-group-cell-renderer__key').first();

        const initialFirstKey = (await firstGroupKey.textContent()) ?? '';

        await headerLabel.click();
        await expect(headerCell).toHaveAttribute('aria-sort', 'ascending');
        await expect(firstGroupKey).not.toHaveText(initialFirstKey);
        const ascFirstKey = (await firstGroupKey.textContent()) ?? '';

        await headerLabel.click();
        await expect(headerCell).toHaveAttribute('aria-sort', 'descending');
        await expect(firstGroupKey).not.toHaveText(ascFirstKey);
        const descFirstKey = (await firstGroupKey.textContent()) ?? '';
        expect(naturalCompare(ascFirstKey, descFirstKey)).toBeLessThan(0);

        await headerLabel.click();
        await expect(headerCell).toHaveAttribute('aria-sort', 'none');
        await expect(firstGroupKey).toHaveText(initialFirstKey);
    });

    test('setGroupColSort applies sort through AG Grid, keeping the header arrow in sync', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        const headerCell = getGroupHeaderCell(page);
        const firstGroupKey = page.locator('.kbq-ag-grid-group-cell-renderer__key').first();
        const initialFirstKey = (await firstGroupKey.textContent()) ?? '';

        await page.getByTestId('sortGroupColAscBtn').click();

        await expect(headerCell).toHaveAttribute('aria-sort', 'ascending');
        await expect(firstGroupKey).not.toHaveText(initialFirstKey);

        await page.getByTestId('clearGroupColSortBtn').click();

        await expect(headerCell).toHaveAttribute('aria-sort', 'none');
        await expect(firstGroupKey).toHaveText(initialFirstKey);
    });

    test('unchecking all column checkboxes removes grouping', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await getGroupCheckbox(page, 'Severity').click();
        await getGroupCheckbox(page, 'Attack type').click();

        await expect(page.locator('.kbq-ag-grid-group-cell-renderer__inner')).toHaveCount(0, { timeout: 5_000 });
    });

    test('sorting a data column reorders leaf rows within a group without scattering group headers', async ({
        page
    }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await page.getByTestId('expandHighMalwareBtn').click();
        await expect(getDataRowByText(page, 'INC-20261116-0013')).toBeVisible();

        const groupCountBefore = await page.locator('.kbq-ag-grid-group-cell-renderer__inner').count();
        const alertsBefore = await getLeafAlertsValues(page);

        const alertsHeader = getDataHeaderCell(page, 'alerts');
        await alertsHeader.locator('.ag-header-cell-label').click();
        await expect(alertsHeader).toHaveAttribute('aria-sort', 'ascending');

        await expect(page.locator('.kbq-ag-grid-group-cell-renderer__inner')).toHaveCount(groupCountBefore);
        await expect(getGroupRowByKey(page, 'Malware')).toBeVisible();

        await expect.poll(async () => getLeafAlertsValues(page)).not.toEqual(alertsBefore);
        const alertsAfter = await getLeafAlertsValues(page);
        expect(alertsAfter).toEqual([...alertsAfter].sort((a, b) => a - b));
    });

    test('sorting a data column and the group column are mutually exclusive', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        const groupHeader = getGroupHeaderCell(page);
        const alertsHeader = getDataHeaderCell(page, 'alerts');

        await groupHeader.locator('.ag-header-cell-label').click();
        await expect(groupHeader).toHaveAttribute('aria-sort', 'ascending');

        await alertsHeader.locator('.ag-header-cell-label').click();
        await expect(alertsHeader).toHaveAttribute('aria-sort', 'ascending');
        await expect(groupHeader).toHaveAttribute('aria-sort', 'none');
    });

    test('data column sorting behaves as a plain native AG sort once grouping is removed', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForDataLoaded(page);

        await getGroupCheckbox(page, 'Severity').click();
        await getGroupCheckbox(page, 'Attack type').click();
        await expect(page.locator('.kbq-ag-grid-group-cell-renderer__inner')).toHaveCount(0, { timeout: 5_000 });

        const alertsHeader = getDataHeaderCell(page, 'alerts');
        const alertsBefore = await getLeafAlertsValues(page);

        await alertsHeader.locator('.ag-header-cell-label').click();
        await expect(alertsHeader).toHaveAttribute('aria-sort', 'ascending');
        await expect.poll(async () => getLeafAlertsValues(page)).not.toEqual(alertsBefore);
        const alertsAsc = await getLeafAlertsValues(page);
        expect(alertsAsc).toEqual([...alertsAsc].sort((a, b) => a - b));

        await alertsHeader.locator('.ag-header-cell-label').click();
        await expect(alertsHeader).toHaveAttribute('aria-sort', 'descending');
        await expect.poll(async () => getLeafAlertsValues(page)).not.toEqual(alertsAsc);
        const alertsDesc = await getLeafAlertsValues(page);
        expect(alertsDesc).toEqual([...alertsDesc].sort((a, b) => b - a));
    });

    test('data columns for active group fields are hidden from header and body', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);

        await expect(getDataHeaderCell(page, 'severity')).toHaveCount(0);
        await expect(getDataHeaderCell(page, 'attackType')).toHaveCount(0);
        await expect(getDataHeaderCell(page, 'alerts')).toBeVisible();
        await expect(page.locator('.ag-row [col-id="severity"]')).toHaveCount(0);
    });

    test('un-grouping a field re-shows its data column', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForGroupsVisible(page);
        await expect(getDataHeaderCell(page, 'severity')).toHaveCount(0);

        await getGroupCheckbox(page, 'Severity').click();

        await expect(getDataHeaderCell(page, 'severity')).toBeVisible();
        await expect(getDataHeaderCell(page, 'attackType')).toHaveCount(0);
    });

    test('adding a second group field while already grouped hides that column too', async ({ page }) => {
        await page.goto('/e2e/row-group');
        await waitForDataLoaded(page);

        await getGroupCheckbox(page, 'Attack type').click();
        await waitForGroupsVisible(page);
        await expect(getDataHeaderCell(page, 'severity')).toHaveCount(0);
        await expect(getDataHeaderCell(page, 'attackType')).toBeVisible();

        await getGroupCheckbox(page, 'Attack type').click();

        await expect(getDataHeaderCell(page, 'attackType')).toHaveCount(0);
        await expect(getDataHeaderCell(page, 'severity')).toHaveCount(0);
    });

    test.describe('kbqAgGridRowGroupCellContent', () => {
        test('renders the default key markup when no custom cell content is configured', async ({ page }) => {
            await page.goto('/e2e/row-group');
            await waitForGroupsVisible(page);

            await expect(page.locator('.kbq-ag-grid-group-cell-renderer__key').first()).toBeVisible();
            await expect(getCustomCellContentCount(page, 0)).toHaveCount(0);
        });

        test('checking the toggle replaces the default markup with the custom component, live', async ({ page }) => {
            await page.goto('/e2e/row-group');
            await waitForGroupsVisible(page);

            const firstGroupKey = page.locator('.kbq-ag-grid-group-cell-renderer__key').first();
            const initialKey = (await firstGroupKey.textContent()) ?? '';

            await getUseCustomCellContentCheckbox(page).click();

            await expect(page.locator('.kbq-ag-grid-group-cell-renderer__key')).toHaveCount(0);
            await expect(getCustomCellContentCount(page, 0)).toBeVisible();

            await expect(getGroupCellInner(page, 0)).toContainText(initialKey);
        });

        test('unchecking the toggle reverts already-rendered rows back to the default markup', async ({ page }) => {
            await page.goto('/e2e/row-group');
            await waitForGroupsVisible(page);

            await getUseCustomCellContentCheckbox(page).click();
            await expect(getCustomCellContentCount(page, 0)).toBeVisible();

            await getUseCustomCellContentCheckbox(page).click();

            await expect(getCustomCellContentCount(page, 0)).toHaveCount(0);
            await expect(page.locator('.kbq-ag-grid-group-cell-renderer__key').first()).toBeVisible();
        });

        test('expand/collapse via the toggle button keeps working when custom cell content is active', async ({
            page
        }) => {
            await page.goto('/e2e/row-group');
            await waitForGroupsVisible(page);

            await getUseCustomCellContentCheckbox(page).click();
            await expect(getCustomCellContentCount(page, 0)).toBeVisible();

            await expect(getGroupCellInner(page, 0)).toHaveAttribute('aria-expanded', 'false');
            await getGroupCellInner(page, 0).click();
            await expect(getGroupCellInner(page, 0)).toHaveAttribute('aria-expanded', 'true');
            await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();
            await expect(getCustomCellContentCount(page, 1)).toBeVisible();

            await getGroupCellInner(page, 0).click();
            await expect(getGroupCellInner(page, 0)).toHaveAttribute('aria-expanded', 'false');
        });
    });

    test.describe('state persistence', () => {
        test('persists collapse state to localStorage and restores it on reload', async ({ page }) => {
            await page.goto('/e2e/row-group');
            await clearRowGroupPersistedState(page);
            await page.reload();
            await waitForGroupsVisible(page);

            const firstGroupKey =
                (await page.locator('.kbq-ag-grid-group-cell-renderer__key').first().textContent()) ?? '';
            await getGroupCellInner(page, 0).click();
            await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();

            await expect.poll(async () => getStoredCollapsedPaths(page)).not.toBeNull();

            await page.reload();
            await waitForGroupsVisible(page);

            await expect(getGroupCellInner(page, 0)).toContainText(firstGroupKey);
            await expect(getGroupCellInner(page, 0)).toHaveAttribute('aria-expanded', 'true');
            await expect(page.locator('.ag-row[row-index="1"]')).toBeVisible();
        });

        test('reset group state clears the persisted collapse state', async ({ page }) => {
            await page.goto('/e2e/row-group');
            await clearRowGroupPersistedState(page);
            await page.reload();
            await waitForGroupsVisible(page);

            await getGroupCellInner(page, 0).click();
            await expect.poll(async () => getStoredCollapsedPaths(page)).not.toBeNull();

            await page.getByTestId('resetRowGroupStateBtn').click();

            await expect.poll(async () => getStoredCollapsedPaths(page)).toBeNull();
        });

        test('persists selection to localStorage and restores it on reload, even hidden inside a collapsed group', async ({
            page
        }) => {
            await page.goto('/e2e/row-group');
            await clearRowGroupPersistedState(page);
            await page.reload();
            await waitForGroupsVisible(page);

            await page.getByTestId('selectMalwareIncidentBtn').click();
            await expect(page.getByTestId('selectedCount')).toHaveText('1');
            await expect.poll(async () => getStoredSelectedIds(page)).not.toBeNull();

            await page.reload();
            await waitForGroupsVisible(page);

            await expect(page.getByTestId('selectedCount')).toHaveText('1', { timeout: 10_000 });

            await page.getByTestId('expandHighMalwareBtn').click();
            const titleRow = getDataRowByText(page, 'INC-20261116-0013');
            await expect(titleRow).toBeVisible();
            await expect(titleRow).toHaveClass(/ag-row-selected/);
        });

        test('reset group state does not clear the persisted selection — selection is independent of grouping', async ({
            page
        }) => {
            await page.goto('/e2e/row-group');
            await clearRowGroupPersistedState(page);
            await page.reload();
            await waitForGroupsVisible(page);

            await page.getByTestId('selectMalwareIncidentBtn').click();
            await expect.poll(async () => getStoredSelectedIds(page)).not.toBeNull();

            await page.getByTestId('resetRowGroupStateBtn').click();

            await expect.poll(async () => getStoredCollapsedPaths(page)).toBeNull();
            await expect.poll(async () => getStoredSelectedIds(page)).not.toBeNull();
            await expect(page.getByTestId('selectedCount')).toHaveText('1');
        });
    });
});

test('groups incidents by operator, including unassigned incidents', async ({ page }) => {
    await page.goto('/e2e/row-group');
    await waitForGroupsVisible(page);
    const api = await getAgGridApi(page);
    await api.evaluate((grid) => grid.ensureColumnVisible('operator'));
    await expect(page.locator('.ag-row[row-index="0"] [col-id="operator"]')).toHaveText('');
    await api.evaluate((grid) => grid.ensureColumnVisible('KbqAgGridRowGroup'));
    await getGroupCheckbox(page, 'Severity').uncheck();
    await getGroupCheckbox(page, 'Attack type').uncheck();
    await getGroupCheckbox(page, 'Operator').check();
    await expect(getGroupRowByKey(page, 'Unassigned')).toBeVisible();
    await expect(getGroupRowByKey(page, 'Anna Petrova')).toBeVisible();
});
