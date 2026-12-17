import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { fireEvent, render, waitFor } from '@testing-library/angular';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import { AllCommunityModule, GridApi, IDatasource, ModuleRegistry, SelectionColumnDef } from 'ag-grid-community';
import { KbqAgGridInfiniteSelection } from '../src/infinite-selection.ng';
import { KbqAgGridRowGroup } from '../src/row-group.ng';
import { KbqAgGridTheme } from '../src/theme.ng';

ModuleRegistry.registerModules([AllCommunityModule]);

const renderGrid = async (
    attributes = '',
    initial: SelectionColumnDef = { headerName: 'First' }
): Promise<{
    api: GridApi;
    container: Element;
    group: KbqAgGridRowGroup | null;
    update: (value: SelectionColumnDef | undefined) => void;
    width: () => number | undefined;
}> => {
    const selectionColumnDef = signal<SelectionColumnDef | undefined>(initial);
    const datasource: IDatasource = { getRows: (params) => params.successCallback([], 0) };
    const ready = jest.fn();
    const { fixture, container } = await render(
        `<ag-grid-angular
            kbqAgGridTheme
            (gridReady)="ready()"
            [columnDefs]="[{ field: 'athlete' }]"
            [rowSelection]="{ mode: 'multiRow', headerCheckbox: false }"
            [selectionColumnDef]="selectionColumnDef()"
            ${attributes}
        />`,
        {
            imports: [AgGridModule, KbqAgGridTheme, KbqAgGridRowGroup, KbqAgGridInfiniteSelection],
            componentProperties: { ready, selectionColumnDef, datasource, rowId: () => 'A' }
        }
    );

    const { injector } = fixture.debugElement.query(By.directive(AgGridAngular));
    const grid = injector.get(AgGridAngular);
    const group = injector.get(KbqAgGridRowGroup, null);
    const width = (): number | undefined => grid.api.getColumn('ag-Grid-SelectionColumn')?.getActualWidth();
    const update = (value: SelectionColumnDef | undefined): void => {
        selectionColumnDef.set(value);
        fixture.detectChanges();
    };

    await waitFor(() => expect(ready).toHaveBeenCalled());

    return { api: grid.api, container, group, update, width };
};

