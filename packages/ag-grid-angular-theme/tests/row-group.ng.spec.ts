import { Component, Directive, forwardRef, input, signal, Type, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { render, waitFor } from '@testing-library/angular';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, ColGroupDef, GridApi, IRowNode, SortComparatorFn } from 'ag-grid-community';
import { Subject } from 'rxjs';
import {
    KBQ_AG_GRID_ROW_GROUP_COLLAPSED_STATE_STORE,
    KBQ_AG_GRID_ROW_GROUP_SELECTION_STATE_STORE,
    KbqAgGridRowGroup,
    KbqAgGridRowGroupCellContent,
    KbqAgGridRowGroupCollapsedStateLocalStorageStore,
    KbqAgGridRowGroupCollapsedStateQueryParamsStore,
    KbqAgGridRowGroupCollapsedStateStore,
    kbqAgGridRowGroupCollapsedStateStoreProvider,
    KbqAgGridRowGroupInfo,
    KbqAgGridRowGroupRowId,
    KbqAgGridRowGroupSelectionStateLocalStorageStore,
    KbqAgGridRowGroupSelectionStateQueryParamsStore,
    KbqAgGridRowGroupSelectionStateStore,
    kbqAgGridRowGroupSelectionStateStoreProvider
} from '../src/row-group.ng';

/** Shared row id extractor bound on every test host below — resolves each row's `id` field. */
const testRowId: KbqAgGridRowGroupRowId = (row) => String(row.id);

/** Mirrors the production path encoding (see `toKey`/`makeRowGroupData` in row-group.ng.ts) so
 * tests can build an expected `path`/`ancestors` value without hardcoding its internal format. */
const groupPath = (...values: unknown[]): string => JSON.stringify(values.map((value) => JSON.stringify(value)));

type MockNode = {
    data: Record<string, unknown>;
    isSelected: () => boolean;
    setSelected: jest.Mock;
};

const makeMockNode = (data: Record<string, unknown>, selected = false): MockNode => {
    let _selected = selected;
    return {
        data,
        isSelected: () => _selected,
        setSelected: jest.fn((val: boolean) => {
            _selected = val;
        })
    };
};

const INITIAL_COL_DEFS: ColDef[] = [{ field: 'country' }, { field: 'sport' }];

/** Calls the no-op comparator the directive sets on a column: `ColDef.comparator` may also be a per sort type map. */
const callComparator = (colDef: ColDef): number => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const comparator = colDef.comparator as SortComparatorFn;
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const node = {} as unknown as IRowNode;

    return comparator(null, null, node, node, false);
};

/** Overridable per-test initial columnDefs — reset to `INITIAL_COL_DEFS` in `afterEach` below.
 * Lets a test (e.g. one exercising `ColGroupDef` nesting) configure the columns the mock grid
 * reports from `getColumnDefs()` without threading a param through every `createApiMock` call. */
let testColDefs: (ColDef | ColGroupDef)[] = INITIAL_COL_DEFS;

type MockColumnState = {
    colId: string;
    sort: 'asc' | 'desc' | null;
    sortIndex?: number | null;
    hide?: boolean | null;
};

const createApiMock = (
    onNodeRemoved: (node: MockNode) => void,
    onSortStateApplied: () => void,
    onColumnDefsSet: (source: string) => void
    // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
) => {
    const _nodes: MockNode[] = [];
    let _colDefs: (ColDef | ColGroupDef)[] = [...testColDefs];
    let _columnState: MockColumnState[] = [];
    const _gridOptions: Record<string, unknown> = {};

    return {
        getColumnDefs: jest.fn(() => _colDefs),
        getColumnState: jest.fn((): MockColumnState[] => _columnState),
        setColumnState: (state: MockColumnState[]): void => {
            _columnState = state;
        },
        applyColumnState: jest.fn(({ state }: { state: MockColumnState[] }) => {
            for (const entry of state) {
                const existing = _columnState.find((s) => s.colId === entry.colId);
                if (existing) {
                    existing.sort = entry.sort;
                } else {
                    _columnState.push(entry);
                }
            }
            onSortStateApplied();
        }),
        setColumnsVisible: jest.fn((keys: string[], visible: boolean): void => {
            for (const colId of keys) {
                const existing = _columnState.find((s) => s.colId === colId);
                if (existing) {
                    existing.hide = !visible;
                } else {
                    _columnState.push({ colId, sort: null, hide: !visible });
                }
            }
        }),
        setGridOption: jest.fn((key: string, value: unknown) => {
            _gridOptions[key] = value;
            if (key === 'rowData') {
                for (const node of _nodes) {
                    if (node.isSelected()) {
                        node.setSelected(false);
                        onNodeRemoved(node);
                    }
                }
                _nodes.length = 0;
                // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
                (value as Record<string, unknown>[]).forEach((row) => {
                    _nodes.push(makeMockNode(row));
                });
            } else if (key === 'columnDefs') {
                // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
                _colDefs = value as (ColDef | ColGroupDef)[];
                onColumnDefsSet('api');
            }
        }),
        simulateExternalColumnDefsChange: (colDefs: (ColDef | ColGroupDef)[]): void => {
            _colDefs = colDefs;
            onColumnDefsSet('gridOptionsChanged');
        },
        getGridOption: jest.fn((key: string): unknown => _gridOptions[key]),
        forEachNode: jest.fn((cb: (node: MockNode) => void) => _nodes.forEach(cb)),
        refreshCells: jest.fn(),
        redrawRows: jest.fn(),
        refreshHeader: jest.fn(),
        get nodes(): MockNode[] {
            return _nodes;
        },
        get colDefs(): (ColDef | ColGroupDef)[] {
            return _colDefs;
        }
    };
};

type ApiMock = ReturnType<typeof createApiMock>;

@Directive({
    selector: 'ag-grid-angular',
    standalone: true,
    providers: [{ provide: AgGridAngular, useExisting: forwardRef(() => TestAgGridAngularStub) }]
})
class TestAgGridAngularStub {
    readonly mock = createApiMock(
        (node) => this.emitRowSelected(node),
        () => this.emitSortChanged(),
        (source) => this.emitNewColumnsLoaded(source)
    );

    get api(): GridApi {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
        return this.mock as unknown as GridApi;
    }

    readonly gridReady = new Subject<{ api: GridApi }>();
    readonly rowSelected = new Subject<{ node: IRowNode }>();
    readonly sortChanged = new Subject<void>();
    readonly newColumnsLoaded = new Subject<{ source: string }>();

    emitGridReady(): void {
        this.gridReady.next({ api: this.api });
    }

    emitNewColumnsLoaded(source: string): void {
        this.newColumnsLoaded.next({ source });
    }

    emitRowSelected(node: MockNode): void {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
        this.rowSelected.next({ node: node as unknown as IRowNode });
    }

    emitSortChanged(): void {
        this.sortChanged.next();
    }
}

@Component({
    selector: 'test-row-group',
    standalone: true,
    template: `
        <ag-grid-angular
            kbqAgGridRowGroup
            [kbqAgGridRowGroupRowData]="rowData()"
            [kbqAgGridRowGroupRowId]="testRowId"
        />
    `,
    imports: [TestAgGridAngularStub, KbqAgGridRowGroup]
})
class TestRowGroupGrid {
    readonly rowData = signal<Record<string, unknown>[]>([]);
    readonly grid = viewChild.required(TestAgGridAngularStub);
    readonly directive = viewChild.required(KbqAgGridRowGroup);
    protected readonly testRowId = testRowId;
}

/** Dummy `kbqAgGridRowGroupCellContent` component satisfying the `KbqAgGridRowGroupCellContent`
 * contract, used to test that the directive plumbs a custom component through correctly. */
@Component({
    selector: 'test-group-cell-content',
    standalone: true,
    template: `
        {{ group().key }}
    `
})
class TestGroupCellContent implements KbqAgGridRowGroupCellContent {
    readonly group = input.required<KbqAgGridRowGroupInfo>();
}

