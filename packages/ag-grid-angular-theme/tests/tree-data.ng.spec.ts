import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render, waitFor } from '@testing-library/angular';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import {
    AllCommunityModule,
    ClientSideRowModelModule,
    ColDef,
    ColumnApiModule,
    createGrid,
    EventApiModule,
    GridApi,
    GridOptions,
    IRowNode,
    PostSortRowsParams,
    provideGlobalGridOptions,
    RowSelectionModule,
    ScrollApiModule
} from 'ag-grid-community';
import { firstValueFrom } from 'rxjs';
import { KbqAgGridRowDetail } from '../src/row-detail.ng';
import { KbqAgGridRowSelectionState } from '../src/row-selection-state.ng';
import { KbqAgGridSelectRowsByShiftClick } from '../src/select-rows-by-shift-click.ng';
import { KbqAgGridSettingsMenu } from '../src/settings-menu.ng';
import { KbqAgGridTheme } from '../src/theme.ng';
import { KbqAgGridTreeData } from '../src/tree-data.ng';

type SelectionRow = IRowNode & { beans?: { selectionSvc?: { handleSelectionEvent: unknown } } };

type Entry = { id: string; parent?: string; name: string };

const files: Entry[] = [
    { id: 'a2', parent: 'a', name: 'Y' },
    { id: 'b', name: 'Z' },
    { id: 'b1', parent: 'b', name: 'X' },
    { id: 'a', name: 'A' },
    { id: 'a1', parent: 'a', name: 'X' },
    { id: 'deep', parent: 'a1', name: 'Nested' }
];

@Component({
    standalone: true,
    imports: [AgGridModule, KbqAgGridTheme, KbqAgGridTreeData],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <ag-grid-angular
            kbqAgGridTheme
            [kbqAgGridTreeData]="getParentId()"
            [modules]="modules"
            [postSortRows]="sortHook()"
            [columnTypes]="types()"
            [gridOptions]="options"
            [rowData]="data"
            [columnDefs]="columns"
        />
    `
})
class TestTree {
    /** Grid under test. */
    readonly grid = viewChild.required(AgGridAngular<Entry>);
    /** Tree API under test. */
    readonly tree = viewChild.required(KbqAgGridTreeData<Entry>);
    protected readonly modules = [AllCommunityModule];
    /** Reactive parent resolver. */
    readonly getParentId = signal<(row: Entry) => string | undefined>((row) => row.parent);
    /** Reactive grid options. */
    readonly sortHook = signal<GridOptions<Entry>['postSortRows']>(undefined);
    /** Reactive user-defined column types. */
    readonly types = signal<GridOptions<Entry>['columnTypes']>(undefined);
    protected readonly data = files;
    protected readonly columns: ColDef<Entry>[] = [{ field: 'name', type: 'kbqTreeData' }];
    /** Selection API as created by AG Grid before Angular's after-view hooks. */
    initialSelectionApi?: GridApi<Entry>['setNodesSelected'];
    /** Native handler before the tree binds to the first nonempty batch. */
    initialSelectionHandler?: unknown;
    /** Consumer hook that should run before the hierarchy is restored. */
    readonly postSort = jest.fn();
    protected readonly options: GridOptions<Entry> = {
        getRowId: ({ data }) => data.id,
        rowSelection: { mode: 'multiRow' },
        columnTypes: { custom: { width: 120 } },
        processRowPostCreate: ({ eRow }) => eRow.setAttribute('data-created', 'true'),
        postSortRows: ({ api, nodes }) => {
            const row: SelectionRow | undefined = nodes.at(0);
            this.initialSelectionHandler ??= row?.beans?.selectionSvc?.handleSelectionEvent;
            // eslint-disable-next-line @typescript-eslint/unbound-method
            this.initialSelectionApi ??= api.setNodesSelected;
            this.postSort();
        }
    };
}

@Component({
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'test-tree-detail',
    template: 'Details'
})
class TestDetail {}

@Component({
    standalone: true,
    imports: [AgGridModule, KbqAgGridRowDetail, KbqAgGridTreeData, KbqAgGridSelectRowsByShiftClick],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <ag-grid-angular
            theme="legacy"
            kbqAgGridRowDetail
            kbqAgGridSelectRowsByShiftClick
            [kbqAgGridRowDetailComponent]="detail"
            [kbqAgGridTreeData]="parent"
            [modules]="modules"
            [gridOptions]="options"
        />
    `
})
class TestDetailTree {
    protected readonly detail = TestDetail;
    protected readonly parent = (row: Entry): string | undefined => row.parent;
    protected readonly modules = [AllCommunityModule];
    /** Grid under test. */
    readonly grid = viewChild.required(AgGridAngular<Entry>);
    protected readonly options: GridOptions<Entry> = {
        rowData: files,
        rowSelection: { mode: 'multiRow' },
        getRowId: ({ data }) => data.id,
        columnDefs: [{ field: 'name', type: 'kbqTreeData' }]
    };
}

const checkboxClick =
    (container: Element) =>
    (id: string, shiftKey = false): void => {
        const checkbox = container.querySelector('.ag-row[row-id="' + id + '"] .ag-checkbox-input');
        checkbox!.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey }));
    };

const setup = async (): Promise<{
    api: GridApi<Entry>;
    tree: KbqAgGridTreeData<Entry>;
    displayed: () => (string | undefined)[];
    postSort: jest.Mock;
}> => {
    const { fixture } = await render(TestTree);
    const { api } = fixture.componentInstance.grid();
    const tree = fixture.componentInstance.tree();
    const displayed = (): (string | undefined)[] =>
        Array.from({ length: api.getDisplayedRowCount() }, (_, index) => api.getDisplayedRowAtIndex(index)?.id);
    return { api, tree, displayed, postSort: fixture.componentInstance.postSort };
};

const setupRange = async (): Promise<{
    api: GridApi<Entry>;
    tree: KbqAgGridTreeData<Entry>;
    container: Element;
    click: ReturnType<typeof checkboxClick>;
    selected: () => string[];
}> => {
    const { fixture, container } = await render(TestTree);
    const tree = fixture.componentInstance.tree();
    const { api } = fixture.componentInstance.grid();
    tree.expandAll();
    return {
        api,
        tree,
        container,
        click: checkboxClick(container),
        selected: (): string[] =>
            api
                .getSelectedNodes()
                .map((node) => node.id!)
                .sort((a, b) => a.localeCompare(b, 'en-US'))
    };
};