describe('selectionColumnDef input changes', () => {
    it('defaults the actual width on each replacement and respects an explicit width', async () => {
        const { api, update, width } = await renderGrid(`[rowData]="[{ athlete: 'A' }]"`);

        update({ headerName: 'Second' });
        expect(width()).toBe(36);
        expect(api.getGridOption('selectionColumnDef')).toEqual({ headerName: 'Second', width: 36 });

        update({ width: 80 });
        expect(width()).toBe(80);
        expect(api.getGridOption('selectionColumnDef')).toEqual({ width: 80 });

        update(undefined);
        expect(width()).toBe(36);
        expect(api.getGridOption('selectionColumnDef')).toEqual({ width: 36 });
    });

    it('skips the extra write for an explicit width and drops fields missing from the next input', async () => {
        const { api, update } = await renderGrid();
        const setGridOption = jest.spyOn(api, 'setGridOption');

        update({ headerName: 'Second', width: 80 });
        expect(api.getGridOption('selectionColumnDef')).toEqual({ headerName: 'Second', width: 80 });

        const next = Object.freeze({ headerName: 'Third' });
        update(next);
        update(next);

        expect(api.getGridOption('selectionColumnDef')).toEqual({ headerName: 'Third', width: 36 });
        expect(setGridOption.mock.calls.filter(([key]) => key === 'selectionColumnDef')).toHaveLength(1);
    });

    it('does not resize the column while replacing only the header', async () => {
        const { api, update, width } = await renderGrid();
        const column = api.getColumn('ag-Grid-SelectionColumn')!;
        const widths: number[] = [];
        column.addEventListener('widthChanged', () => {
            widths.push(column.getActualWidth());
        });

        update({ headerName: 'Second' });
        update(undefined);
        expect(widths).toEqual([]);
        expect(width()).toBe(36);

        update({ width: 80 });
        update({ headerName: 'Third' });
        expect(widths).toEqual([80, 36]);
    });

    it('tracks a new selection column after checkboxes are turned off and on', async () => {
        const { api, update, width } = await renderGrid();
        const original = api.getColumn('ag-Grid-SelectionColumn');
        let columnsChanged = false;
        api.addEventListener('gridColumnsChanged', () => {
            columnsChanged = true;
        });

        api.setGridOption('rowSelection', { mode: 'multiRow', checkboxes: false, headerCheckbox: false });
        expect(width()).toBeUndefined();
        api.setGridOption('rowSelection', { mode: 'multiRow', checkboxes: true, headerCheckbox: false });
        await waitFor(() => expect(columnsChanged).toBe(true));

        const replacement = api.getColumn('ag-Grid-SelectionColumn')!;
        expect(replacement).not.toBe(original);
        let resizeCount = 0;
        replacement.addEventListener('widthChanged', () => {
            resizeCount++;
        });

        update({ headerName: 'Second' });
        expect(resizeCount).toBe(0);
        expect(width()).toBe(36);
    });

    it('respects minWidth on the first render and subsequent replacements', async () => {
        const { update, width } = await renderGrid('', { minWidth: 40 });
        expect(width()).toBe(40);
        update({ headerName: 'Second', minWidth: 40 });
        expect(width()).toBe(40);
        update({ minWidth: 60 });
        expect(width()).toBe(60);
    });

    it('keeps the group checkbox and uses the consumer renderer on leaf rows', async () => {
        const { container, group, update } = await renderGrid(`
            kbqAgGridRowGroup
            [kbqAgGridRowGroupRowId]="rowId"
            [kbqAgGridRowGroupCols]="['athlete']"
            [kbqAgGridRowGroupRowData]="[{ athlete: 'A' }]"`);
        const checkbox = 'kbq-ag-grid-group-selection-cell-renderer input';
        await waitFor(() => expect(container.querySelector(checkbox)).toBeInTheDocument());

        update({ cellRendererSelector: () => ({ component: (): string => '<span class="test-leaf">A</span>' }) });
        fireEvent.click(container.querySelector(checkbox)!);
        expect(group?.overallSelectionState()).toBe('checked');

        group?.expandAll();
        await waitFor(() => expect(container.querySelector('.test-leaf')).toBeInTheDocument());
        expect(container.querySelector(checkbox)).toBeChecked();
    });

    it.each([
        {
            feature: 'row grouping',
            attributes: 'kbqAgGridRowGroup [kbqAgGridRowGroupRowId]="rowId"',
            header: 'kbq-ag-grid-row-group-select-all-header-cell-renderer'
        },
        {
            feature: 'infinite selection',
            attributes:
                'kbqAgGridInfiniteSelection [kbqAgGridInfiniteSelectionDatasource]="datasource" [getRowId]="rowId"',
            header: 'kbq-ag-grid-select-all-header'
        }
    ])('keeps the checkbox and its parameters for $feature', async ({ attributes, header }) => {
        const { api, container, update, width } = await renderGrid(attributes);

        await waitFor(() => expect(container.querySelector(header)).toBeInTheDocument());
        const initial = api.getGridOption('selectionColumnDef')!;
        const setGridOption = jest.spyOn(api, 'setGridOption');

        update({ headerName: 'Second' });
        expect(api.getGridOption('selectionColumnDef')?.headerComponent).toBe(initial.headerComponent);

        const current = api.getGridOption('selectionColumnDef')!;
        expect(setGridOption.mock.calls.filter(([key]) => key === 'selectionColumnDef')).toHaveLength(1);
        expect(current.headerComponentParams).toBe(initial.headerComponentParams);
        expect(current.headerName).toBe('Second');
        expect(width()).toBe(36);
        expect(container.querySelector(header)).toBeInTheDocument();

        update({ width: 80 });
        expect(api.getGridOption('selectionColumnDef')?.headerComponent).toBe(initial.headerComponent);
        expect(width()).toBe(80);
    });
});
