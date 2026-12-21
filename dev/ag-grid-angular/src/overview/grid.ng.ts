import { DOCUMENT } from '@angular/common';
import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    Injectable,
    Injector,
    Renderer2,
    signal,
    viewChild
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import {
    KBQ_AG_GRID_COLUMN_MENU_LABELS_EN,
    KBQ_AG_GRID_COLUMN_STATE_STORE,
    KBQ_AG_GRID_SETTINGS_MENU_LABELS_EN,
    kbqAgGridColumnMenuLabelsProvider,
    KbqAgGridColumnState,
    KbqAgGridColumnStateQueryParamsStore,
    KbqAgGridCopyEvent,
    KbqAgGridFilterState,
    KbqAgGridFilterStateQueryParamsStore,
    kbqAgGridFilterStateStoreProvider,
    kbqAgGridSettingsMenuLabelsProvider,
    KbqAgGridThemeModule
} from '@koobiq/ag-grid-angular-theme';
import { AgGridModule } from 'ag-grid-angular';
import {
    AllCommunityModule,
    CellClickedEvent,
    CellKeyDownEvent,
    ColDef,
    ColumnState,
    DragStartedEvent,
    DragStoppedEvent,
    FirstDataRenderedEvent,
    FullWidthCellKeyDownEvent,
    GetRowIdFunc,
    GridApi,
    GridReadyEvent,
    ModuleRegistry,
    RowDragEvent,
    RowSelectionOptions,
    SelectionChangedEvent
} from 'ag-grid-community';
import { delay, take } from 'rxjs';
import {
    DEV_COPY_FORMAT_OPTIONS,
    DEV_REVIEW_DATE_COLUMN,
    devCopyFormatter,
    devIncidentColumn,
    devInjectEditableIncidents,
    DevRowData
} from '../row-data';
import { DevRowActionsComponent } from './row-actions.ng';
import { DevAgGridStatusBarComponent } from './status-bar.ng';

ModuleRegistry.registerModules([AllCommunityModule]);

enum DevThemeSelector {
    Light = 'kbq-light',
    Dark = 'kbq-dark'
}

// Applying the original layout emits the same save events as a user resizing or moving a column.
@Injectable({ providedIn: 'root' })
class DevColumnStateStore extends KbqAgGridColumnStateQueryParamsStore {
    /** Grid state captured before the URL is applied, including implicit column widths. */
    defaults: ColumnState[] = [];

    /** Keep the default layout out of the URL, including delayed saves triggered by Reset all. */
    override async setItem(key: string, value: ColumnState[]): Promise<void> {
        if (JSON.stringify(value) === JSON.stringify(this.defaults)) {
            if (this.getItem(key)) await this.removeItem(key);
        } else {
            await super.setItem(key, value);
        }
    }
}

