import { render, waitFor } from '@testing-library/angular';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import { AllCommunityModule, GridApi, GridOptions } from 'ag-grid-community';
import { KbqAgGridSelectRowsByShiftClick } from '../src/select-rows-by-shift-click.ng';

const setupInfinite = async (
    pendingMiddle = false
): Promise<{
    api: GridApi;
    click: (index: number, shiftKey?: boolean) => void;
}> => {
    const { fixture, container } = await render(
        `<ag-grid-angular theme="legacy" kbqAgGridSelectRowsByShiftClick
                [modules]="modules" [gridOptions]="options" />`,
        {
            imports: [AgGridModule, KbqAgGridSelectRowsByShiftClick],
            componentProperties: {
                modules: [AllCommunityModule],
                options: {
                    columnDefs: [{ field: 'name' }],
                    rowSelection: { mode: 'multiRow', headerCheckbox: false },
                    rowModelType: 'infinite',
                    getRowId: ({ data }): string => data.id,
                    infiniteInitialRowCount: 3,
                    cacheBlockSize: 1,
                    maxConcurrentDatasourceRequests: 3,
                    datasource: {
                        getRows: (params): void => {
                            if (pendingMiddle && params.startRow === 1) return;
                            params.successCallback(
                                [{ id: String(params.startRow), name: 'File ' + params.startRow }],
                                3
                            );
                        }
                    }
                } satisfies GridOptions<{ id: string; name: string }>
            }
        }
    );
    const { api } = fixture.debugElement.children[0].injector.get(AgGridAngular);
    const click = (index: number, shiftKey = false): void => {
        const checkbox = container.querySelector(`.ag-row[row-index="${index}"] .ag-checkbox-input`)!;
        checkbox.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey }));
    };
    await waitFor(() => expect(api.getDisplayedRowAtIndex(2)?.id).toBe('2'));
    return { api, click };
};

describe('KbqAgGridSelectRowsByShiftClick', () => {
    it('follows the same row ID after purging and reloading the infinite cache', async () => {
        const { api, click } = await setupInfinite();
        click(0);
        const original = api.getRowNode('0');
        expect(original?.isSelected()).toBe(true);
        api.purgeInfiniteCache();
        await waitFor(() => expect(api.getRowNode('0')?.isSelected()).toBe(true));
        expect(api.getRowNode('0')).not.toBe(original);
        await waitFor(() => expect(api.getRowNode('1')?.rowIndex).toBe(1));
        await waitFor(() => expect(api.getRowNode('2')?.rowIndex).toBe(2));
        click(2, true);
        expect(api.getSelectedNodes().map((node) => node.id)).toEqual(['0', '1', '2']);
    });

    it('selects and deselects loaded rows across a pending infinite block', async () => {
        const { api, click } = await setupInfinite(true);
        expect(api.getDisplayedRowAtIndex(1)?.id).toBeUndefined();
        click(0);
        click(2, true);
        expect(api.getSelectedNodes().map((node) => node.id)).toEqual(['0', '2']);
        click(0, true);
        expect(api.getSelectedNodes()).toHaveLength(0);

        // A placeholder must not count as an unselected row when toggling a full range.
        click(0);
        click(2);
        expect(api.getSelectedNodes()).toHaveLength(2);
        click(0, true);
        expect(api.getSelectedNodes()).toHaveLength(0);
    });
});