@Component({
    selector: 'test-row-group-cell-content',
    standalone: true,
    template: `
        <ag-grid-angular
            kbqAgGridRowGroup
            [kbqAgGridRowGroupRowData]="rowData()"
            [kbqAgGridRowGroupRowId]="testRowId"
            [kbqAgGridRowGroupCellContent]="cellContent()"
        />
    `,
    imports: [TestAgGridAngularStub, KbqAgGridRowGroup]
})
class TestRowGroupCellContentHost {
    readonly rowData = signal<Record<string, unknown>[]>([]);
    readonly cellContent = signal<Type<KbqAgGridRowGroupCellContent> | undefined>(undefined);
    readonly grid = viewChild.required(TestAgGridAngularStub);
    readonly directive = viewChild.required(KbqAgGridRowGroup);
    protected readonly testRowId = testRowId;
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
const setup = async (data: Record<string, unknown>[] = []) => {
    const { fixture } = await render(TestRowGroupGrid);
    fixture.componentInstance.rowData.set(data);
    const grid = fixture.componentInstance.grid();
    grid.emitGridReady();
    await waitFor(() => {
        expect(grid.mock.setGridOption).toHaveBeenCalledWith('rowData', expect.any(Array));
    });
    return { fixture, grid, directive: fixture.componentInstance.directive() };
};

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
const getMeta = (row: Record<string, unknown>) =>
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    row.KbqAgGridRowGroup as
        | {
              isGroup: boolean;
              path: string;
              ancestors: string[];
              key?: string;
              level?: number;
              count?: number;
          }
        | undefined;

const isGroupHeader = (row: Record<string, unknown>): boolean => getMeta(row)?.isGroup === true;

const waitForNodes = async (
    grid: { mock: ApiMock },
    fixture: { detectChanges: () => void },
    predicate: (nodes: MockNode[]) => boolean
): Promise<void> => {
    fixture.detectChanges();
    await waitFor(() => {
        expect(predicate(grid.mock.nodes)).toBe(true);
    });
};

const DATA = [
    { id: '1', country: 'USA', sport: 'Swimming' },
    { id: '2', country: 'USA', sport: 'Athletics' },
    { id: '3', country: 'GBR', sport: 'Cycling' }
];

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
const setupWithGroups = async () => {
    const result = await setup(DATA);
    result.directive.groupCols.set(['country']);
    await waitForNodes(result.grid, result.fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
    result.directive.expandAll();
    await waitForNodes(result.grid, result.fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));
    return result;
};

@Component({
    selector: 'test-row-group-state-grid',
    standalone: true,
    template: `
        <ag-grid-angular
            kbqAgGridRowGroup
            [kbqAgGridRowGroupRowData]="rowData()"
            [kbqAgGridRowGroupRowId]="testRowId"
            [kbqAgGridRowGroupCollapsedState]="collapsedStateKey"
            [kbqAgGridRowGroupCollapsedStateStore]="store"
            [kbqAgGridRowGroupSelectionState]="selectionStateKey"
            [kbqAgGridRowGroupSelectionStateStore]="selectionStore"
            [(kbqAgGridRowGroupCols)]="groupCols"
        />
    `,
    imports: [TestAgGridAngularStub, KbqAgGridRowGroup]
})
class TestRowGroupStateGrid {
    collapsedStateKey = 'row-group-state';
    store: KbqAgGridRowGroupCollapsedStateStore = {
        getItem: () => null,
        setItem: () => undefined,
        removeItem: () => undefined
    };
    selectionStateKey: string | undefined = undefined;
    selectionStore: KbqAgGridRowGroupSelectionStateStore = {
        getItem: () => null,
        setItem: () => undefined,
        removeItem: () => undefined
    };
    readonly rowData = signal<Record<string, unknown>[]>([]);
    readonly groupCols = signal<string[]>([]);
    readonly grid = viewChild.required(TestAgGridAngularStub);
    readonly directive = viewChild.required(KbqAgGridRowGroup);
    protected readonly testRowId = testRowId;
}

/** Mirrors `setup()`, but for `TestRowGroupStateGrid` — lets each test configure `collapsedStateKey`,
 * `store`, and pre-gridReady `groupCols` (simulating the consumer having already restored
 * grouping fields themselves, as the class-level `**Persisting collapsed/expanded state**`
 * note recommends) before `emitGridReady()` fires. */
const setupWithState = async (params: {
    data?: Record<string, unknown>[];
    key?: string;
    store: KbqAgGridRowGroupCollapsedStateStore;
    selectionKey?: string;
    selectionStore?: KbqAgGridRowGroupSelectionStateStore;
    groupCols?: string[];
    // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
}) => {
    const { fixture } = await render(TestRowGroupStateGrid, {
        componentProperties: {
            collapsedStateKey: params.key ?? 'row-group-state',
            store: params.store,
            ...(params.selectionKey !== undefined ? { selectionStateKey: params.selectionKey } : {}),
            ...(params.selectionStore ? { selectionStore: params.selectionStore } : {})
        }
    });
    fixture.componentInstance.rowData.set(params.data ?? DATA);
    if (params.groupCols) fixture.componentInstance.groupCols.set(params.groupCols);
    fixture.detectChanges();
    const grid = fixture.componentInstance.grid();
    grid.emitGridReady();
    return { fixture, grid, directive: fixture.componentInstance.directive() };
};

describe('KbqAgGridRowGroup', () => {
    afterEach(() => {
        testColDefs = INITIAL_COL_DEFS;
    });

    describe('data grouping', () => {
        it('passes raw data as-is when no group columns are active', async () => {
            const { grid } = await setup(DATA);
            expect(grid.mock.nodes).toHaveLength(DATA.length);
            expect(grid.mock.nodes.every((n) => getMeta(n.data) === undefined)).toBe(true);
        });

        it('inserts a group header row per unique value when one group column is active', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            const headers = grid.mock.nodes.filter((n) => isGroupHeader(n.data));
            expect(headers).toHaveLength(2);
            expect(headers.map((h) => getMeta(h.data)!.key)).toEqual(['USA', 'GBR']);
        });

        it('places data rows under their group with correct ancestors', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.expandAll();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const usaDataRows = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            expect(usaDataRows).toHaveLength(2);
        });

        it('hides children of collapsed groups', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            await waitForNodes(grid, fixture, (nodes) =>
                nodes.every((n) => {
                    const meta = getMeta(n.data);
                    return !meta || meta.isGroup || !meta.ancestors.includes(groupPath('USA'));
                })
            );

            const usaDataRows = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            expect(usaDataRows).toHaveLength(0);
        });

        it('creates nested group headers when two group columns are active', async () => {
            const nestedData = [
                { id: '1', country: 'USA', sport: 'Swimming' },
                { id: '2', country: 'USA', sport: 'Athletics' },
                { id: '3', country: 'GBR', sport: 'Cycling' }
            ];
            const { fixture, grid, directive } = await setup(nestedData);
            directive.groupCols.set(['country', 'sport']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.expandAll();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const level0Headers = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta?.isGroup && meta.level === 0;
            });
            expect(level0Headers).toHaveLength(2);

            const level1Headers = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta?.isGroup && meta.level === 1;
            });
            expect(level1Headers).toHaveLength(3);
        });

        it('does not merge a number value with its string-lookalike into the same group', async () => {
            const data = [
                { id: '1', code: 1 },
                { id: '2', code: '1' }
            ];
            const { fixture, grid, directive } = await setup(data);
            directive.groupCols.set(['code']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            const headers = grid.mock.nodes.filter((n) => isGroupHeader(n.data));
            expect(headers).toHaveLength(2);
            expect(new Set(headers.map((h) => getMeta(h.data)!.path)).size).toBe(2);
            expect(headers.every((h) => getMeta(h.data)!.key === '1')).toBe(true);
        });

        it('does not merge null and undefined values into the same group', async () => {
            const data = [{ id: '1', code: null }, { id: '2' }];
            const { fixture, grid, directive } = await setup(data);
            directive.groupCols.set(['code']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            const headers = grid.mock.nodes.filter((n) => isGroupHeader(n.data));
            expect(headers).toHaveLength(2);
            expect(new Set(headers.map((h) => getMeta(h.data)!.path)).size).toBe(2);
        });
    });

    describe('initialGroupCols input', () => {
        @Component({
            selector: 'test-initial-group-cols',
            standalone: true,
            template: `
                <ag-grid-angular
                    kbqAgGridRowGroup
                    [kbqAgGridRowGroupRowData]="data"
                    [kbqAgGridRowGroupRowId]="testRowId"
                    [kbqAgGridRowGroupCols]="['country']"
                />
            `,
            imports: [TestAgGridAngularStub, KbqAgGridRowGroup]
        })
        class TestInitialGroupCols {
            readonly data = DATA;
            readonly grid = viewChild.required(TestAgGridAngularStub);
            readonly directive = viewChild.required(KbqAgGridRowGroup);
            protected readonly testRowId = testRowId;
        }

        // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
        const setupInitial = async () => {
            const { fixture } = await render(TestInitialGroupCols);
            fixture.componentInstance.grid().emitGridReady();
            await waitFor(() => {
                expect(fixture.componentInstance.grid().mock.setGridOption).toHaveBeenCalledWith(
                    'rowData',
                    expect.any(Array)
                );
            });
            return fixture.componentInstance;
        };

        it('applies groupCols on gridReady', async () => {
            const { directive, grid } = await setupInitial();
            expect(directive().groupCols()).toContain('country');
            expect(grid().mock.nodes.some((n) => isGroupHeader(n.data))).toBe(true);
        });

        it('groups are collapsed by default', async () => {
            const { directive, grid } = await setupInitial();
            expect(directive().collapsedPaths().size).toBeGreaterThan(0);
            expect(grid().mock.nodes.every((n) => isGroupHeader(n.data))).toBe(true);
        });

        it('groups are collapsed even when data arrives after gridReady', async () => {
            @Component({
                selector: 'test-initial-group-cols-late-data',
                standalone: true,
                template: `
                    <ag-grid-angular
                        kbqAgGridRowGroup
                        [kbqAgGridRowGroupRowData]="rowData()"
                        [kbqAgGridRowGroupRowId]="testRowId"
                        [kbqAgGridRowGroupCols]="['country']"
                    />
                `,
                imports: [TestAgGridAngularStub, KbqAgGridRowGroup]
            })
            class TestInitialGroupColsLateData {
                readonly rowData = signal<Record<string, unknown>[]>([]);
                readonly grid = viewChild.required(TestAgGridAngularStub);
                readonly directive = viewChild.required(KbqAgGridRowGroup);
                protected readonly testRowId = testRowId;
            }

            const { fixture } = await render(TestInitialGroupColsLateData);
            fixture.componentInstance.grid().emitGridReady();

            await Promise.resolve();

            fixture.componentInstance.rowData.set(DATA);
            fixture.detectChanges();

            await waitFor(() => {
                expect(fixture.componentInstance.directive().collapsedPaths().size).toBeGreaterThan(0);
                expect(fixture.componentInstance.grid().mock.nodes.every((n) => isGroupHeader(n.data))).toBe(true);
            });
        });
    });

    describe('groupCols management', () => {
        it('setting groupCols via model adds a field to grouping', async () => {
            const { directive } = await setup(DATA);
            directive.groupCols.update((cols) => [...cols, 'country']);
            expect(directive.groupCols()).toContain('country');
        });

        it('removing a field via groupCols model removes it from grouping', async () => {
            const { directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            directive.groupCols.update((cols) => cols.filter((c) => c !== 'country'));
            expect(directive.groupCols()).not.toContain('country');
        });

        it('moveGroupColumn reorders the fields', async () => {
            const { directive } = await setup(DATA);
            directive.groupCols.set(['country', 'sport']);
            directive.moveGroupColumn(0, 1);
            expect(directive.groupCols()).toEqual(['sport', 'country']);
        });

        it('changing groupCols collapses all top-level groups', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            fixture.detectChanges();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            directive.expandAll();
            fixture.detectChanges();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            directive.groupCols.update((cols) => [...cols, 'sport']);
            fixture.detectChanges();

            await waitFor(() => {
                expect(directive.collapsedPaths().size).toBeGreaterThan(0);
                expect(grid.mock.nodes.every((n) => isGroupHeader(n.data))).toBe(true);
            });
        });

        it('rebuilds the grid exactly once when the grouping structure changes, not twice', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            fixture.detectChanges();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            grid.mock.setGridOption.mockClear();

            directive.groupCols.set(['sport']);
            fixture.detectChanges();
            await waitForNodes(grid, fixture, (nodes) => nodes.length === 3);

            const rowDataCalls = grid.mock.setGridOption.mock.calls.filter(([key]) => key === 'rowData');
            expect(rowDataCalls).toHaveLength(1);
        });

        it('clearGroupColumns empties groupCols and collapsedPaths', async () => {
            const { directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            directive.toggleCollapse(groupPath('USA'));
            directive.clearGroupColumns();
            expect(directive.groupCols()).toHaveLength(0);
            expect(directive.collapsedPaths().size).toBe(0);
        });
    });

    describe('column definitions', () => {
        it('prepends the group column to columnDefs when groupCols becomes non-empty', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.update((cols) => [...cols, 'country']);
            fixture.detectChanges();

            await waitFor(() => {
                expect(grid.mock.setGridOption).toHaveBeenCalledWith('columnDefs', expect.any(Array));
            });

            expect((grid.mock.colDefs[0] as ColDef).colId).toBe('KbqAgGridRowGroup');
        });

        it('restores original columnDefs when groupCols becomes empty', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.update((cols) => [...cols, 'country']);
            fixture.detectChanges();
            await waitFor(() => {
                expect(grid.mock.setGridOption).toHaveBeenCalledWith('columnDefs', expect.any(Array));
            });

            directive.clearGroupColumns();
            fixture.detectChanges();

            await waitFor(() => {
                expect(grid.mock.colDefs.every((c) => (c as ColDef).colId !== 'KbqAgGridRowGroup')).toBe(true);
            });

            expect(grid.mock.colDefs).toHaveLength(INITIAL_COL_DEFS.length);
        });

        it('the group column is sortable with a no-op comparator — AG never reorders rowData itself', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.update((cols) => [...cols, 'country']);
            fixture.detectChanges();
            await waitFor(() => {
                expect(grid.mock.setGridOption).toHaveBeenCalledWith('columnDefs', expect.any(Array));
            });

            const groupColDef = grid.mock.colDefs[0] as ColDef;
            expect(groupColDef.sortable).toBe(true);
            expect(callComparator(groupColDef)).toBe(0);
        });

        it('merges its own selectionColumnDef onto an existing one instead of replacing it', async () => {
            const { fixture } = await render(TestRowGroupGrid);
            fixture.componentInstance.rowData.set(DATA);
            const grid = fixture.componentInstance.grid();

            grid.mock.setGridOption('selectionColumnDef', { width: 36 });

            grid.emitGridReady();
            await waitFor(() => {
                expect(grid.mock.setGridOption).toHaveBeenCalledWith('rowData', expect.any(Array));
            });

            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
            const selectionColumnDef = grid.mock.getGridOption('selectionColumnDef') as {
                width?: number;
                headerComponent?: unknown;
            };
            expect(selectionColumnDef.width).toBe(36);
            expect(selectionColumnDef.headerComponent).toBeDefined();
        });
    });

    describe('custom cell content', () => {
        // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
        const setupCellContent = async () => {
            const { fixture } = await render(TestRowGroupCellContentHost);
            fixture.componentInstance.rowData.set(DATA);
            const grid = fixture.componentInstance.grid();
            grid.emitGridReady();
            await waitFor(() => {
                expect(grid.mock.setGridOption).toHaveBeenCalledWith('rowData', expect.any(Array));
            });
            return { fixture, grid, directive: fixture.componentInstance.directive() };
        };

        it('reflects the bound kbqAgGridRowGroupCellContent value on the directive', async () => {
            const { fixture, directive } = await setupCellContent();
            expect(directive.cellContent()).toBeUndefined();

            fixture.componentInstance.cellContent.set(TestGroupCellContent);
            fixture.detectChanges();

            expect(directive.cellContent()).toBe(TestGroupCellContent);
        });

        it('redraws only group header rows when cellContent changes while already grouped', async () => {
            const { fixture, grid, directive } = await setupCellContent();
            directive.groupCols.set(['country']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            grid.mock.redrawRows.mockClear();

            fixture.componentInstance.cellContent.set(TestGroupCellContent);
            fixture.detectChanges();

            await waitFor(() => {
                expect(grid.mock.redrawRows).toHaveBeenCalled();
            });
            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
            const [{ rowNodes }] = grid.mock.redrawRows.mock.calls.at(-1) as [{ rowNodes: MockNode[] }];
            expect(rowNodes.length).toBeGreaterThan(0);
            expect(rowNodes.every((node) => isGroupHeader(node.data))).toBe(true);
        });

        it('does not redraw when cellContent changes while ungrouped (no group rows exist)', async () => {
            const { fixture, grid } = await setupCellContent();
            grid.mock.redrawRows.mockClear();

            fixture.componentInstance.cellContent.set(TestGroupCellContent);
            fixture.detectChanges();
            await Promise.resolve();

            expect(grid.mock.redrawRows).not.toHaveBeenCalled();
        });
    });

    describe('data column visibility while grouped', () => {
        it("hides a field's data column when it becomes an active group field", async () => {
            const { fixture, directive, grid } = await setup(DATA);

            directive.groupCols.set(['country']);
            fixture.detectChanges();

            await waitFor(() => {
                expect(grid.mock.setColumnsVisible).toHaveBeenCalledWith(['country'], false);
            });
        });

        it('shows the data column again once its field is removed from groupCols', async () => {
            const { fixture, directive, grid } = await setup(DATA);
            directive.groupCols.set(['country']);
            fixture.detectChanges();
            await waitFor(() => {
                expect(grid.mock.setColumnsVisible).toHaveBeenCalledWith(['country'], false);
            });

            directive.groupCols.set([]);
            fixture.detectChanges();

            await waitFor(() => {
                expect(grid.mock.setColumnsVisible).toHaveBeenCalledWith(['country'], true);
            });
        });

        it('hides a newly added group field without re-toggling an already-hidden one', async () => {
            const { fixture, directive, grid } = await setup(DATA);
            directive.groupCols.set(['country']);
            fixture.detectChanges();
            await waitFor(() => {
                expect(grid.mock.setColumnsVisible).toHaveBeenCalledWith(['country'], false);
            });
            grid.mock.setColumnsVisible.mockClear();

            directive.groupCols.set(['country', 'sport']);
            fixture.detectChanges();

            await waitFor(() => {
                expect(grid.mock.setColumnsVisible).toHaveBeenCalledWith(['sport'], false);
            });
            expect(grid.mock.setColumnsVisible).not.toHaveBeenCalledWith(
                expect.arrayContaining(['country']),
                expect.anything()
            );
        });

        it('does not force-show a column already hidden by the consumer before it became a group field', async () => {
            const { fixture, directive, grid } = await setup(DATA);
            grid.mock.setColumnState([{ colId: 'sport', sort: null, hide: true }]);

            directive.groupCols.set(['sport']);
            fixture.detectChanges();
            await waitFor(() => {
                expect(grid.mock.setGridOption).toHaveBeenCalledWith('columnDefs', expect.any(Array));
            });
            expect(grid.mock.setColumnsVisible).not.toHaveBeenCalledWith(['sport'], false);

            directive.clearGroupColumns();
            fixture.detectChanges();

            await waitFor(() => {
                expect(grid.mock.colDefs.every((c) => (c as ColDef).colId !== 'KbqAgGridRowGroup')).toBe(true);
            });
            expect(grid.mock.setColumnsVisible).not.toHaveBeenCalledWith(['sport'], true);
        });

        it('moveGroupColumn does not toggle any column visibility', async () => {
            const { fixture, directive, grid } = await setup(DATA);
            directive.groupCols.set(['country', 'sport']);
            fixture.detectChanges();
            await waitFor(() => expect(grid.mock.setColumnsVisible).toHaveBeenCalled());
            grid.mock.setColumnsVisible.mockClear();
            grid.mock.setGridOption.mockClear();

            directive.moveGroupColumn(0, 1);
            fixture.detectChanges();

            await waitFor(() => {
                expect(grid.mock.setGridOption).toHaveBeenCalledWith('rowData', expect.any(Array));
            });
            expect(grid.mock.setColumnsVisible).not.toHaveBeenCalled();
        });

        it('applies visibility for a group field introduced by an external columnDefs change', async () => {
            const { fixture, directive, grid } = await setup(DATA);
            directive.groupCols.set(['athlete']);
            fixture.detectChanges();
            await waitFor(() => {
                expect(grid.mock.setGridOption).toHaveBeenCalledWith('columnDefs', expect.any(Array));
            });
            grid.mock.setColumnsVisible.mockClear();

            grid.mock.simulateExternalColumnDefsChange([
                { field: 'country' },
                { field: 'sport' },
                { field: 'athlete' }
            ]);

            await waitFor(() => {
                expect(grid.mock.setColumnsVisible).toHaveBeenCalledWith(['athlete'], false);
            });
        });
    });

    describe('external columnDefs changes', () => {
        it('reapplies the Group column on top of an external columnDefs change made while grouping is active', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.update((cols) => [...cols, 'country']);
            fixture.detectChanges();
            await waitFor(() => {
                expect((grid.mock.colDefs[0] as ColDef).colId).toBe('KbqAgGridRowGroup');
            });

            grid.mock.simulateExternalColumnDefsChange([
                { field: 'country' },
                { field: 'sport' },
                { field: 'athlete' }
            ]);

            await waitFor(() => {
                expect((grid.mock.colDefs[0] as ColDef).colId).toBe('KbqAgGridRowGroup');
            });
            const fields = grid.mock.colDefs.slice(1).map((c) => (c as ColDef).field);
            expect(fields).toEqual(['country', 'sport', 'athlete']);
            const athleteColDef = grid.mock.colDefs.find((c): c is ColDef => (c as ColDef).field === 'athlete')!;
            expect(callComparator(athleteColDef)).toBe(0);
        });

        it('resolves sorting for a data column added via an external columnDefs change', async () => {
            const dataWithExtraField = [
                { id: '1', country: 'USA', sport: 'Swimming', athlete: 'Carol' },
                { id: '2', country: 'USA', sport: 'Athletics', athlete: 'Alice' },
                { id: '3', country: 'GBR', sport: 'Cycling', athlete: 'Dave' }
            ];
            const { fixture, grid, directive } = await setup(dataWithExtraField);
            directive.groupCols.set(['country']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.expandAll();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            grid.mock.simulateExternalColumnDefsChange([
                { field: 'country' },
                { field: 'sport' },
                { field: 'athlete' }
            ]);

            grid.mock.setColumnState([{ colId: 'athlete', sort: 'asc' }]);
            grid.emitSortChanged();

            await waitFor(() => {
                const usaLeaves = grid.mock.nodes.filter((n) => {
                    const meta = getMeta(n.data);
                    return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
                });
                expect(usaLeaves.map((n) => n.data.athlete)).toEqual(['Alice', 'Carol']);
            });
        });

        it("does not mistake its own columnDefs writes for an external change — grouping toggles don't corrupt the snapshot", async () => {
            const { fixture, grid, directive } = await setup(DATA);

            directive.groupCols.update((cols) => [...cols, 'country']);
            fixture.detectChanges();
            await waitFor(() => {
                expect((grid.mock.colDefs[0] as ColDef).colId).toBe('KbqAgGridRowGroup');
            });

            directive.clearGroupColumns();
            fixture.detectChanges();

            await waitFor(() => {
                expect(grid.mock.colDefs).toEqual(INITIAL_COL_DEFS);
            });
        });
    });

    describe('group column sorting', () => {
        it('sorting ascending orders top-level groups by key', async () => {
            const { grid } = await setupWithGroups();

            grid.mock.setColumnState([{ colId: 'KbqAgGridRowGroup', sort: 'asc' }]);
            grid.emitSortChanged();

            await waitFor(() => {
                const headers = grid.mock.nodes.filter((n) => isGroupHeader(n.data) && getMeta(n.data)!.level === 0);
                expect(headers.map((h) => getMeta(h.data)!.key)).toEqual(['GBR', 'USA']);
            });
        });

        it('sorting descending reverses the order', async () => {
            const { grid } = await setupWithGroups();

            grid.mock.setColumnState([{ colId: 'KbqAgGridRowGroup', sort: 'desc' }]);
            grid.emitSortChanged();

            await waitFor(() => {
                const headers = grid.mock.nodes.filter((n) => isGroupHeader(n.data) && getMeta(n.data)!.level === 0);
                expect(headers.map((h) => getMeta(h.data)!.key)).toEqual(['USA', 'GBR']);
            });
        });

        it('clearing the sort restores the original insertion order', async () => {
            const { grid } = await setupWithGroups();

            grid.mock.setColumnState([{ colId: 'KbqAgGridRowGroup', sort: 'asc' }]);
            grid.emitSortChanged();
            await waitFor(() => {
                const headers = grid.mock.nodes.filter((n) => isGroupHeader(n.data) && getMeta(n.data)!.level === 0);
                expect(headers.map((h) => getMeta(h.data)!.key)).toEqual(['GBR', 'USA']);
            });

            grid.mock.setColumnState([{ colId: 'KbqAgGridRowGroup', sort: null }]);
            grid.emitSortChanged();
            await waitFor(() => {
                const headers = grid.mock.nodes.filter((n) => isGroupHeader(n.data) && getMeta(n.data)!.level === 0);
                expect(headers.map((h) => getMeta(h.data)!.key)).toEqual(['USA', 'GBR']);
            });
        });

        it('sorts group-header siblings independently at every nesting level', async () => {
            const nestedData = [
                { id: '1', country: 'USA', sport: 'Swimming' },
                { id: '2', country: 'USA', sport: 'Athletics' },
                { id: '3', country: 'GBR', sport: 'Cycling' },
                { id: '4', country: 'GBR', sport: 'Athletics' }
            ];
            const { fixture, grid, directive } = await setup(nestedData);
            directive.groupCols.set(['country', 'sport']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.expandAll();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            grid.mock.setColumnState([{ colId: 'KbqAgGridRowGroup', sort: 'asc' }]);
            grid.emitSortChanged();

            await waitFor(() => {
                const sportsUnderGbr = grid.mock.nodes.filter((n) => {
                    const meta = getMeta(n.data);
                    return meta?.isGroup && meta.level === 1 && meta.ancestors.includes(groupPath('GBR'));
                });
                expect(sportsUnderGbr.map((h) => getMeta(h.data)!.key)).toEqual(['Athletics', 'Cycling']);
            });
        });

        it('sorts numeric-looking keys numerically, not lexicographically', async () => {
            const yearData = [
                { id: '1', year: 2 },
                { id: '2', year: 10 },
                { id: '3', year: 9 }
            ];
            const { fixture, grid, directive } = await setup(yearData);
            directive.groupCols.set(['year']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            grid.mock.setColumnState([{ colId: 'KbqAgGridRowGroup', sort: 'asc' }]);
            grid.emitSortChanged();

            await waitFor(() => {
                const headers = grid.mock.nodes.filter((n) => isGroupHeader(n.data));
                expect(headers.map((h) => getMeta(h.data)!.key)).toEqual(['2', '9', '10']);
            });
        });

        it("setGroupColSort applies sort via AG Grid's own column state API, not by writing a signal directly", async () => {
            const { grid, directive } = await setupWithGroups();

            directive.setGroupColSort('asc');

            expect(grid.mock.applyColumnState).toHaveBeenCalledWith({
                state: [{ colId: 'KbqAgGridRowGroup', sort: 'asc' }]
            });
            await waitFor(() => {
                const headers = grid.mock.nodes.filter((n) => isGroupHeader(n.data) && getMeta(n.data)!.level === 0);
                expect(headers.map((h) => getMeta(h.data)!.key)).toEqual(['GBR', 'USA']);
            });
            expect(directive.groupColSort()).toBe('asc');
        });

        it('setGroupColSort(null) clears the sort', async () => {
            const { grid, directive } = await setupWithGroups();
            directive.setGroupColSort('asc');
            await waitFor(() => expect(directive.groupColSort()).toBe('asc'));

            directive.setGroupColSort(null);

            await waitFor(() => {
                expect(directive.groupColSort()).toBeNull();
                const headers = grid.mock.nodes.filter((n) => isGroupHeader(n.data) && getMeta(n.data)!.level === 0);
                expect(headers.map((h) => getMeta(h.data)!.key)).toEqual(['USA', 'GBR']);
            });
        });

        it('setGroupColSort warns and is a no-op when called before the grid is ready', async () => {
            const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
            try {
                const { fixture } = await render(TestRowGroupGrid);
                const directive = fixture.componentInstance.directive();

                directive.setGroupColSort('asc');

                expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('setGroupColSort'));
                expect(directive.groupColSort()).toBeNull();
            } finally {
                warnSpy.mockRestore();
            }
        });
    });

    describe('data column sorting', () => {
        const ATHLETE_COL_DEFS: ColDef[] = [{ field: 'country' }, { field: 'athlete' }, { field: 'year' }];
        const groupedAthleteData = [
            { id: '1', country: 'USA', athlete: 'Carol', year: 2016 },
            { id: '2', country: 'USA', athlete: 'Alice', year: 2008 },
            { id: '3', country: 'USA', athlete: 'Bob', year: 2012 },
            { id: '4', country: 'GBR', athlete: 'Dave', year: 2004 }
        ];

        it('gives every data column a no-op comparator while grouped, and none when ungrouped', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.update((cols) => [...cols, 'country']);
            fixture.detectChanges();
            await waitFor(() => {
                expect(grid.mock.setGridOption).toHaveBeenCalledWith('columnDefs', expect.any(Array));
            });

            const dataColDefs = grid.mock.colDefs.filter(
                (c) => (c as ColDef).colId !== 'KbqAgGridRowGroup'
            ) as ColDef[];
            expect(dataColDefs).toHaveLength(INITIAL_COL_DEFS.length);
            for (const colDef of dataColDefs) {
                expect(callComparator(colDef)).toBe(0);
            }

            directive.clearGroupColumns();
            fixture.detectChanges();
            await waitFor(() => {
                expect(grid.mock.colDefs.every((c) => (c as ColDef).colId !== 'KbqAgGridRowGroup')).toBe(true);
            });
            expect(grid.mock.colDefs.every((c) => (c as ColDef).comparator === undefined)).toBe(true);
        });

        it('applies the no-op comparator to a leaf ColDef nested under a ColGroupDef', async () => {
            testColDefs = [{ field: 'country' }, { headerName: 'Stats', children: [{ field: 'athlete' }] }];
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.update((cols) => [...cols, 'country']);
            fixture.detectChanges();
            await waitFor(() => {
                expect(grid.mock.setGridOption).toHaveBeenCalledWith('columnDefs', expect.any(Array));
            });

            const statsGroup = grid.mock.colDefs.find((c): c is ColGroupDef => 'children' in c)!;
            const nestedAthlete = statsGroup.children[0] as ColDef;
            expect(callComparator(nestedAthlete)).toBe(0);
        });

        it('sorting a data column reorders leaf rows within a group without scattering group headers', async () => {
            testColDefs = ATHLETE_COL_DEFS;
            const { fixture, grid, directive } = await setup(groupedAthleteData);
            directive.groupCols.set(['country']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.expandAll();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const headersBefore = grid.mock.nodes.filter((n) => isGroupHeader(n.data));
            expect(headersBefore.map((h) => getMeta(h.data)!.key)).toEqual(['USA', 'GBR']);

            grid.mock.setColumnState([{ colId: 'athlete', sort: 'asc' }]);
            grid.emitSortChanged();

            await waitFor(() => {
                const headersAfter = grid.mock.nodes.filter((n) => isGroupHeader(n.data));
                expect(headersAfter.map((h) => getMeta(h.data)!.key)).toEqual(['USA', 'GBR']);

                const usaLeaves = grid.mock.nodes.filter((n) => {
                    const meta = getMeta(n.data);
                    return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
                });
                expect(usaLeaves.map((n) => n.data.athlete)).toEqual(['Alice', 'Bob', 'Carol']);
            });
        });

        it('sorts a numeric leaf field numerically, not lexicographically', async () => {
            testColDefs = ATHLETE_COL_DEFS;
            const numericLeafData = [
                { id: '1', country: 'USA', athlete: 'A', year: 2 },
                { id: '2', country: 'USA', athlete: 'B', year: 10 },
                { id: '3', country: 'USA', athlete: 'C', year: 9 }
            ];
            const { fixture, grid, directive } = await setup(numericLeafData);
            directive.groupCols.set(['country']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.expandAll();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            grid.mock.setColumnState([{ colId: 'year', sort: 'asc' }]);
            grid.emitSortChanged();

            await waitFor(() => {
                const leaves = grid.mock.nodes.filter((n) => !isGroupHeader(n.data) && getMeta(n.data) !== undefined);
                expect(leaves.map((n) => n.data.year)).toEqual([2, 9, 10]);
            });
        });

        it('activating a data column sort clears the active group column sort', async () => {
            const { grid, directive } = await setupWithGroups();
            directive.setGroupColSort('asc');
            await waitFor(() => expect(directive.groupColSort()).toBe('asc'));

            grid.mock.setColumnState([
                { colId: 'KbqAgGridRowGroup', sort: null },
                { colId: 'country', sort: 'asc' }
            ]);
            grid.emitSortChanged();

            await waitFor(() => {
                expect(directive.groupColSort()).toBeNull();
            });
        });

        it('picks the sortIndex-lowest column as primary when multiple entries carry a non-null sort', async () => {
            const { directive, grid } = await setupWithGroups();

            grid.mock.setColumnState([
                { colId: 'country', sort: 'asc', sortIndex: 1 },
                { colId: 'KbqAgGridRowGroup', sort: 'asc', sortIndex: 0 }
            ]);
            grid.emitSortChanged();

            await waitFor(() => {
                expect(directive.groupColSort()).toBe('asc');
            });
        });

        it('clearing a data column sort restores the original leaf insertion order', async () => {
            testColDefs = ATHLETE_COL_DEFS;
            const { fixture, grid, directive } = await setup(groupedAthleteData);
            directive.groupCols.set(['country']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.expandAll();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const usaAthletes = (): unknown[] =>
                grid.mock.nodes
                    .filter((n) => {
                        const meta = getMeta(n.data);
                        return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
                    })
                    .map((n) => n.data.athlete);

            grid.mock.setColumnState([{ colId: 'athlete', sort: 'asc' }]);
            grid.emitSortChanged();
            await waitFor(() => {
                expect(usaAthletes()).toEqual(['Alice', 'Bob', 'Carol']);
            });

            grid.mock.setColumnState([{ colId: 'athlete', sort: null }]);
            grid.emitSortChanged();
            await waitFor(() => {
                expect(usaAthletes()).toEqual(['Carol', 'Alice', 'Bob']);
            });
        });
    });

    describe('collapse and expand', () => {
        it('isCollapsed returns true for a collapsed path', async () => {
            const { directive } = await setup(DATA);
            directive.toggleCollapse(groupPath('USA'));
            expect(directive.isCollapsed(groupPath('USA'))).toBe(true);
        });

        it('isCollapsed returns false for a path not in collapsedPaths', async () => {
            const { directive } = await setup(DATA);
            directive.toggleCollapse(groupPath('GBR'));
            expect(directive.isCollapsed(groupPath('USA'))).toBe(false);
        });

        it('expandAll clears all collapsed paths', async () => {
            const { directive } = await setup(DATA);
            directive.toggleCollapse(groupPath('USA'));
            directive.toggleCollapse(groupPath('GBR'));
            directive.expandAll();
            expect(directive.collapsedPaths().size).toBe(0);
        });

        it('collapseAll adds top-level group paths to collapsedPaths', async () => {
            const { directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            directive.collapseAll();
            expect(directive.collapsedPaths().has(groupPath('USA'))).toBe(true);
            expect(directive.collapsedPaths().has(groupPath('GBR'))).toBe(true);
        });

        it('toggleCollapse collapses an expanded group', async () => {
            const { directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            directive.toggleCollapse(groupPath('USA'));
            expect(directive.isCollapsed(groupPath('USA'))).toBe(true);
        });

        it('toggleCollapse expands a collapsed group', async () => {
            const { directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            directive.toggleCollapse(groupPath('USA'));
            directive.toggleCollapse(groupPath('USA'));
            expect(directive.isCollapsed(groupPath('USA'))).toBe(false);
        });

        it('toggleCollapse on expand starts immediate sub-groups in collapsed state', async () => {
            const nestedData = [
                { id: '1', country: 'USA', sport: 'Swimming' },
                { id: '2', country: 'USA', sport: 'Athletics' }
            ];
            const { directive } = await setup(nestedData);
            directive.groupCols.set(['country', 'sport']);
            directive.toggleCollapse(groupPath('USA'));
            directive.toggleCollapse(groupPath('USA'));
            expect(directive.isCollapsed(groupPath('USA', 'Swimming'))).toBe(true);
            expect(directive.isCollapsed(groupPath('USA', 'Athletics'))).toBe(true);
        });

        it('setExpanded(groupPath, false) collapses the group', async () => {
            const { directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            directive.setExpanded(['USA'], false);
            expect(directive.isCollapsed(groupPath('USA'))).toBe(true);
        });

        it('setExpanded(groupPath, true) expands the group', async () => {
            const { directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            directive.toggleCollapse(groupPath('USA'));
            directive.setExpanded(['USA'], true);
            expect(directive.isCollapsed(groupPath('USA'))).toBe(false);
        });

        it('setExpanded(groupPath, true) auto-expands every ancestor along a multi-level path', async () => {
            const nestedData = [
                { id: '1', country: 'USA', sport: 'Swimming', year: 2000 },
                { id: '2', country: 'USA', sport: 'Swimming', year: 2004 },
                { id: '3', country: 'USA', sport: 'Athletics', year: 2000 }
            ];
            const { directive } = await setup(nestedData);
            directive.groupCols.set(['country', 'sport', 'year']);
            directive.collapseAll();

            directive.setExpanded(['USA', 'Swimming', 2000], true);

            expect(directive.isCollapsed(groupPath('USA'))).toBe(false);
            expect(directive.isCollapsed(groupPath('USA', 'Swimming'))).toBe(false);
            expect(directive.isCollapsed(groupPath('USA', 'Swimming', 2000))).toBe(false);

            expect(directive.isCollapsed(groupPath('USA', 'Athletics'))).toBe(true);
            expect(directive.isCollapsed(groupPath('USA', 'Swimming', 2004))).toBe(true);
        });

        it('setExpanded(groupPath, false) only collapses the target group, not its ancestors', async () => {
            const nestedData = [
                { id: '1', country: 'USA', sport: 'Swimming', year: 2000 },
                { id: '2', country: 'USA', sport: 'Swimming', year: 2004 }
            ];
            const { directive } = await setup(nestedData);
            directive.groupCols.set(['country', 'sport', 'year']);
            directive.setExpanded(['USA', 'Swimming', 2000], true);

            directive.setExpanded(['USA', 'Swimming'], false);

            expect(directive.isCollapsed(groupPath('USA', 'Swimming'))).toBe(true);
            expect(directive.isCollapsed(groupPath('USA'))).toBe(false);
        });

        it('does not scan grid nodes on a rebuild when nothing is selected', async () => {
            const { grid, directive, fixture } = await setupWithGroups();
            grid.mock.forEachNode.mockClear();
            grid.mock.setGridOption.mockClear();

            directive.toggleCollapse(groupPath('USA'));
            fixture.detectChanges();
            await waitFor(() => {
                expect(grid.mock.setGridOption).toHaveBeenCalledWith('rowData', expect.any(Array));
            });

            expect(grid.mock.forEachNode).not.toHaveBeenCalled();
        });
    });

    describe('groupSelectsChildren', () => {
        it('clicking group checkbox selects all descendant data rows', async () => {
            const { grid, directive } = await setupWithGroups();

            directive.onGroupCheckboxClick(groupPath('USA'));

            const usaChildren = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            expect(usaChildren.length).toBeGreaterThan(0);
            for (const child of usaChildren) {
                expect(child.setSelected).toHaveBeenCalledWith(true, false);
            }
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('checked');
        });

        it('clicking group checkbox again deselects all descendants', async () => {
            const { grid, directive } = await setupWithGroups();

            directive.onGroupCheckboxClick(groupPath('USA'));
            directive.onGroupCheckboxClick(groupPath('USA'));

            const usaChildren = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            for (const child of usaChildren) {
                expect(child.setSelected).toHaveBeenLastCalledWith(false, false);
            }
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBeUndefined();
        });

        it('does not swallow a real deselect on a child that was already selected before the group checkbox click', async () => {
            const { grid, directive } = await setupWithGroups();

            const usaChildren = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            expect(usaChildren.length).toBeGreaterThanOrEqual(2);
            const [alreadySelected, ...rest] = usaChildren;

            alreadySelected.setSelected(true);
            grid.emitRowSelected(alreadySelected);
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('indeterminate');

            directive.onGroupCheckboxClick(groupPath('USA'));
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('checked');

            alreadySelected.setSelected(false);
            grid.emitRowSelected(alreadySelected);

            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('indeterminate');
            expect(rest.every((child) => child.isSelected())).toBe(true);
        });

        it('selecting a data row does not propagate to sibling data rows', async () => {
            const { grid, directive, fixture } = await setupWithGroups();
            directive.setExpanded(['USA'], true);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const usaDataRows = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            const [firstDataRow, ...siblingRows] = usaDataRows;
            firstDataRow.setSelected(true);
            grid.emitRowSelected(firstDataRow);

            for (const sibling of siblingRows) {
                expect(sibling.isSelected()).toBe(false);
            }
        });

        it('selecting the only child of a group marks the group as checked', async () => {
            const { grid, directive, fixture } = await setupWithGroups();
            directive.setExpanded(['GBR'], true);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const gbrChild = grid.mock.nodes.find((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('GBR'));
            })!;
            gbrChild.setSelected(true);
            grid.emitRowSelected(gbrChild);

            expect(directive.groupSelectionState().get(groupPath('GBR'))).toBe('checked');
        });

        it('selecting one of multiple children marks the group as indeterminate', async () => {
            const { grid, directive, fixture } = await setupWithGroups();
            directive.setExpanded(['USA'], true);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const [firstDataRow] = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            firstDataRow.setSelected(true);
            grid.emitRowSelected(firstDataRow);

            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('indeterminate');
        });

        it('selecting all children one by one eventually marks the group as checked', async () => {
            const { grid, directive, fixture } = await setupWithGroups();
            directive.setExpanded(['USA'], true);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const usaDataRows = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            expect(usaDataRows.length).toBeGreaterThan(1);

            for (let i = 0; i < usaDataRows.length - 1; i++) {
                usaDataRows[i].setSelected(true);
                grid.emitRowSelected(usaDataRows[i]);
            }
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('indeterminate');

            usaDataRows.at(-1)!.setSelected(true);
            grid.emitRowSelected(usaDataRows.at(-1)!);
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('checked');
        });

        it('deselecting one child from a fully-selected group makes it indeterminate', async () => {
            const { grid, directive, fixture } = await setupWithGroups();
            directive.setExpanded(['USA'], true);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const usaDataRows = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            for (const row of usaDataRows) {
                row.setSelected(true);
                grid.emitRowSelected(row);
            }
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('checked');

            usaDataRows[0].setSelected(false);
            grid.emitRowSelected(usaDataRows[0]);

            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('indeterminate');
        });

        it('deselecting one child keeps all sibling data rows selected', async () => {
            const { grid, directive, fixture } = await setupWithGroups();
            directive.setExpanded(['USA'], true);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const usaDataRows = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            expect(usaDataRows.length).toBeGreaterThanOrEqual(2);

            for (const row of usaDataRows) {
                row.setSelected(true);
                grid.emitRowSelected(row);
            }

            usaDataRows[0].setSelected(false);
            grid.emitRowSelected(usaDataRows[0]);

            for (const sibling of usaDataRows.slice(1)) {
                expect(sibling.isSelected()).toBe(true);
            }
        });

        it('bottom-up recalculation works recursively through N levels', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.set(['country', 'sport']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.expandAll();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const gbrCyclingDataRow = grid.mock.nodes.find((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && n.data.country === 'GBR';
            })!;
            gbrCyclingDataRow.setSelected(true);
            grid.emitRowSelected(gbrCyclingDataRow);

            expect(directive.groupSelectionState().get(groupPath('GBR', 'Cycling'))).toBe('checked');
            expect(directive.groupSelectionState().get(groupPath('GBR'))).toBe('checked');
        });

        it('deselecting one child propagates up through all ancestor levels', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.set(['country', 'sport']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.expandAll();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const dataRows = grid.mock.nodes.filter((n) => !isGroupHeader(n.data));
            for (const node of dataRows) {
                node.setSelected(true);
                grid.emitRowSelected(node);
            }
            expect(directive.groupSelectionState().get(groupPath('GBR'))).toBe('checked');

            const gbrCyclingDataRow = grid.mock.nodes.find((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && n.data.country === 'GBR';
            })!;
            gbrCyclingDataRow.setSelected(false);
            grid.emitRowSelected(gbrCyclingDataRow);

            expect(directive.groupSelectionState().get(groupPath('GBR', 'Cycling'))).toBeUndefined();
            expect(directive.groupSelectionState().get(groupPath('GBR'))).toBeUndefined();
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('checked');
        });

        it('each descendant is selected exactly once when group checkbox is clicked', async () => {
            const { grid, directive } = await setupWithGroups();

            directive.onGroupCheckboxClick(groupPath('USA'));

            const usaChildren = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            for (const child of usaChildren) {
                expect(child.setSelected).toHaveBeenCalledTimes(1);
            }
        });
    });

    describe('selection restore on rowData change', () => {
        it('preserves group selection state and re-selects children after rowData is replaced on expand', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.update((cols) => [...cols, 'country']);
            fixture.detectChanges();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            directive.onGroupCheckboxClick(groupPath('USA'));

            directive.toggleCollapse(groupPath('USA'));
            fixture.detectChanges();

            await waitFor(() => {
                const usaChildren = grid.mock.nodes.filter((n) => {
                    const meta = getMeta(n.data);
                    return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
                });
                expect(usaChildren.length).toBeGreaterThan(0);
                for (const child of usaChildren) {
                    expect(child.setSelected).toHaveBeenCalledWith(true, false);
                }
                expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('checked');
            });
        });

        it('auto-selects children of a restored group after expand', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.update((cols) => [...cols, 'country']);
            fixture.detectChanges();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.collapseAll();
            fixture.detectChanges();
            await waitForNodes(grid, fixture, (nodes) => nodes.every((n) => isGroupHeader(n.data)));

            directive.onGroupCheckboxClick(groupPath('USA'));

            directive.toggleCollapse(groupPath('USA'));
            fixture.detectChanges();

            await waitFor(() => {
                const usaChildren = grid.mock.nodes.filter((n) => {
                    const meta = getMeta(n.data);
                    return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
                });
                expect(usaChildren.length).toBeGreaterThan(0);
                for (const child of usaChildren) {
                    expect(child.setSelected).toHaveBeenCalledWith(true, false);
                }
            });
        });

        it('adding a group column while a flat row is selected does not throw', async () => {
            const { fixture, grid, directive } = await setup(DATA);

            const [flatNode] = grid.mock.nodes;
            expect(getMeta(flatNode.data)).toBeUndefined();
            flatNode.setSelected(true);

            directive.groupCols.update((cols) => [...cols, 'country']);
            fixture.detectChanges();

            await waitFor(() => {
                expect(grid.mock.nodes.some((n) => isGroupHeader(n.data))).toBe(true);
            });
        });

        it('rowSelected events fired after programmatic restoration are suppressed', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.update((cols) => [...cols, 'country']);
            fixture.detectChanges();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.collapseAll();
            fixture.detectChanges();
            await waitForNodes(grid, fixture, (nodes) => nodes.every((n) => isGroupHeader(n.data)));

            directive.onGroupCheckboxClick(groupPath('USA'));

            directive.toggleCollapse(groupPath('USA'));
            fixture.detectChanges();

            await waitFor(() => {
                expect(grid.mock.nodes.some((n) => !isGroupHeader(n.data) && n.isSelected())).toBe(true);
            });

            const usaChildren = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });

            grid.emitRowSelected(usaChildren[0]);

            for (const child of usaChildren) {
                expect(child.setSelected).toHaveBeenCalledTimes(1);
            }
        });

        it('preserves a partial (indeterminate) selection across collapsing and re-expanding the group', async () => {
            const { fixture, grid, directive } = await setup(DATA);
            directive.groupCols.set(['country']);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.expandAll();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const usaDataRows = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            expect(usaDataRows.length).toBeGreaterThanOrEqual(2);
            usaDataRows[0].setSelected(true);
            grid.emitRowSelected(usaDataRows[0]);
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('indeterminate');

            directive.toggleCollapse(groupPath('USA'));
            fixture.detectChanges();
            await waitForNodes(grid, fixture, (nodes) =>
                nodes.every((n) => {
                    const meta = getMeta(n.data);
                    return !meta || meta.isGroup || !meta.ancestors.includes(groupPath('USA'));
                })
            );
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('indeterminate');

            directive.toggleCollapse(groupPath('USA'));
            fixture.detectChanges();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const restoredUsaDataRows = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            const selectedRows = restoredUsaDataRows.filter((n) => n.isSelected());
            expect(selectedRows).toHaveLength(1);
            expect(selectedRows[0].data.id).toBe(usaDataRows[0].data.id);
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('indeterminate');
        });
    });

    describe('select-all header checkbox', () => {
        it('overallSelectionState is unchecked when nothing is selected', async () => {
            const { directive } = await setup(DATA);
            expect(directive.overallSelectionState()).toBe('unchecked');
        });

        it('onSelectAllCheckboxClick selects every row across the whole dataset, even collapsed ones', async () => {
            const { grid, directive, fixture } = await setupWithGroups();
            directive.toggleCollapse(groupPath('USA'));

            directive.onSelectAllCheckboxClick();

            expect(directive.overallSelectionState()).toBe('checked');

            directive.toggleCollapse(groupPath('USA'));
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));
            const usaDataRows = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            expect(usaDataRows.length).toBeGreaterThan(0);
            for (const row of usaDataRows) {
                expect(row.isSelected()).toBe(true);
            }
        });

        it('onSelectAllCheckboxClick called again deselects every row', async () => {
            const { grid, directive } = await setupWithGroups();

            directive.onSelectAllCheckboxClick();
            expect(directive.overallSelectionState()).toBe('checked');

            directive.onSelectAllCheckboxClick();
            expect(directive.overallSelectionState()).toBe('unchecked');
            expect(grid.mock.nodes.every((n) => !n.isSelected())).toBe(true);
        });

        it('selecting one row marks overallSelectionState as indeterminate', async () => {
            const { grid, directive, fixture } = await setupWithGroups();
            directive.setExpanded(['USA'], true);
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const [firstDataRow] = grid.mock.nodes.filter((n) => !isGroupHeader(n.data));
            firstDataRow.setSelected(true);
            grid.emitRowSelected(firstDataRow);

            expect(directive.overallSelectionState()).toBe('indeterminate');
        });
    });

    describe('rowId validation', () => {
        it('warns when grouping is active without a configured rowId', async () => {
            const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
            try {
                const { directive } = await setup([
                    { country: 'USA', sport: 'Swimming' },
                    { country: 'GBR', sport: 'Cycling' }
                ]);
                directive.groupCols.set(['country']);
                await waitFor(() => {
                    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('kbqAgGridRowGroupRowId'));
                });
            } finally {
                warnSpy.mockRestore();
            }
        });
    });

    describe('rowSelectionChanged output', () => {
        it('emits every selected row across the whole dataset when a group checkbox is clicked, even collapsed ones', async () => {
            const { directive } = await setupWithGroups();
            directive.toggleCollapse(groupPath('USA'));

            const emitSpy = jest.spyOn(directive.rowSelectionChanged, 'emit');
            directive.onGroupCheckboxClick(groupPath('USA'));

            expect(emitSpy).toHaveBeenCalledTimes(1);
            const [[emitted]] = emitSpy.mock.calls;
            expect(emitted.map((row) => String(row.id)).sort()).toEqual(['1', '2']);
        });

        it('reflects deselecting one child against the full selected set, not just visible rows', async () => {
            const { grid, directive } = await setupWithGroups();
            const usaRows = grid.mock.nodes.filter((n) => {
                const meta = getMeta(n.data);
                return meta && !meta.isGroup && meta.ancestors.includes(groupPath('USA'));
            });
            expect(usaRows.length).toBeGreaterThanOrEqual(2);
            for (const row of usaRows) {
                row.setSelected(true);
                grid.emitRowSelected(row);
            }

            const emitSpy = jest.spyOn(directive.rowSelectionChanged, 'emit');
            const [firstUsaRow] = usaRows;
            firstUsaRow.setSelected(false);
            grid.emitRowSelected(firstUsaRow);

            expect(emitSpy).toHaveBeenCalledTimes(1);
            const [[emitted]] = emitSpy.mock.calls;
            expect(emitted).toHaveLength(usaRows.length - 1);
            expect(emitted.some((row) => row.id === firstUsaRow.data.id)).toBe(false);
        });
    });

    describe('setRowSelected', () => {
        it('selects a currently visible row and rolls up into groupSelectionState', async () => {
            const { grid, directive } = await setupWithGroups();

            directive.setRowSelected('1', true);

            const row1 = grid.mock.nodes.find((n) => n.data.id === '1')!;
            expect(row1.isSelected()).toBe(true);
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('indeterminate');
        });

        it('selects a row hidden inside a collapsed group — rollup updates with no AG node for it', async () => {
            const { directive } = await setupWithGroups();
            directive.toggleCollapse(groupPath('USA'));

            directive.setRowSelected('1', true);

            expect(directive.groupSelectionState().get(groupPath('USA'))).toBe('indeterminate');
        });

        it('restores a selection made while hidden once the group is expanded', async () => {
            const { grid, directive, fixture } = await setupWithGroups();
            directive.toggleCollapse(groupPath('USA'));
            directive.setRowSelected('1', true);

            directive.toggleCollapse(groupPath('USA'));
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));

            const row1 = grid.mock.nodes.find((n) => n.data.id === '1')!;
            expect(row1.isSelected()).toBe(true);
        });

        it('setRowSelected(id, false) deselects a row', async () => {
            const { grid, directive } = await setupWithGroups();
            directive.setRowSelected('1', true);

            directive.setRowSelected('1', false);

            const row1 = grid.mock.nodes.find((n) => n.data.id === '1')!;
            expect(row1.isSelected()).toBe(false);
            expect(directive.groupSelectionState().get(groupPath('USA'))).toBeUndefined();
        });

        it('emits rowSelectionChanged with the full selected row set', async () => {
            const { directive } = await setupWithGroups();

            const emitSpy = jest.spyOn(directive.rowSelectionChanged, 'emit');
            directive.setRowSelected('1', true);

            expect(emitSpy).toHaveBeenCalledTimes(1);
            const [[emitted]] = emitSpy.mock.calls;
            expect(emitted.map((row) => String(row.id))).toEqual(['1']);
        });
    });

    describe('collapsed state persistence', () => {
        it('restores collapsed paths from the store on init when groupCols already matches', async () => {
            const storedPaths = [groupPath('USA')];
            const store: KbqAgGridRowGroupCollapsedStateStore = {
                getItem: jest.fn(() => storedPaths),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { directive } = await setupWithState({
                key: 'grid-row-group-state-1',
                store,
                groupCols: ['country']
            });

            await waitFor(() => {
                expect(store.getItem).toHaveBeenCalledWith('grid-row-group-state-1');
                expect(directive.collapsedPaths()).toEqual(new Set(storedPaths));
            });
        });

        it('falls back to the default top-level auto-collapse when the store returns null', async () => {
            const store: KbqAgGridRowGroupCollapsedStateStore = {
                getItem: jest.fn(() => null),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { directive, grid, fixture } = await setupWithState({
                key: 'grid-row-group-state-2',
                store,
                groupCols: ['country']
            });

            await waitFor(() => expect(store.getItem).toHaveBeenCalledWith('grid-row-group-state-2'));
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            expect(directive.collapsedPaths()).toEqual(new Set([groupPath('USA'), groupPath('GBR')]));
        });

        it('a restored path is inert once groupCols no longer matches what it was saved under', async () => {
            const storedPaths = [groupPath('USA')];
            const store: KbqAgGridRowGroupCollapsedStateStore = {
                getItem: jest.fn(() => storedPaths),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { directive, grid } = await setupWithState({ key: 'grid-row-group-state-x', store });

            await waitFor(() => {
                expect(store.getItem).toHaveBeenCalled();
                expect(directive.collapsedPaths()).toEqual(new Set(storedPaths));
            });
            expect(grid.mock.nodes.every((n) => !isGroupHeader(n.data))).toBe(true);
        });

        it('saves collapsedPaths to the store when a group is toggled', async () => {
            const store: KbqAgGridRowGroupCollapsedStateStore = {
                getItem: jest.fn(() => null),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { directive, grid, fixture } = await setupWithState({
                key: 'grid-row-group-state-3',
                store,
                groupCols: ['country']
            });
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));
            directive.expandAll();

            directive.toggleCollapse(groupPath('USA'));

            await waitFor(() => {
                expect(store.setItem).toHaveBeenCalledWith('grid-row-group-state-3', [groupPath('USA')]);
            });
        });

        it('persists an empty array when everything is expanded, rather than removing the item', async () => {
            const store: KbqAgGridRowGroupCollapsedStateStore = {
                getItem: jest.fn(() => null),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { directive, grid, fixture } = await setupWithState({
                key: 'grid-row-group-state-4',
                store,
                groupCols: ['country']
            });
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            directive.expandAll();

            await waitFor(() => {
                expect(store.setItem).toHaveBeenCalledWith('grid-row-group-state-4', []);
            });
            expect(store.removeItem).not.toHaveBeenCalled();
        });

        it('does not persist while ungrouped', async () => {
            const store: KbqAgGridRowGroupCollapsedStateStore = {
                getItem: jest.fn(() => null),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            await setupWithState({ key: 'grid-row-group-state-5', store });

            await waitFor(() => expect(store.getItem).toHaveBeenCalled());
            expect(store.setItem).not.toHaveBeenCalled();
        });

        it('clearGroupColumns removes the stored state', async () => {
            const store: KbqAgGridRowGroupCollapsedStateStore = {
                getItem: jest.fn(() => null),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { directive, grid, fixture } = await setupWithState({
                key: 'grid-row-group-state-6',
                store,
                groupCols: ['country']
            });
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            directive.clearGroupColumns();

            expect(store.removeItem).toHaveBeenCalledWith('grid-row-group-state-6');
        });

        it('supports async store methods', async () => {
            const storedPaths = [groupPath('USA')];
            const store: KbqAgGridRowGroupCollapsedStateStore = {
                // eslint-disable-next-line @typescript-eslint/promise-function-async
                getItem: jest.fn(() => Promise.resolve(storedPaths)),
                // eslint-disable-next-line @typescript-eslint/promise-function-async
                setItem: jest.fn(() => Promise.resolve(undefined)),
                // eslint-disable-next-line @typescript-eslint/promise-function-async
                removeItem: jest.fn(() => Promise.resolve(undefined))
            };

            const { directive } = await setupWithState({
                key: 'grid-row-group-state-7',
                store,
                groupCols: ['country']
            });

            await waitFor(() => {
                expect(directive.collapsedPaths()).toEqual(new Set(storedPaths));
            });
        });
    });

    describe('selection persistence', () => {
        const noopStateStore: KbqAgGridRowGroupCollapsedStateStore = {
            getItem: () => null,
            setItem: () => undefined,
            removeItem: () => undefined
        };

        it('restores selected row ids from the store on init, including native node selection', async () => {
            const selectionStore: KbqAgGridRowGroupSelectionStateStore = {
                getItem: jest.fn(() => ['1']),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { directive, grid, fixture } = await setupWithState({
                key: 'grid-row-group-selection-1',
                store: noopStateStore,
                selectionKey: 'grid-row-group-selection-1-sel',
                selectionStore,
                groupCols: ['country']
            });
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            expect(selectionStore.getItem).toHaveBeenCalledWith('grid-row-group-selection-1-sel');
            expect(directive.overallSelectionState()).toBe('indeterminate');

            directive.expandAll();
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => !isGroupHeader(n.data)));
            const row1 = grid.mock.nodes.find((n) => n.data.id === '1')!;
            expect(row1.isSelected()).toBe(true);
        });

        it('saves selectedRowIds to the store when setRowSelected is called', async () => {
            const selectionStore: KbqAgGridRowGroupSelectionStateStore = {
                getItem: jest.fn(() => null),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { directive } = await setupWithState({
                key: 'grid-row-group-selection-2',
                store: noopStateStore,
                selectionKey: 'grid-row-group-selection-2-sel',
                selectionStore
            });
            await waitFor(() => expect(selectionStore.getItem).toHaveBeenCalled());

            directive.setRowSelected('1', true);

            await waitFor(() => {
                expect(selectionStore.setItem).toHaveBeenCalledWith('grid-row-group-selection-2-sel', ['1']);
            });
        });

        it('removes stored selection once everything is deselected', async () => {
            const selectionStore: KbqAgGridRowGroupSelectionStateStore = {
                getItem: jest.fn(() => null),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { directive } = await setupWithState({
                key: 'grid-row-group-selection-3',
                store: noopStateStore,
                selectionKey: 'grid-row-group-selection-3-sel',
                selectionStore
            });
            await waitFor(() => expect(selectionStore.getItem).toHaveBeenCalled());

            directive.setRowSelected('1', true);
            await waitFor(() => expect(selectionStore.setItem).toHaveBeenCalled());

            directive.setRowSelected('1', false);

            await waitFor(() => {
                expect(selectionStore.removeItem).toHaveBeenCalledWith('grid-row-group-selection-3-sel');
            });
        });

        it('does not persist selection when no [kbqAgGridRowGroupSelectionState] key is bound', async () => {
            const selectionStore: KbqAgGridRowGroupSelectionStateStore = {
                getItem: jest.fn(() => null),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { directive } = await setupWithState({
                key: 'grid-row-group-selection-6',
                store: noopStateStore,
                selectionStore
            });

            directive.setRowSelected('1', true);

            expect(selectionStore.getItem).not.toHaveBeenCalled();
            expect(selectionStore.setItem).not.toHaveBeenCalled();
        });

        it('clearGroupColumns does not clear the persisted selection — selection is independent of grouping', async () => {
            const selectionStore: KbqAgGridRowGroupSelectionStateStore = {
                getItem: jest.fn(() => null),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { directive, grid, fixture } = await setupWithState({
                key: 'grid-row-group-selection-4',
                store: noopStateStore,
                selectionKey: 'grid-row-group-selection-4-sel',
                selectionStore,
                groupCols: ['country']
            });
            await waitForNodes(grid, fixture, (nodes) => nodes.some((n) => isGroupHeader(n.data)));

            directive.setRowSelected('1', true);
            await waitFor(() =>
                expect(selectionStore.setItem).toHaveBeenCalledWith('grid-row-group-selection-4-sel', ['1'])
            );

            jest.mocked(selectionStore.removeItem).mockClear();

            directive.clearGroupColumns();

            expect(selectionStore.removeItem).not.toHaveBeenCalled();
        });

        it('supports async selection store methods', async () => {
            const selectionStore: KbqAgGridRowGroupSelectionStateStore = {
                // eslint-disable-next-line @typescript-eslint/promise-function-async
                getItem: jest.fn(() => Promise.resolve(['1', '2'])),
                // eslint-disable-next-line @typescript-eslint/promise-function-async
                setItem: jest.fn(() => Promise.resolve(undefined)),
                // eslint-disable-next-line @typescript-eslint/promise-function-async
                removeItem: jest.fn(() => Promise.resolve(undefined))
            };

            const { directive } = await setupWithState({
                key: 'grid-row-group-selection-5',
                store: noopStateStore,
                selectionKey: 'grid-row-group-selection-5-sel',
                selectionStore,
                groupCols: ['country']
            });

            await waitFor(() => {
                expect(directive.overallSelectionState()).toBe('indeterminate');
            });
        });

        it('restores selection even when data arrives after gridReady, and notifies rowSelectionChanged once it does', async () => {
            const selectionStore: KbqAgGridRowGroupSelectionStateStore = {
                getItem: jest.fn(() => ['1']),
                setItem: jest.fn(),
                removeItem: jest.fn()
            };

            const { fixture } = await render(TestRowGroupStateGrid, {
                componentProperties: {
                    collapsedStateKey: 'grid-row-group-selection-late',
                    store: noopStateStore,
                    selectionStateKey: 'grid-row-group-selection-late-sel',
                    selectionStore
                }
            });
            const directive = fixture.componentInstance.directive();
            const emitSpy = jest.spyOn(directive.rowSelectionChanged, 'emit');

            fixture.componentInstance.grid().emitGridReady();

            await waitFor(() => expect(selectionStore.getItem).toHaveBeenCalled());
            expect(emitSpy).not.toHaveBeenCalled();
            expect(selectionStore.removeItem).not.toHaveBeenCalled();

            fixture.componentInstance.rowData.set(DATA);
            fixture.detectChanges();

            await waitFor(() => {
                expect(emitSpy).toHaveBeenCalledTimes(1);
                const [[emitted]] = emitSpy.mock.calls;
                expect(emitted.map((row) => String(row.id))).toEqual(['1']);
            });
        });
    });

    describe('built-in collapsed state stores', () => {
        const navigate = jest.fn();
        const COLLAPSED_STATE_KEY = 'row-group-collapsed-state-key';

        beforeEach(() => {
            navigate.mockClear();
            localStorage.clear();
            window.history.replaceState({}, '', '/');
        });

        afterEach(() => {
            localStorage.clear();
            window.history.replaceState({}, '', '/');
        });

        describe('KbqAgGridRowGroupCollapsedStateLocalStorageStore', () => {
            const makeStore = (): KbqAgGridRowGroupCollapsedStateLocalStorageStore =>
                TestBed.inject(KbqAgGridRowGroupCollapsedStateLocalStorageStore);

            it('writes the collapsed group paths as json', () => {
                makeStore().setItem(COLLAPSED_STATE_KEY, ['a', 'b']);

                expect(localStorage.getItem(COLLAPSED_STATE_KEY)).toBe('["a","b"]');
            });

            it('reads the collapsed group paths back', () => {
                localStorage.setItem(COLLAPSED_STATE_KEY, '["a","b"]');

                expect(makeStore().getItem(COLLAPSED_STATE_KEY)).toEqual(['a', 'b']);
            });

            it('returns null when nothing is stored', () => {
                expect(makeStore().getItem(COLLAPSED_STATE_KEY)).toBeNull();
            });

            it('returns null for a malformed stored value', () => {
                localStorage.setItem(COLLAPSED_STATE_KEY, 'not json');

                expect(makeStore().getItem(COLLAPSED_STATE_KEY)).toBeNull();
            });

            it('removes the stored value', () => {
                localStorage.setItem(COLLAPSED_STATE_KEY, '["a"]');
                makeStore().removeItem(COLLAPSED_STATE_KEY);

                expect(localStorage.getItem(COLLAPSED_STATE_KEY)).toBeNull();
            });
        });

        describe('KbqAgGridRowGroupCollapsedStateQueryParamsStore', () => {
            const makeStore = (): KbqAgGridRowGroupCollapsedStateQueryParamsStore => {
                TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: { navigate } }] });

                return TestBed.inject(KbqAgGridRowGroupCollapsedStateQueryParamsStore);
            };

            it('reads the collapsed group paths from the query string', () => {
                window.history.replaceState({}, '', `/?${COLLAPSED_STATE_KEY}=${encodeURIComponent('["a","b"]')}`);

                expect(makeStore().getItem(COLLAPSED_STATE_KEY)).toEqual(['a', 'b']);
            });

            it('returns null when the query param is absent', () => {
                expect(makeStore().getItem(COLLAPSED_STATE_KEY)).toBeNull();
            });

            it('returns null for a malformed query param', () => {
                window.history.replaceState({}, '', `/?${COLLAPSED_STATE_KEY}=not-json`);

                expect(makeStore().getItem(COLLAPSED_STATE_KEY)).toBeNull();
            });

            it('writes the collapsed group paths into the query string', async () => {
                await makeStore().setItem(COLLAPSED_STATE_KEY, ['a']);

                expect(navigate).toHaveBeenCalledWith([], {
                    queryParams: { [COLLAPSED_STATE_KEY]: '["a"]' },
                    queryParamsHandling: 'merge',
                    replaceUrl: true
                });
            });

            it('drops the query param on remove', async () => {
                await makeStore().removeItem(COLLAPSED_STATE_KEY);

                expect(navigate).toHaveBeenCalledWith([], {
                    queryParams: { [COLLAPSED_STATE_KEY]: null },
                    queryParamsHandling: 'merge',
                    replaceUrl: true
                });
            });
        });

        describe('store injection', () => {
            it('defaults to the localStorage store', () => {
                expect(TestBed.inject(KBQ_AG_GRID_ROW_GROUP_COLLAPSED_STATE_STORE)).toBeInstanceOf(
                    KbqAgGridRowGroupCollapsedStateLocalStorageStore
                );
            });

            it('binds the store class passed to kbqAgGridRowGroupCollapsedStateStoreProvider', () => {
                TestBed.configureTestingModule({
                    providers: [
                        { provide: Router, useValue: { navigate } },
                        kbqAgGridRowGroupCollapsedStateStoreProvider(KbqAgGridRowGroupCollapsedStateQueryParamsStore)
                    ]
                });

                expect(TestBed.inject(KBQ_AG_GRID_ROW_GROUP_COLLAPSED_STATE_STORE)).toBeInstanceOf(
                    KbqAgGridRowGroupCollapsedStateQueryParamsStore
                );
            });

            it('binds the store instance passed to kbqAgGridRowGroupCollapsedStateStoreProvider', () => {
                const store: KbqAgGridRowGroupCollapsedStateStore = {
                    getItem: () => null,
                    setItem: () => undefined,
                    removeItem: () => undefined
                };

                TestBed.configureTestingModule({ providers: [kbqAgGridRowGroupCollapsedStateStoreProvider(store)] });

                expect(TestBed.inject(KBQ_AG_GRID_ROW_GROUP_COLLAPSED_STATE_STORE)).toBe(store);
            });
        });
    });

    describe('built-in selection state stores', () => {
        const navigate = jest.fn();
        const SELECTION_STATE_KEY = 'row-group-selection-state-key';

        beforeEach(() => {
            navigate.mockClear();
            localStorage.clear();
            window.history.replaceState({}, '', '/');
        });

        afterEach(() => {
            localStorage.clear();
            window.history.replaceState({}, '', '/');
        });

        describe('KbqAgGridRowGroupSelectionStateLocalStorageStore', () => {
            const makeStore = (): KbqAgGridRowGroupSelectionStateLocalStorageStore =>
                TestBed.inject(KbqAgGridRowGroupSelectionStateLocalStorageStore);

            it('writes the selected row ids as json', () => {
                makeStore().setItem(SELECTION_STATE_KEY, ['1', '2']);

                expect(localStorage.getItem(SELECTION_STATE_KEY)).toBe('["1","2"]');
            });

            it('reads the selected row ids back', () => {
                localStorage.setItem(SELECTION_STATE_KEY, '["1","2"]');

                expect(makeStore().getItem(SELECTION_STATE_KEY)).toEqual(['1', '2']);
            });

            it('returns null when nothing is stored', () => {
                expect(makeStore().getItem(SELECTION_STATE_KEY)).toBeNull();
            });

            it('returns null for a malformed stored value', () => {
                localStorage.setItem(SELECTION_STATE_KEY, 'not json');

                expect(makeStore().getItem(SELECTION_STATE_KEY)).toBeNull();
            });

            it('removes the stored value', () => {
                localStorage.setItem(SELECTION_STATE_KEY, '["1"]');
                makeStore().removeItem(SELECTION_STATE_KEY);

                expect(localStorage.getItem(SELECTION_STATE_KEY)).toBeNull();
            });
        });

        describe('KbqAgGridRowGroupSelectionStateQueryParamsStore', () => {
            const makeStore = (): KbqAgGridRowGroupSelectionStateQueryParamsStore => {
                TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: { navigate } }] });

                return TestBed.inject(KbqAgGridRowGroupSelectionStateQueryParamsStore);
            };

            it('reads the selected row ids from the query string', () => {
                window.history.replaceState({}, '', `/?${SELECTION_STATE_KEY}=${encodeURIComponent('["1","2"]')}`);

                expect(makeStore().getItem(SELECTION_STATE_KEY)).toEqual(['1', '2']);
            });

            it('returns null when the query param is absent', () => {
                expect(makeStore().getItem(SELECTION_STATE_KEY)).toBeNull();
            });

            it('returns null for a malformed query param', () => {
                window.history.replaceState({}, '', `/?${SELECTION_STATE_KEY}=not-json`);

                expect(makeStore().getItem(SELECTION_STATE_KEY)).toBeNull();
            });

            it('writes the selected row ids into the query string', async () => {
                await makeStore().setItem(SELECTION_STATE_KEY, ['1']);

                expect(navigate).toHaveBeenCalledWith([], {
                    queryParams: { [SELECTION_STATE_KEY]: '["1"]' },
                    queryParamsHandling: 'merge',
                    replaceUrl: true
                });
            });

            it('drops the query param on remove', async () => {
                await makeStore().removeItem(SELECTION_STATE_KEY);

                expect(navigate).toHaveBeenCalledWith([], {
                    queryParams: { [SELECTION_STATE_KEY]: null },
                    queryParamsHandling: 'merge',
                    replaceUrl: true
                });
            });
        });

        describe('store injection', () => {
            it('defaults to the localStorage store', () => {
                expect(TestBed.inject(KBQ_AG_GRID_ROW_GROUP_SELECTION_STATE_STORE)).toBeInstanceOf(
                    KbqAgGridRowGroupSelectionStateLocalStorageStore
                );
            });

            it('binds the store class passed to kbqAgGridRowGroupSelectionStateStoreProvider', () => {
                TestBed.configureTestingModule({
                    providers: [
                        { provide: Router, useValue: { navigate } },
                        kbqAgGridRowGroupSelectionStateStoreProvider(KbqAgGridRowGroupSelectionStateQueryParamsStore)
                    ]
                });

                expect(TestBed.inject(KBQ_AG_GRID_ROW_GROUP_SELECTION_STATE_STORE)).toBeInstanceOf(
                    KbqAgGridRowGroupSelectionStateQueryParamsStore
                );
            });

            it('binds the store instance passed to kbqAgGridRowGroupSelectionStateStoreProvider', () => {
                const store: KbqAgGridRowGroupSelectionStateStore = {
                    getItem: () => null,
                    setItem: () => undefined,
                    removeItem: () => undefined
                };

                TestBed.configureTestingModule({ providers: [kbqAgGridRowGroupSelectionStateStoreProvider(store)] });

                expect(TestBed.inject(KBQ_AG_GRID_ROW_GROUP_SELECTION_STATE_STORE)).toBe(store);
            });
        });
    });
});