@Component({
    standalone: true,
    imports: [AgGridModule, KbqAgGridThemeModule],
    selector: 'dev-overview-grid',
    template: `
        <ag-grid-angular
            data-testid="e2eScreenshotTarget"
            kbqAgGridTheme
            kbqAgGridSettingsMenu
            kbqAgGridColumnState="dev-ag-grid-column-state"
            kbqAgGridFilterState="dev-ag-grid-filter-state"
            [kbqAgGridLoadingOverlay]="options.loading()"
            [kbqAgGridRowActions]="rowActionsComponent"
            [kbqAgGridToNextRowByTab]="options.toNextRowByTab()"
            [kbqAgGridSelectRowsByShiftArrow]="options.selectRowsByShiftArrow()"
            [kbqAgGridSelectRowsByCtrlClick]="options.selectRowsByCtrlClick()"
            [kbqAgGridSelectRowsByShiftClick]="options.selectRowsByShiftClick()"
            [kbqAgGridCopyByCtrlC]="options.copyByCtrlC()"
            [kbqAgGridCopyFormatter]="copyFormatter()"
            [kbqAgGridThemeDisableCellFocusStyles]="options.disableCellFocusStyles()"
            [kbqAgGridStatusBar]="statusBarComponent"
            [columnDefs]="columnDefs()"
            [rowSelection]="rowSelection()"
            [defaultColDef]="defaultColDef()"
            [rowData]="rowData()"
            [getRowId]="getRowId"
            [rowDragManaged]="options.rowDrag()"
            [rowDragMultiRow]="options.rowDrag()"
            [suppressMoveWhenRowDragging]="options.suppressMoveWhenRowDragging()"
            [pagination]="options.pagination()"
            [columnHoverHighlight]="options.columnHoverHighlight()"
            [suppressCellFocus]="options.suppressCellFocus()"
            [alwaysMultiSort]="true"
            [tooltipShowDelay]="500"
            [animateRows]="options.animateRows()"
            [enableCellTextSelection]="options.cellTextSelection()"
            (kbqAgGridCopyDone)="onCopyDone($event)"
            (gridReady)="onGridReady($event)"
            (firstDataRendered)="onFirstDataRendered($event)"
            (dragStarted)="onDragStarted($event)"
            (dragStopped)="onDragStopped($event)"
            (rowDragEnter)="onRowDragEnter($event)"
            (rowDragLeave)="onRowDragLeave($event)"
            (rowDragEnd)="onRowDragEnd($event)"
            (cellKeyDown)="onCellKeyDown($event)"
            (cellClicked)="onCellClicked($event)"
            (selectionChanged)="onSelectionChanged($event)"
        />
    `,
    styles: `
        :host {
            display: block;
            flex: 1;
            min-height: 0;
            max-width: 2036px;
        }

        ag-grid-angular {
            height: 100%;
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [
        DevColumnStateStore,
        { provide: KBQ_AG_GRID_COLUMN_STATE_STORE, useExisting: DevColumnStateStore },
        kbqAgGridFilterStateStoreProvider(KbqAgGridFilterStateQueryParamsStore),
        kbqAgGridColumnMenuLabelsProvider(KBQ_AG_GRID_COLUMN_MENU_LABELS_EN),
        kbqAgGridSettingsMenuLabelsProvider(KBQ_AG_GRID_SETTINGS_MENU_LABELS_EN)
    ]
})
export class DevOverviewGrid {
    private readonly renderer = inject(Renderer2);
    private readonly document = inject(DOCUMENT);
    private readonly columnStore = inject(DevColumnStateStore);
    private readonly router = inject(Router);
    private readonly injector = inject(Injector);
    private gridApi?: GridApi;
    private readonly columnState = viewChild.required(KbqAgGridColumnState);
    private readonly filterState = viewChild.required(KbqAgGridFilterState);

    /** Live switches shared by the grid and the options panel. */
    readonly options = {
        lightTheme: signal(true),
        checkboxes: signal(true),
        multipleRowSelection: signal(true),
        editable: signal(false),
        resizable: signal(true),
        floatingFilter: signal(false),
        sortable: signal(true),
        filter: signal(true),
        pagination: signal(false),
        suppressMovable: signal(false),
        columnHoverHighlight: signal(false),
        tooltip: signal(false),
        animateRows: signal(false),
        lockPinned: signal(false),
        lockPosition: signal(false),
        disableCellFocusStyles: signal(true),
        rowDrag: signal(true),
        suppressMoveWhenRowDragging: signal(true),
        pinFirstColumn: signal(false),
        pinLastColumn: signal(false),
        suppressCellFocus: signal(false),
        selectRowsByShiftArrow: signal(true),
        selectRowsByCtrlClick: signal(true),
        selectRowsByShiftClick: signal(true),
        toNextRowByTab: signal(true),
        copyByCtrlC: signal(true),
        enableClickSelection: signal(false),
        cellTextSelection: signal(true),
        loading: signal(false)
    };

    /** Formats available for copying selected rows. */
    readonly copyFormatOptions = DEV_COPY_FORMAT_OPTIONS;
    /** Current format for the copy shortcut. */
    readonly copyFormat = signal<(typeof this.copyFormatOptions)[number]>('tsv');

    private readonly defaultToggles = Object.values(this.options).map((value) => ({ value, initial: value() }));
    private readonly defaultCopyFormat = this.copyFormat();

    protected readonly rowActionsComponent = DevRowActionsComponent;
    protected readonly statusBarComponent = DevAgGridStatusBarComponent;
    protected readonly copyFormatter = computed(() => devCopyFormatter(this.copyFormat()));
    protected readonly rowSelection = computed((): RowSelectionOptions => {
        const common = {
            enableClickSelection: this.options.enableClickSelection(),
            hideDisabledCheckboxes: false,
            checkboxes: this.options.checkboxes()
        };

        return this.options.multipleRowSelection()
            ? { mode: 'multiRow', ...common, headerCheckbox: common.checkboxes }
            : { mode: 'singleRow', ...common };
    });
    /** Keeps selection attached to the incident when its other fields change. */
    protected readonly getRowId: GetRowIdFunc<DevRowData> = ({ data }) => data.id;
    protected readonly columnDefs = computed<ColDef<DevRowData>[]>(() => {
        const columns: ColDef<DevRowData>[] = [
            {
                ...devIncidentColumn('incidentNumber'),
                initialWidth: 185,
                rowDrag: this.options.rowDrag() && (({ node }): boolean => node.rowIndex !== 1 && node.rowIndex !== 2),
                pinned: this.options.pinFirstColumn() ? 'left' : false
            },
            { ...devIncidentColumn('title'), initialWidth: 250 },
            { ...devIncidentColumn('severity'), initialWidth: 110 },
            { ...devIncidentColumn('status'), initialWidth: 115 },
            { ...devIncidentColumn('operator'), initialWidth: 140 },
            { ...devIncidentColumn('source'), initialWidth: 165 },
            { ...devIncidentColumn('detectedOn'), initialWidth: 135 },
            devIncidentColumn('attackType'),
            DEV_REVIEW_DATE_COLUMN,
            devIncidentColumn('comment'),
            devIncidentColumn('riskScore'),
            devIncidentColumn('alerts'),
            devIncidentColumn('affectedHosts'),
            { ...devIncidentColumn('escalated'), pinned: this.options.pinLastColumn() ? 'right' : false }
        ];

        return this.options.tooltip()
            ? columns.map((column) => ({
                  ...column,
                  headerTooltip: column.headerName ?? column.field,
                  tooltipField: column.field
              }))
            : columns;
    });
    protected readonly defaultColDef = computed<ColDef>(() => {
        return {
            editable: this.options.editable(),
            filter: this.options.filter(),
            sortable: this.options.sortable(),
            resizable: this.options.resizable(),
            floatingFilter: this.options.floatingFilter(),
            suppressMovable: this.options.suppressMovable(),
            lockPinned: this.options.lockPinned(),
            lockPosition: this.options.lockPosition()
        };
    });
    protected readonly rowData = devInjectEditableIncidents();

    constructor() {
        toObservable(this.options.lightTheme)
            .pipe(takeUntilDestroyed())
            .subscribe((lightTheme) => {
                this.renderer.addClass(this.document.body, lightTheme ? DevThemeSelector.Light : DevThemeSelector.Dark);
                this.renderer.removeClass(
                    this.document.body,
                    lightTheme ? DevThemeSelector.Dark : DevThemeSelector.Light
                );
            });

        toObservable(this.options.multipleRowSelection)
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                this.gridApi?.deselectAll();
            });

        toObservable(this.options.editable)
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                this.gridApi?.stopEditing();
            });

        toObservable(this.options.floatingFilter)
            .pipe(takeUntilDestroyed())
            .subscribe((floatingFilter) => {
                if (floatingFilter && !this.options.filter()) this.options.filter.set(true);

                this.gridApi?.setFilterModel(null);
            });

        toObservable(this.options.sortable)
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                this.gridApi?.applyColumnState({
                    defaultState: { sort: null }
                });
            });

        toObservable(this.options.lockPinned)
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                this.gridApi?.applyColumnState({
                    defaultState: { pinned: null }
                });
            });

        toObservable(this.rowData)
            .pipe(
                // Fake loading delay to demonstrate loading overlay
                delay(500),
                take(1),
                takeUntilDestroyed()
            )
            .subscribe(() => {
                this.options.loading.set(false);
            });
    }

    /** Restore the original column layout and clear its URL parameter. */
    resetColumns(): void {
        this.columnState().reset();
    }

    /** Clear the active filters and their URL parameter. */
    resetFilters(): void {
        this.filterState().reset();
    }

    /** Reset the demo controls and both URL-backed states without losing edits to incident data. */
    resetAll(): void {
        for (const { value, initial } of this.defaultToggles) value.set(initial);
        this.copyFormat.set(this.defaultCopyFormat);

        void this.router.navigate([], {
            queryParams: { [this.columnState().key()]: null, [this.filterState().key()]: null },
            queryParamsHandling: 'merge',
            preserveFragment: true,
            replaceUrl: true
        });

        // Restore the layout after the default inputs have recreated the selection column.
        afterNextRender(
            () => {
                const api = this.gridApi;
                if (!api || api.isDestroyed()) return;

                // Reset grid state, including the page size retained when pagination is disabled.
                api.setState({});
                api.applyColumnState({ state: this.columnStore.defaults, applyOrder: true });
                this.selectDefaultRows(api);
            },
            { injector: this.injector }
        );
    }

    protected onGridReady(event: GridReadyEvent): void {
        console.debug('onGridReady:', event);

        const { api } = event;

        this.gridApi = api;
        this.columnStore.defaults = api.getColumnState();
    }

    protected onFirstDataRendered(event: FirstDataRenderedEvent): void {
        console.debug('onFirstDataRendered:', event);

        const { api } = event;

        // A dialog can still be open when its focused control loses focus while the data loads.
        if (this.document.activeElement === this.document.body && !this.document.querySelector('[role="dialog"]')) {
            api.setFocusedCell(0, 'incidentNumber');
        }
        this.selectDefaultRows(api);
    }

    private selectDefaultRows(api: GridApi): void {
        api.forEachNode((node) => {
            if (node.rowIndex === 4 || node.rowIndex === 5) {
                node.setSelected(true);
            }
        });
    }

    protected onDragStarted(event: DragStartedEvent): void {
        console.debug('onDragStarted:', event);
    }

    protected onDragStopped(event: DragStoppedEvent): void {
        console.debug('onDragStopped:', event);
    }

    protected onRowDragEnter(event: RowDragEvent): void {
        console.debug('onRowDragEnter:', event);
    }

    protected onRowDragLeave(event: RowDragEvent): void {
        console.debug('onRowDragLeave:', event);
    }

    protected onRowDragEnd(event: RowDragEvent): void {
        console.debug('onRowDragEnd:', event);
    }

    protected onCellKeyDown(event: CellKeyDownEvent | FullWidthCellKeyDownEvent): void {
        console.debug('onCellKeyDown:', event);
    }

    protected onCellClicked(event: CellClickedEvent): void {
        console.debug('onCellClicked:', event);
    }

    protected onCopyDone(event: KbqAgGridCopyEvent): void {
        console.debug('onCopyDone:', event);
    }

    protected onSelectionChanged(event: SelectionChangedEvent): void {
        console.debug('onSelectionChanged:', event);
    }
}