describe('KbqAgGridTreeData', () => {
    it('links children before their parent, preserves sibling order and remembers nested expansion by id', async () => {
        const { tree, displayed } = await setup();
        expect(displayed()).toEqual(['b', 'a']);
        tree.setExpanded('a', true);
        tree.setExpanded('a1', true);
        expect(displayed()).toEqual(['b', 'a', 'a2', 'a1', 'deep']);
        tree.setExpanded('a', false);
        expect(displayed()).toEqual(['b', 'a']);
        tree.setExpanded('a', true);
        expect(displayed()).toEqual(['b', 'a', 'a2', 'a1', 'deep']);
    });

    it('skips repeated expansion requests and still clears overrides on expand or collapse all', async () => {
        const { tree, displayed, postSort } = await setup();
        postSort.mockClear();
        tree.collapseAll();
        tree.setExpanded('a', false);
        expect(postSort).not.toHaveBeenCalled();
        tree.setExpanded('b', true);
        tree.setExpanded('b', true);
        expect(postSort).toHaveBeenCalledTimes(1);
        tree.collapseAll();
        tree.collapseAll();
        expect(displayed()).toEqual(['b', 'a']);
        expect(postSort).toHaveBeenCalledTimes(2);
        tree.expandAll();
        tree.expandAll();
        tree.setExpanded('a', true);
        expect(postSort).toHaveBeenCalledTimes(3);
        tree.setExpanded('a', false);
        tree.setExpanded('a', false);
        tree.expandAll();
        expect(displayed()).toHaveLength(6);
        expect(postSort).toHaveBeenCalledTimes(5);
    });

    it('cancels pending expansion on an empty grid without sorting or emitting another model update', async () => {
        const { api, tree, displayed, postSort } = await setup();
        api.setGridOption('rowData', []);
        postSort.mockClear();
        tree.setExpanded('a', true);
        tree.setExpanded('a', true);
        tree.collapseAll();
        tree.setExpanded('b', true);
        tree.setExpanded('b', false);
        expect(postSort).not.toHaveBeenCalled();
        api.setGridOption('rowData', files);
        expect(displayed()).toEqual(['b', 'a']);
    });

    it('preserves consumer options and applies AG Grid sorting within each branch', async () => {
        const { api, tree, displayed, postSort } = await setup();
        expect(api.getGridOption('columnTypes')?.custom).toEqual({ width: 120 });
        expect(postSort).toHaveBeenCalled();
        tree.expandAll();
        api.applyColumnState({ state: [{ colId: 'name', sort: 'asc' }] });
        expect(displayed()).toEqual(['a', 'a1', 'deep', 'a2', 'b', 'b1']);
        api.applyColumnState({ state: [{ colId: 'name', sort: 'desc' }] });
        expect(displayed()).toEqual(['b', 'b1', 'a', 'a2', 'a1', 'deep']);
        api.applyColumnState({ state: [{ colId: 'name', sort: null }] });
        expect(displayed()).toEqual(['b', 'b1', 'a', 'a2', 'a1', 'deep']);
    });

    it('keeps selection and expansion by id across collapse and replacement with new objects', async () => {
        const { api, tree, displayed } = await setup();
        tree.expandAll();
        api.getRowNode('deep')?.setSelected(true);
        tree.collapseAll();
        expect(displayed()).toEqual(['b', 'a']);
        expect(api.getSelectedNodes().map((node) => node.id)).toEqual(['deep']);
        tree.setExpanded('a', true);
        api.setGridOption(
            'rowData',
            files.map((row) => ({ ...row }))
        );
        expect(displayed()).toEqual(['b', 'a', 'a2', 'a1']);
        tree.setExpanded('a1', true);
        expect(api.getRowNode('deep')?.isSelected()).toBe(true);
        expect(api.getRowNode('a1')?.isSelected()).toBe(false);
    });

    it('moves a branch on a row transaction and keeps descendants attached by id', async () => {
        const { api, tree, displayed } = await setup();
        tree.setExpanded('a', true);
        tree.setExpanded('a1', true);
        api.applyTransaction({ update: [{ id: 'a1', parent: 'b', name: 'Renamed' }] });
        expect(displayed()).toEqual(['b', 'a', 'a2']);
        tree.setExpanded('b', true);
        expect(displayed()).toEqual(['b', 'b1', 'a1', 'deep', 'a', 'a2']);
    });

    it('shows matches without filtered parents and restores the collapsed tree when cleared', async () => {
        const { api, displayed } = await setup();
        api.setGridOption('quickFilterText', 'Nested');
        expect(displayed()).toEqual(['deep']);
        api.setGridOption('quickFilterText', '');
        expect(displayed()).toEqual(['b', 'a']);
    });

    it('rebuilds the tree when only the parent resolver changes', async () => {
        const { fixture } = await render(TestTree);
        const host = fixture.componentInstance;
        const { api } = host.grid();
        host.getParentId.set(() => undefined);
        fixture.detectChanges();
        expect(api.getDisplayedRowCount()).toBe(files.length);
        host.getParentId.set((row) => row.parent);
        fixture.detectChanges();
        expect(api.getDisplayedRowCount()).toBe(2);
    });

    it('composes updated Angular sort and column type inputs with the tree', async () => {
        const { fixture } = await render(TestTree);
        const host = fixture.componentInstance;
        const { api } = host.grid();
        const original: unknown = api.getColumn('name')?.getColDef().cellRenderer;
        const types = { updated: { width: 144 } };
        host.types.set(types);
        host.sortHook.set(({ nodes }) => {
            nodes.reverse();
        });
        fixture.detectChanges();
        expect(api.getColumn('name')?.getColDef().cellRenderer).toBe(original);
        expect(api.getDisplayedRowCount()).toBe(2);
        expect(api.getDisplayedRowAtIndex(0)?.id).toBe('a');
        expect(api.getGridOption('columnTypes')?.updated).toEqual(types.updated);
        expect(types).not.toHaveProperty('kbqTreeData');
        host.tree().setExpanded('a', true);
        expect(api.getDisplayedRowAtIndex(1)?.id).toBe('a1');
    });

    it.each([false, true])(
        'retains column state applied immediately after replacing definitions with row detail enabled=%s',
        async (detail) => {
            const { fixture } = detail ? await render(TestDetailTree) : await render(TestTree);
            const { api } = fixture.componentInstance.grid();
            const columns = [
                { field: 'name', type: 'kbqTreeData', width: 130 },
                { field: 'id', width: 120 }
            ] satisfies ColDef<Entry>[];
            const state = [
                { colId: 'id', width: 300 },
                { colId: 'name', width: 360 }
            ];
            const loaded = firstValueFrom(fixture.componentInstance.grid().newColumnsLoaded);
            api.setGridOption('columnDefs', columns);
            api.applyColumnState({ applyOrder: true, state });
            await loaded;
            expect(
                api
                    .getColumnState()
                    .filter(({ colId }) => colId === 'id' || colId === 'name')
                    .map(({ colId, width }) => ({ colId, width }))
            ).toEqual(state);
            expect(columns[0].type).toBe('kbqTreeData');
        }
    );

    it('preserves the hierarchy synchronously when replacing or clearing postSortRows', async () => {
        const { api, displayed } = await setup();
        const sort = jest.fn(({ nodes }: PostSortRowsParams<Entry>) => {
            nodes.reverse();
        });
        api.setGridOption('postSortRows', sort);
        expect(displayed()).toEqual(['a', 'b']);
        expect(api.getDataAsCsv({ columnKeys: ['name'], skipColumnHeaders: true })?.split(/\r?\n/)).toEqual([
            '"A"',
            '"Z"'
        ]);
        expect(sort).toHaveBeenCalledTimes(1);
        api.updateGridOptions({ postSortRows: undefined });
        expect(displayed()).toEqual(['b', 'a']);
        expect(sort).toHaveBeenCalledTimes(1);
    });

    it('keeps the same wrappers when the consumer reapplies unchanged callbacks', async () => {
        const { api } = await setup();
        const postSortRows = jest.fn((): void => undefined);
        const processRowPostCreate = (): void => undefined;
        api.updateGridOptions({ postSortRows, processRowPostCreate });
        const sort = api.getGridOption('postSortRows');
        const create = api.getGridOption('processRowPostCreate');
        api.setGridOption('postSortRows', postSortRows);
        api.setGridOption('processRowPostCreate', processRowPostCreate);
        expect(postSortRows).toHaveBeenCalledTimes(1);
        expect(api.getGridOption('postSortRows')).toBe(sort);
        expect(api.getGridOption('processRowPostCreate')).toBe(create);
    });

    it('reuses consumer callbacks without carrying the previous grid hierarchy into a new grid', async () => {
        const { fixture } = await render(TestTree);
        const first = fixture.componentInstance;
        const postSortRows = first.grid().api.getGridOption('postSortRows');
        const processRowPostCreate = first.grid().api.getGridOption('processRowPostCreate');
        fixture.destroy();
        TestBed.resetTestingModule();
        const { api, tree, displayed } = await setup();
        api.updateGridOptions({ postSortRows, processRowPostCreate });
        first.postSort.mockClear();
        tree.expandAll();
        expect(first.postSort).toHaveBeenCalledTimes(1);
        expect(displayed()).toEqual(['b', 'b1', 'a', 'a2', 'a1', 'deep']);
    });

    it('keeps copied sort and row callbacks independent of a plain grid', async () => {
        const { fixture, container } = await render(TestTree);
        const source = fixture.componentInstance;
        const { api } = source.grid();
        const toggle = (): HTMLButtonElement | null =>
            container.querySelector('.ag-row[row-id="b"] .kbq-ag-grid-tree-toggle');
        await waitFor(() => expect(toggle()).toBeTruthy());
        const host = document.createElement('div');
        source.postSort.mockClear();
        const plain = createGrid<Entry>(
            host,
            {
                theme: 'legacy',
                columnDefs: [{ field: 'name' }],
                getRowId: ({ data }) => data.id,
                rowData: [
                    { id: 'a', name: 'Folder' },
                    { id: 'file', name: 'File', parent: 'a' }
                ],
                postSortRows: api.getGridOption('postSortRows'),
                processRowPostCreate: api.getGridOption('processRowPostCreate')
            },
            { modules: [AllCommunityModule] }
        );
        try {
            expect(source.postSort).toHaveBeenCalled();
            expect(plain.getDisplayedRowCount()).toBe(2);
            const row = host.querySelector('.ag-row[row-id="a"]');
            expect(row?.getAttribute('data-created')).toBe('true');
            expect(row?.hasAttribute('aria-level')).toBe(false);
            expect(row?.hasAttribute('aria-expanded')).toBe(false);
            fixture.detectChanges();
            toggle()!.click();
            expect(api.getDisplayedRowCount()).toBe(3);
            expect(plain.getDisplayedRowCount()).toBe(2);
        } finally {
            plain.destroy();
        }
    });

    it('does not wrap its own callbacks twice when reapplying options', async () => {
        const { api, tree, displayed, postSort } = await setup();
        api.updateGridOptions({
            postSortRows: api.getGridOption('postSortRows'),
            processRowPostCreate: api.getGridOption('processRowPostCreate')
        });
        postSort.mockClear();
        tree.expandAll();
        expect(postSort).toHaveBeenCalledTimes(1);
        expect(displayed()).toEqual(['b', 'b1', 'a', 'a2', 'a1', 'deep']);
    });

    it('applies new column types and definitions atomically without modifying the inputs', async () => {
        const { api } = await setup();
        const renderer: unknown = api.getColumn('name')?.getColDef().cellRenderer;
        const columnTypes = { custom: { width: 176 } };
        api.updateGridOptions({
            columnTypes,
            columnDefs: [{ field: 'name', type: ['custom', 'kbqTreeData'] }]
        });
        expect(api.getColumn('name')?.getColDef().cellRenderer).toBe(renderer);
        expect(api.getColumn('name')?.getActualWidth()).toBe(176);
        expect(columnTypes).not.toHaveProperty('kbqTreeData');
    });

    it('keeps expansion requested on gridReady before the first rows arrive', async () => {
        const ready = jest.fn();
        const { fixture } = await render(
            `
            <ag-grid-angular theme="legacy" #tree="kbqAgGridTreeData" [modules]="modules"
                [kbqAgGridTreeData]="parent" [gridOptions]="options"
                (gridReady)="tree.setExpanded('a', true); ready()" />
        `,
            {
                imports: [AgGridModule, KbqAgGridTreeData],
                componentProperties: {
                    ready,
                    modules: [AllCommunityModule],
                    parent: (row: Entry): string | undefined => row.parent,
                    options: {
                        rowData: [],
                        getRowId: ({ data }): string => data.id,
                        columnDefs: [{ field: 'name', type: 'kbqTreeData' }]
                    } satisfies GridOptions<Entry>
                }
            }
        );
        await waitFor(() => expect(ready).toHaveBeenCalled());
        const { api } = fixture.debugElement.children[0].injector.get(AgGridAngular);
        api.setGridOption('rowData', files);
        expect(api.getDisplayedRowCount()).toBe(4);
        expect(api.getDisplayedRowAtIndex(3)?.id).toBe('a1');
    });

    it('keeps ARIA on redrawn rows when the consumer replaces the row creation hook', async () => {
        const { fixture, container } = await render(TestTree);
        const host = fixture.componentInstance;
        const { api } = host.grid();
        api.setGridOption('processRowPostCreate', ({ eRow }) => eRow.setAttribute('data-new', 'true'));
        api.redrawRows({ rowNodes: [api.getRowNode('b')!] });
        const row = container.querySelector('.ag-row[row-id="b"][data-new="true"]');
        expect(row?.getAttribute('aria-level')).toBe('1');
        host.tree().setExpanded('b', true);
        await waitFor(() => expect(row?.getAttribute('aria-expanded')).toBe('true'));
    });

    it('stops updating detached pinned rows after repeated pin and unpin', async () => {
        const { fixture, container } = await render(TestTree);
        const host = fixture.componentInstance;
        const { api } = host.grid();
        const pinned = (): Element | null =>
            container.querySelector('.ag-pinned-left-cols-container .ag-row[row-id="a"]');
        const detached: Element[] = [];
        for (let i = 0; i < 3; i++) {
            api.setColumnsPinned(['name'], 'left');
            await waitFor(() => expect(pinned()?.getAttribute('aria-level')).toBe('1'));
            detached.push(pinned()!);
            api.setColumnsPinned(['name'], null);
            await waitFor(() => expect(pinned()).toBeNull());
        }
        host.tree().setExpanded('a', true);
        await waitFor(() =>
            expect(container.querySelector('.ag-row[row-id="a"]')?.getAttribute('aria-expanded')).toBe('true')
        );
        for (const row of detached) expect(row.getAttribute('aria-expanded')).toBe('false');
    });

    it.each([false, true])(
        'persists a new Shift selection after collapse with the custom range directive enabled=%s',
        async (customRange) => {
            const store = { getItem: jest.fn().mockReturnValue(null), setItem: jest.fn(), removeItem: jest.fn() };
            const { fixture, container } = await render(
                `
            <ag-grid-angular theme="legacy" kbqAgGridRowSelectionState="rows"
                [kbqAgGridSelectRowsByShiftClick]="customRange"
                [kbqAgGridRowSelectionStateStore]="store" [modules]="modules"
                [kbqAgGridTreeData]="parent" [gridOptions]="options" />
        `,
                {
                    imports: [
                        AgGridModule,
                        KbqAgGridTreeData,
                        KbqAgGridRowSelectionState,
                        KbqAgGridSelectRowsByShiftClick
                    ],
                    componentProperties: {
                        store,
                        customRange,
                        modules: [AllCommunityModule],
                        parent: (row: Entry): string | undefined => row.parent,
                        options: {
                            rowSelection: { mode: 'multiRow' },
                            rowData: files,
                            getRowId: ({ data }): string => data.id,
                            columnDefs: [{ field: 'name', type: 'kbqTreeData' }]
                        } satisfies GridOptions<Entry>
                    }
                }
            );
            const tree = fixture.debugElement.children[0].injector.get(KbqAgGridTreeData);
            tree.expandAll();
            await waitFor(() => expect(store.getItem).toHaveBeenCalled());
            const click = checkboxClick(container);
            click('b1');
            await waitFor(() => expect(store.setItem).toHaveBeenLastCalledWith('rows', ['b1']));
            tree.setExpanded('b', false);
            click('a', true);
            await waitFor(() => expect(store.setItem).toHaveBeenLastCalledWith('rows', ['b1', 'a']));
        }
    );

    it('forgets removed branches but retains filtered expansion', async () => {
        const { api, tree, displayed } = await setup();
        tree.setExpanded('a', true);
        api.setGridOption('quickFilterText', 'Nested');
        api.setGridOption('quickFilterText', '');
        expect(displayed()).toContain('a1');
        api.applyTransaction({ remove: [files[3]] });
        api.applyTransaction({ add: [files[3]] });
        expect(displayed()).toEqual(['b', 'a']);
    });

    it('exports the full selection across collapsed branches with onlySelectedAllPages', async () => {
        const { api, tree } = await setup();
        tree.expandAll();
        api.getRowNode('deep')?.setSelected(true);
        tree.collapseAll();
        const csv = api.getDataAsCsv({ onlySelectedAllPages: true, skipColumnHeaders: true, columnKeys: ['name'] });
        expect(csv).toBe('"Nested"');
    });

    it('uses global row IDs, callbacks, column types and explicit DOM order with the documented modules', async () => {
        const postSortRows = jest.fn((): void => undefined);
        const processRowPostCreate = jest.fn((): void => undefined);
        provideGlobalGridOptions({
            getRowId: ({ data }: { data: Entry }) => data.id,
            postSortRows,
            processRowPostCreate,
            columnTypes: { custom: { width: 134 } },
            ensureDomOrder: false
        });
        try {
            const { fixture, container } = await render(
                `<ag-grid-angular kbqAgGridTheme kbqAgGridSettingsMenu [modules]="modules"
                    [kbqAgGridTreeData]="parent" [gridOptions]="options" />`,
                {
                    imports: [AgGridModule, KbqAgGridTreeData, KbqAgGridTheme, KbqAgGridSettingsMenu],
                    componentProperties: {
                        modules: [
                            ClientSideRowModelModule,
                            RowSelectionModule,
                            ColumnApiModule,
                            EventApiModule,
                            ScrollApiModule
                        ],
                        parent: (row: Entry): string | undefined => row.parent,
                        options: {
                            rowData: files,
                            rowSelection: { mode: 'multiRow' },
                            columnDefs: [{ field: 'name', type: ['kbqTreeData', 'custom'] }]
                        } satisfies GridOptions<Entry>
                    }
                }
            );
            const { api } = fixture.debugElement.children[0].injector.get(AgGridAngular);
            expect(api.getGridOption('ensureDomOrder')).toBe(false);
            expect(api.getColumn('name')?.getActualWidth()).toBe(134);
            expect(api.getDisplayedRowCount()).toBe(2);
            expect(postSortRows).toHaveBeenCalled();
            expect(processRowPostCreate).toHaveBeenCalled();
            checkboxClick(container)('b');
            expect(api.getRowNode('b')?.isSelected()).toBe(true);
            await waitFor(() => expect(container.querySelector('.kbq-settings-menu-trigger')).toBeTruthy());
        } finally {
            provideGlobalGridOptions({});
        }
    });

    it('keeps the DOM reading order in sync with expansion and sorting', async () => {
        const { fixture, container } = await render(TestTree);
        const ids = (): (string | null)[] =>
            Array.from(container.querySelectorAll('.ag-center-cols-container .ag-row'), (row) =>
                row.getAttribute('row-id')
            );
        fixture.componentInstance.tree().setExpanded('b', true);
        await waitFor(() => expect(ids()).toEqual(['b', 'b1', 'a']));
        fixture.componentInstance.grid().api.applyColumnState({ state: [{ colId: 'name', sort: 'asc' }] });
        await waitFor(() => expect(ids()).toEqual(['a', 'b', 'b1']));
    });

    it.each(['keyboard', 'click'])(
        'starts a new legacy Shift range from a %s event after collapse',
        async (gesture) => {
            const { fixture, container } = await render(
                `<ag-grid-angular theme="legacy" [modules]="modules" [kbqAgGridTreeData]="parent"
                [gridOptions]="options" />`,
                {
                    imports: [AgGridModule, KbqAgGridTreeData],
                    componentProperties: {
                        modules: [ClientSideRowModelModule, RowSelectionModule],
                        parent: (row: Entry): string | undefined => row.parent,
                        options: {
                            rowData: files,
                            getRowId: ({ data }): string => data.id,
                            rowSelection: 'multiple',
                            // eslint-disable-next-line @typescript-eslint/no-deprecated -- verify the legacy selection flags together
                            suppressRowClickSelection: true,
                            columnDefs: [{ field: 'name', type: 'kbqTreeData' }]
                        } satisfies GridOptions<Entry>
                    }
                }
            );
            const grid = fixture.debugElement.children[0].injector;
            const { api } = grid.get(AgGridAngular);
            const tree = grid.get(KbqAgGridTreeData);
            tree.expandAll();
            api.getRowNode('b1')!.setSelected(true);
            tree.setExpanded('b', false);
            const cell = container.querySelector<HTMLElement>('.ag-row[row-id="a"] .ag-cell[col-id="name"]')!;
            if (gesture === 'click') {
                cell.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
            } else {
                cell.focus();
                cell.dispatchEvent(
                    new KeyboardEvent('keydown', {
                        key: ' ',
                        code: 'Space',
                        shiftKey: true,
                        bubbles: true,
                        cancelable: true
                    })
                );
            }
            expect(api.getSelectedNodes().map((node) => node.id)).toEqual(['b1', 'a']);
        }
    );

    it('mirrors the closed chevron and arrow shortcuts in RTL', async () => {
        provideGlobalGridOptions({ enableRtl: true });
        try {
            const { fixture, container } = await render(TestTree);
            const { api } = fixture.componentInstance.grid();
            const cell = container.querySelector<HTMLElement>('.ag-row[row-id="b"] .ag-cell[col-id="name"]')!;
            const press = (key: string): void => {
                cell.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
            };
            expect(api.getGridOption('enableRtl')).toBe(true);
            await waitFor(() => expect(cell.querySelector('.kbq-chevron-left-s_16')).toBeTruthy());
            cell.focus();
            press('ArrowLeft');
            expect(api.getDisplayedRowCount()).toBe(3);
            await waitFor(() => expect(cell.querySelector('.kbq-chevron-down-s_16')).toBeTruthy());
            press('ArrowRight');
            expect(api.getDisplayedRowCount()).toBe(2);
        } finally {
            provideGlobalGridOptions({});
        }
    });

    it('allows opening branches when only the client-side row model was supplied', async () => {
        const { fixture } = await render(
            `
            <ag-grid-angular theme="legacy" [modules]="modules" [kbqAgGridTreeData]="parent"
                [gridOptions]="options" />
        `,
            {
                imports: [AgGridModule, KbqAgGridTreeData],
                componentProperties: {
                    modules: [ClientSideRowModelModule],
                    parent: (row: Entry): string | undefined => row.parent,
                    options: {
                        rowData: files,
                        getRowId: ({ data }): string => data.id,
                        columnDefs: [{ field: 'name', type: 'kbqTreeData' }]
                    } satisfies GridOptions<Entry>
                }
            }
        );
        const grid = fixture.debugElement.children[0].injector;
        grid.get(KbqAgGridTreeData).setExpanded('a', true);
        expect(grid.get(AgGridAngular).api.getDisplayedRowCount()).toBe(4);
    });

    it('updates and clears the branch label template without rebuilding the tree', async () => {
        const mode = signal<'full' | 'short' | undefined>('full');
        const postSortRows = jest.fn((): void => undefined);
        const { container, fixture } = await render(
            `
            <ng-template #branch let-file let-label="label" let-expanded="expanded">
                <strong>{{ file.id }} {{ label }} {{ expanded }}</strong>
            </ng-template>
            <ng-template #short let-file><em>{{ file.id }}</em></ng-template>
            <ag-grid-angular theme="legacy" [modules]="modules" [kbqAgGridTreeData]="parent"
                [kbqAgGridTreeDataBranchLabelTemplate]="mode() === 'full' ? branch : mode() === 'short' ? short : undefined"
                [gridOptions]="options" />
            `,
            {
                imports: [AgGridModule, KbqAgGridTreeData],
                componentProperties: {
                    mode,
                    modules: [AllCommunityModule],
                    parent: (row: Entry): string | undefined => row.parent,
                    options: {
                        postSortRows,
                        rowData: files,
                        getRowId: ({ data }): string => data.id,
                        columnDefs: [
                            {
                                field: 'name',
                                type: 'kbqTreeData',
                                valueFormatter: ({ data }): string => 'Item ' + data?.name
                            }
                        ]
                    } satisfies GridOptions<Entry>
                }
            }
        );
        const parent = container.querySelector('.ag-row[row-id="b"]')!;
        await waitFor(() => expect(parent.querySelector('strong')?.textContent).toBe('b Item Z false'));
        parent.querySelector<HTMLButtonElement>('.kbq-ag-grid-tree-toggle')!.click();
        await waitFor(() => expect(parent.querySelector('strong')?.textContent).toBe('b Item Z true'));
        await waitFor(() =>
            expect(container.querySelector('.ag-row[row-id="b1"] .kbq-ag-grid-tree-value')?.textContent).toBe('Item X')
        );
        postSortRows.mockClear();
        mode.set('short');
        fixture.detectChanges();
        await waitFor(() => expect(parent.querySelector('em')?.textContent).toBe('b'));
        mode.set(undefined);
        fixture.detectChanges();
        await waitFor(() => expect(parent.querySelector('.kbq-ag-grid-tree-value')?.textContent).toBe('Item Z'));
        expect(parent.querySelector('.kbq-ag-grid-tree-toggle')?.getAttribute('aria-expanded')).toBe('true');
        expect(postSortRows).not.toHaveBeenCalled();
    });

    it('keeps both toggles when row detail wraps the hierarchy column', async () => {
        const { container, fixture } = await render(TestDetailTree);
        const parent = (): Element | null => container.querySelector('.ag-row[row-id="a"]');
        await waitFor(() =>
            expect(parent()?.querySelector('.kbq-ag-grid-row-detail-cell-renderer__toggle')).toBeTruthy()
        );
        await waitFor(() => expect(parent()?.querySelector('.kbq-ag-grid-tree-toggle')).toBeTruthy());
        fixture.componentInstance
            .grid()
            .api.setGridOption('columnDefs', [{ headerName: 'Updated', field: 'name', type: 'kbqTreeData' }]);
        await waitFor(() => {
            expect(parent()?.querySelector('.kbq-ag-grid-row-detail-cell-renderer__toggle')).toBeTruthy();
            expect(parent()?.querySelector('.kbq-ag-grid-tree-toggle')).toBeTruthy();
        });
        const toggle = parent()?.querySelector<HTMLElement>('.kbq-ag-grid-tree-toggle');
        toggle?.click();
        await waitFor(() => expect(container.querySelector('.ag-row[row-id="a1"]')).toBeTruthy());
    });

    it('preserves the consumer row hook and leaves nested grid rows alone', async () => {
        const { fixture, container } = await render(TestTree);
        const outer = container.querySelector('.ag-row[row-id="a"]')!;
        expect(outer.getAttribute('data-created')).toBe('true');
        const nested = document.createElement('ag-grid-angular');
        const inner = document.createElement('div');
        inner.className = 'ag-row';
        inner.setAttribute('row-id', 'a');
        nested.append(inner);
        outer.append(nested);
        fixture.componentInstance.tree().setExpanded('a', true);
        await waitFor(() => expect(outer.getAttribute('aria-expanded')).toBe('true'));
        expect(inner.hasAttribute('aria-level')).toBe(false);
        expect(inner.hasAttribute('aria-expanded')).toBe(false);
    });

    it.each([
        { start: 'b', end: 'deep', parent: 'a1', target: 'b1', expected: ['b', 'b1', 'deep'] },
        { start: 'deep', end: 'b1', parent: 'b', target: 'a1', expected: ['a1', 'b1', 'deep'] }
    ])('shrinks a range from $start with its end $end hidden', async ({ start, end, parent, target, expected }) => {
        const { click, tree, selected } = await setupRange();
        click(start);
        click(end, true);
        tree.setExpanded(parent, false);
        click(target, true);
        expect(selected()).toEqual(expected);
    });

    it('retains the native Shift range after Select All when every row is visible', async () => {
        const { api, selected, click } = await setupRange();
        api.selectAll();
        click('a', true);
        expect(selected()).toEqual(['a', 'b', 'b1']);
    });

    it('keeps hidden selections when Select All precedes a new Shift range', async () => {
        const { api, tree, selected, click } = await setupRange();
        click('b1');
        api.selectAll();
        tree.setExpanded('b', false);
        click('a', true);
        expect(selected()).toContain('b1');
        click('deep', true);
        click('a2', true);
        expect(selected()).toEqual(['a', 'a2', 'b', 'b1']);
    });

    it('preserves a hidden range end when shrinking after Select All', async () => {
        const { api, tree, selected, click } = await setupRange();
        click('b');
        click('deep', true);
        api.selectAll();
        tree.setExpanded('a1', false);
        click('b1', true);
        expect(selected()).toEqual(['b', 'b1', 'deep']);
    });

    it('recomputes the middle of a range on collapse without clearing hidden rows', async () => {
        const { click, tree, selected } = await setupRange();
        click('deep');
        click('b', true);
        tree.setExpanded('b', false);
        click('a', true);
        expect(selected()).toEqual(['a', 'a1', 'a2', 'b1', 'deep']);
    });

    it('includes newly visible rows when shrinking a previous range', async () => {
        const { click, tree, selected } = await setupRange();
        tree.setExpanded('b', false);
        click('b');
        click('deep', true);
        tree.setExpanded('b', true);
        click('a1', true);
        expect(selected()).toEqual(['a', 'a1', 'a2', 'b', 'b1']);
    });

    it('includes the Shift target when the target itself was hidden inside the previous range', async () => {
        const { click, tree, selected } = await setupRange();
        tree.setExpanded('b', false);
        click('b');
        click('deep', true);
        tree.setExpanded('b', true);
        click('b1', true);
        expect(selected()).toEqual(['b', 'b1']);
    });

    it.each([true, false])('uses the exclusive API selection as the origin when hidden=%s', async (hidden) => {
        const { api, click, tree, selected } = await setupRange();
        const previous = hidden ? 'b' : 'b1';
        const origin = hidden ? 'b1' : 'b';
        click(previous);
        const changed: (string | undefined)[] = [];
        api.addEventListener('rowSelected', ({ node, source }) => {
            if (source === 'api') changed.push(node.id);
        });
        api.getRowNode(origin)!.setSelected(true, true);
        await waitFor(() => expect(changed).toEqual([origin, previous]));
        tree.setExpanded('b', false);
        click('a2', true);
        expect(selected()).toEqual(hidden ? ['a2', 'b1'] : ['a', 'a2', 'b']);
    });

    it('follows a single-node API selection even when the value has not changed', async () => {
        const { api, click, tree, selected } = await setupRange();
        click('b1');
        click('b');
        api.setNodesSelected({ nodes: [api.getRowNode('b1')!], newValue: true });
        tree.setExpanded('b', false);
        click('a2', true);
        expect(selected()).toEqual(['a2', 'b', 'b1']);
    });

    it('respects keyboard suppression in another column after the origin is hidden', async () => {
        const { api, click, tree, selected, container } = await setupRange();
        const suppress = jest.fn(() => true);
        api.setGridOption('columnDefs', [
            { field: 'name', type: 'kbqTreeData' },
            { field: 'id', suppressKeyboardEvent: suppress }
        ]);
        click('b1');
        tree.setExpanded('b', false);
        const cell = container.querySelector<HTMLElement>('.ag-row[row-id="a"] .ag-cell[col-id="id"]')!;
        cell.focus();
        cell.dispatchEvent(
            new KeyboardEvent('keydown', { key: ' ', code: 'Space', shiftKey: true, bubbles: true, cancelable: true })
        );
        expect(suppress).toHaveBeenCalled();
        expect(selected()).toEqual(['b1']);
        tree.setExpanded('b', true);
        click('a2', true);
        expect(selected()).toEqual(['a', 'a2', 'b1']);
    });

    it.each([false, true])(
        'preserves cellClicked with mouse handling suppressed=%s after collapse',
        async (suppress) => {
            const { api, click, tree, selected, container } = await setupRange();
            const clicked = jest.fn((): void => undefined);
            api.addEventListener('cellClicked', clicked);
            api.setGridOption('rowSelection', { mode: 'multiRow', enableClickSelection: true });
            api.setGridOption('columnDefs', [
                { field: 'name', type: 'kbqTreeData' },
                { field: 'id', cellRendererParams: { suppressMouseEventHandling: (): boolean => suppress } }
            ]);
            click('b1');
            tree.setExpanded('b', false);
            const cell = container.querySelector('.ag-row[row-id="a"] .ag-cell[col-id="id"]')!;
            cell.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
            await waitFor(() =>
                expect(clicked).toHaveBeenCalledWith(expect.objectContaining({ isEventHandlingSuppressed: suppress }))
            );
            expect(selected()).toEqual(suppress ? ['b1'] : ['a', 'b1']);
            tree.setExpanded('b', true);
            click('a2', true);
            expect(selected()).toEqual(['a', 'a2', 'b1']);
        }
    );

    it('extends from a plain click on a selected row with the custom checkbox directive', async () => {
        const { fixture, container } = await render(TestDetailTree);
        const { api } = fixture.componentInstance.grid();
        api.setGridOption('rowSelection', { mode: 'multiRow', enableClickSelection: true });
        fixture.debugElement.children[0].injector.get(KbqAgGridTreeData).expandAll();
        await waitFor(() =>
            expect(container.querySelector('.kbq-ag-grid-row-detail-cell-renderer__toggle')).toBeTruthy()
        );
        const click = checkboxClick(container);
        click('b');
        container.querySelector<HTMLElement>('.ag-row[row-id="b"] .ag-cell[col-id="name"]')!.click();
        expect(api.getRowNode('b')!.isSelected()).toBe(true);
        click('a', true);
        expect(api.getSelectedNodes().map((node) => node.id)).toEqual(['b', 'b1', 'a']);
    });

    it('does not retain a grid-specific selection wrapper after destroy', async () => {
        const { fixture } = await render(TestTree);
        const { api } = fixture.componentInstance.grid();
        const original = fixture.componentInstance.initialSelectionApi;
        expect(original).toBeDefined();
        const row: SelectionRow = api.getRowNode('b')!;
        const service = row.beans?.selectionSvc;
        const originalHandler = fixture.componentInstance.initialSelectionHandler;
        expect(originalHandler).toBeDefined();
        expect(service?.handleSelectionEvent).not.toBe(originalHandler);
        fixture.destroy();
        expect(service?.handleSelectionEvent).toBe(originalHandler);
        expect(api.isDestroyed()).toBe(true);
        // eslint-disable-next-line @typescript-eslint/unbound-method
        expect(api.setNodesSelected).toBe(original);
    });

    it('operates the receiving grid when reusing resolved column definitions', async () => {
        const { fixture } = await render(TestTree);
        const first = fixture.componentInstance.grid().api;
        const second = TestBed.createComponent(TestTree);
        second.detectChanges();
        const target = second.componentInstance.grid().api;
        target.setGridOption('columnDefs', first.getColumnDefs());
        const root: unknown = second.debugElement.nativeElement;
        if (!(root instanceof HTMLElement)) throw new Error('Missing host');
        const cell = root.querySelector<HTMLElement>('.ag-row[row-id="a"] .ag-cell[col-id="name"]')!;
        cell.querySelector<HTMLElement>('.kbq-ag-grid-tree-toggle')!.click();
        expect([first.getDisplayedRowCount(), target.getDisplayedRowCount()]).toEqual([2, 4]);
        cell.focus();
        cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        expect([first.getDisplayedRowCount(), target.getDisplayedRowCount()]).toEqual([2, 2]);
    });

    it('rebinds both controls when importing wrapped columns from a destroyed tree', async () => {
        const first = await render(TestDetailTree);
        const detail = '.ag-row[row-id="a"] .kbq-ag-grid-row-detail-cell-renderer__toggle';
        await waitFor(() => expect(first.container.querySelector(detail)).toBeTruthy());
        const defs = first.fixture.componentInstance.grid().api.getGridOption('columnDefs');
        first.fixture.destroy();
        TestBed.resetTestingModule();
        const { fixture, container } = await render(TestDetailTree);
        const { api } = fixture.componentInstance.grid();
        const loaded = firstValueFrom(fixture.componentInstance.grid().newColumnsLoaded);
        api.setGridOption('columnDefs', defs);
        await loaded;
        await waitFor(() => expect(container.querySelector(detail)).toBeTruthy());
        container.querySelector<HTMLElement>('.ag-row[row-id="a"] .kbq-ag-grid-tree-toggle')!.click();
        expect(api.getDisplayedRowCount()).toBe(4);
        container.querySelector<HTMLElement>(detail)!.click();
        await waitFor(() => expect(container.querySelector(detail)?.getAttribute('aria-expanded')).toBe('true'));
    });

    it('keeps the original range when a batch changes only one node, then follows a single API selection', async () => {
        const { fixture, container } = await render(TestTree);
        const { api } = fixture.componentInstance.grid();
        const tree = fixture.componentInstance.tree();
        const click = checkboxClick(container);
        tree.expandAll();
        click('b1');
        tree.setExpanded('b', false);
        const changes: (string | undefined)[] = [];
        api.addEventListener('rowSelected', ({ node, source }) => {
            if (source === 'api') changes.push(node.id);
        });
        api.setNodesSelected({ nodes: [api.getRowNode('b1')!, api.getRowNode('b')!], newValue: true });
        await waitFor(() => expect(changes).toEqual(['b']));
        click('a2', true);
        expect(api.getSelectedNodes().map((node) => node.id)).toEqual(['b1', 'b', 'a2']);
        api.getRowNode('b1')!.setSelected(false);
        await waitFor(() => expect(changes).toEqual(['b', 'b1']));
        click('deep', true);
        expect(api.getSelectedNodes().map((node) => node.id)).toEqual(['b', 'a2', 'deep']);
    });

    it('extends the custom checkbox range from the new keyboard origin after collapse', async () => {
        const { container, fixture } = await render(TestDetailTree);
        const tree = fixture.debugElement.children[0].injector.get(KbqAgGridTreeData);
        const { api } = fixture.componentInstance.grid();
        tree.expandAll();
        await waitFor(() =>
            expect(container.querySelector('.kbq-ag-grid-row-detail-cell-renderer__toggle')).toBeTruthy()
        );
        const click = checkboxClick(container);
        click('b1');
        tree.setExpanded('b', false);
        const cell = container.querySelector<HTMLElement>('.ag-row[row-id="a"] .ag-cell[col-id="name"]')!;
        cell.focus();
        cell.dispatchEvent(
            new KeyboardEvent('keydown', { key: ' ', code: 'Space', shiftKey: true, bubbles: true, cancelable: true })
        );
        click('a1', true);
        expect(api.getSelectedNodes().map((node) => node.id)).toEqual(['b1', 'a', 'a2', 'a1']);
    });

    it('leaves Shift+click and mousedown to AG Grid in single row mode', async () => {
        const { container, fixture } = await render(TestDetailTree);
        const { api } = fixture.componentInstance.grid();
        await waitFor(() =>
            expect(container.querySelector('.kbq-ag-grid-row-detail-cell-renderer__toggle')).toBeTruthy()
        );
        api.setGridOption('rowSelection', { mode: 'singleRow' });
        const click = checkboxClick(container);
        click('b');
        const down = new MouseEvent('mousedown', { shiftKey: true, bubbles: true, cancelable: true });
        container.querySelector('.ag-row[row-id="a"] .ag-checkbox-input')!.dispatchEvent(down);
        expect(down.defaultPrevented).toBe(false);
        click('a', true);
        expect(api.getSelectedNodes().map((node) => node.id)).toEqual(['a']);
    });

    it('resets the custom Shift+click range when the anchor disappears', async () => {
        const { container, fixture } = await render(TestDetailTree);
        const host = fixture.debugElement.children[0].injector;
        const tree = host.get(KbqAgGridTreeData);
        const { api } = fixture.componentInstance.grid();
        tree.expandAll();
        const click = checkboxClick(container);
        await waitFor(() => expect(container.querySelector('.ag-row[row-id="deep"] .ag-checkbox-input')).toBeTruthy());
        await waitFor(() =>
            expect(container.querySelector('.kbq-ag-grid-row-detail-cell-renderer__toggle')).toBeTruthy()
        );
        click('deep');
        tree.setExpanded('a', false);
        expect(api.getRowNode('deep')?.rowIndex).toBeNull();
        click('b', true);
        expect(api.getSelectedNodes().map((node) => node.id)).toEqual(['deep', 'b']);
    });

    it('handles empty data, missing parents and cycles without dropping records', async () => {
        const { api, tree, displayed } = await setup();
        api.setGridOption('rowData', []);
        expect(displayed()).toEqual([]);
        api.setGridOption('rowData', [
            { id: 'c', name: 'C', parent: 'missing' },
            { id: 'a', name: 'A', parent: 'b' },
            { id: 'b', name: 'B', parent: 'a' }
        ]);
        tree.expandAll();
        expect(displayed()).toEqual(['c', 'a', 'b']);
    });
});
