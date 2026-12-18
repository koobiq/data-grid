import { CdkTrapFocus } from '@angular/cdk/a11y';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { DOCUMENT } from '@angular/common';
import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    Injectable,
    Injector,
    model,
    Renderer2,
    signal,
    viewChild,
    WritableSignal
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
    KBQ_AG_GRID_COLUMN_MENU_LABELS_EN,
    KBQ_AG_GRID_COLUMN_STATE_STORE,
    KBQ_AG_GRID_ROW_ACTIONS_PARAMS,
    KBQ_AG_GRID_SETTINGS_MENU_LABELS_EN,
    KBQ_AG_GRID_STATUS_BAR_PARAMS,
    kbqAgGridColumnMenuLabelsProvider,
    KbqAgGridColumnStateQueryParamsStore,
    KbqAgGridCopyEvent,
    KbqAgGridCopyFormatter,
    kbqAgGridCopyFormatterCsv,
    kbqAgGridCopyFormatterJson,
    kbqAgGridCopyFormatterTsv,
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
import { DEV_REVIEW_DATE_COLUMN, devIncidentColumn, devInjectEditableIncidents, DevRowData } from './row-data';

ModuleRegistry.registerModules([AllCommunityModule]);

enum DevThemeSelector {
    Light = 'kbq-light',
    Dark = 'kbq-dark'
}

@Component({
    standalone: true,
    selector: 'dev-row-actions',
    template: `
        <button type="button" aria-label="Delete row" title="Delete row" (click)="onDelete()">
            <i class="kbq kbq-trash_16" aria-hidden="true"></i>
        </button>
    `,
    styles: `
        :host {
            display: flex;
            align-items: center;
            height: 100%;
            padding: 0 var(--kbq-size-xxs) 0 var(--kbq-size-5xl);
        }

        button {
            display: grid;
            place-items: center;
            width: var(--kbq-size-3xl);
            height: var(--kbq-size-3xl);
            padding: 0;
            border: 0;
            border-radius: var(--kbq-size-border-radius);
            background: transparent;
            color: var(--kbq-foreground-contrast-secondary);
            cursor: pointer;

            &:hover,
            &:focus-visible {
                background: var(--kbq-states-background-transparent-hover);
            }
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevRowActionsComponent {
    private readonly params = inject(KBQ_AG_GRID_ROW_ACTIONS_PARAMS);

    protected onDelete(): void {
        this.params.api.applyTransaction({ remove: [this.params.data] });
    }
}

@Component({
    standalone: true,
    selector: 'dev-ag-grid-status-bar',
    template: `
        <div>Total rows: {{ totalRows() }}</div>
        <div>Selected: {{ selectedRows() }}</div>
    `,
    styles: `
        :host {
            display: flex;
            align-items: center;
            gap: var(--kbq-size-l);
            height: var(--kbq-size-4xl);
            padding: 0 var(--kbq-size-l);
            border-top: var(--kbq-size-border-width) solid var(--kbq-line-contrast-less);
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevAgGridStatusBarComponent {
    private readonly api = inject(KBQ_AG_GRID_STATUS_BAR_PARAMS).api;
    private readonly destroyRef = inject(DestroyRef);

    readonly totalRows = signal(0);
    readonly selectedRows = signal(0);

    constructor() {
        const updateTotal = (): void => this.totalRows.set(this.api.getDisplayedRowCount());
        const updateSelected = (): void => this.selectedRows.set(this.api.getSelectedNodes().length);

        this.api.addEventListener('modelUpdated', updateTotal);
        this.api.addEventListener('selectionChanged', updateSelected);

        this.destroyRef.onDestroy(() => {
            this.api.removeEventListener('modelUpdated', updateTotal);
            this.api.removeEventListener('selectionChanged', updateSelected);
        });
    }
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

type DevOptionGroup = {
    title: string;
    options: {
        label: string;
        description: string;
        api: string;
        value: WritableSignal<boolean>;
        testId?: string;
    }[];
};

@Component({
    standalone: true,
    imports: [AgGridModule, KbqAgGridThemeModule, FormsModule, CdkConnectedOverlay, CdkOverlayOrigin, CdkTrapFocus],
    selector: 'dev-overview',
    template: `
        <header class="dev-header">
            <button
                #trigger
                #origin="cdkOverlayOrigin"
                cdkOverlayOrigin
                type="button"
                class="dev-options-trigger"
                aria-haspopup="dialog"
                [attr.aria-expanded]="optionsOpen()"
                [attr.aria-controls]="optionsOpen() ? 'dev-options' : null"
                (click)="optionsOpen.set(!optionsOpen())"
            >
                <i class="kbq kbq-sliders_16" aria-hidden="true"></i>
                Options
            </button>
            <a href="https://github.com/koobiq/data-grid" target="_blank" rel="noopener noreferrer">
                <img
                    src="https://img.shields.io/github/stars/koobiq/data-grid?style=social"
                    alt="GitHub"
                    width="80"
                    height="20"
                />
            </a>
        </header>
        <ng-template
            cdkConnectedOverlay
            [cdkConnectedOverlayOrigin]="origin"
            [cdkConnectedOverlayOpen]="optionsOpen()"
            [cdkConnectedOverlayPositions]="optionsPositions"
            [cdkConnectedOverlayViewportMargin]="8"
            (overlayOutsideClick)="optionsOpen.set(false)"
            (detach)="optionsOpen.set(false)"
        >
            <section
                id="dev-options"
                class="dev-options"
                role="dialog"
                aria-labelledby="dev-options-title"
                cdkTrapFocus
                [class.dev-options_dark]="!lightTheme()"
                (keydown.escape)="trigger.focus()"
            >
                <div class="dev-options-header">
                    <h2 id="dev-options-title">Demo options</h2>
                    <button
                        type="button"
                        title="Restore all options and clear saved columns and filters"
                        (click)="resetAll(columnState.key(), filterState.key())"
                    >
                        <i class="kbq kbq-arrow-rotate-left_16" aria-hidden="true"></i>
                        Reset all
                    </button>
                    <button
                        cdkFocusInitial
                        class="dev-options-close"
                        type="button"
                        aria-label="Close options"
                        (click)="optionsOpen.set(false); trigger.focus()"
                    >
                        <i class="kbq kbq-xmark_16" aria-hidden="true"></i>
                    </button>
                </div>
                <div class="dev-options-body">
                    @for (column of optionColumns; track column; let columnIndex = $index) {
                        <div class="dev-options-column">
                            @for (group of column; track group.title; let groupIndex = $index) {
                                <details open>
                                    <summary tabindex="0">
                                        <i class="kbq kbq-chevron-right_16" aria-hidden="true"></i>
                                        {{ group.title }}
                                    </summary>
                                    @for (option of group.options; track option.value) {
                                        @let descriptionId = 'option-' + columnIndex + '-' + groupIndex + '-' + $index;
                                        <div class="dev-option">
                                            <label [attr.data-testid]="option.testId">
                                                <input
                                                    #toggle
                                                    type="checkbox"
                                                    [attr.aria-describedby]="descriptionId"
                                                    [checked]="option.value()"
                                                    [disabled]="option.value === filter && floatingFilter()"
                                                    (change)="option.value.set(toggle.checked)"
                                                />
                                                {{ option.label }}
                                            </label>
                                            <span [id]="descriptionId">{{ option.description }}</span>
                                            <code>{{ option.api }}</code>
                                        </div>
                                        @if (option.value === copyByCtrlC) {
                                            <div class="dev-option">
                                                <label for="copy-format">Copy Format</label>
                                                <div class="dev-copy-format">
                                                    <select
                                                        id="copy-format"
                                                        data-testid="e2eCopyFormatSelect"
                                                        aria-describedby="copy-description"
                                                        [disabled]="!copyByCtrlC()"
                                                        [(ngModel)]="copyFormat"
                                                    >
                                                        @for (format of copyFormatOptions; track format) {
                                                            <option [value]="format">{{ format }}</option>
                                                        }
                                                    </select>
                                                    <i class="kbq kbq-chevron-down_16" aria-hidden="true"></i>
                                                </div>
                                                <span id="copy-description">
                                                    Choose a format for copied rows. Custom reports the number of
                                                    selected rows.
                                                </span>
                                                <code>kbqAgGridCopyFormatter</code>
                                            </div>
                                        }
                                    }
                                </details>
                            }
                            @if ($last) {
                                <details open>
                                    <summary tabindex="0">
                                        <i class="kbq kbq-chevron-right_16" aria-hidden="true"></i>
                                        Saved state
                                    </summary>
                                    <div class="dev-option">
                                        <button
                                            data-testid="e2eResetColumnState"
                                            type="button"
                                            aria-describedby="reset-columns"
                                            (click)="columnState.reset()"
                                        >
                                            Reset columns
                                        </button>
                                        <span id="reset-columns">Remove the saved column layout from the URL.</span>
                                        <code>kbqAgGridColumnState.reset()</code>
                                    </div>
                                    <div class="dev-option">
                                        <button
                                            data-testid="e2eResetFilterState"
                                            type="button"
                                            aria-describedby="reset-filters"
                                            (click)="filterState.reset()"
                                        >
                                            Reset filters
                                        </button>
                                        <span id="reset-filters">
                                            Clear active filters and remove them from the URL.
                                        </span>
                                        <code>kbqAgGridFilterState.reset()</code>
                                    </div>
                                </details>
                            }
                        </div>
                    }
                </div>
            </section>
        </ng-template>

        <ag-grid-angular
            #columnState="kbqAgGridColumnState"
            #filterState="kbqAgGridFilterState"
            data-testid="e2eScreenshotTarget"
            kbqAgGridTheme
            kbqAgGridSettingsMenu
            kbqAgGridColumnState="dev-ag-grid-column-state"
            kbqAgGridFilterState="dev-ag-grid-filter-state"
            [kbqAgGridLoadingOverlay]="loading()"
            [kbqAgGridRowActions]="rowActionsComponent"
            [kbqAgGridToNextRowByTab]="toNextRowByTab()"
            [kbqAgGridSelectRowsByShiftArrow]="selectRowsByShiftArrow()"
            [kbqAgGridSelectRowsByCtrlClick]="selectRowsByCtrlClick()"
            [kbqAgGridSelectRowsByShiftClick]="selectRowsByShiftClick()"
            [kbqAgGridCopyByCtrlC]="copyByCtrlC()"
            [kbqAgGridCopyFormatter]="copyFormatter()"
            [kbqAgGridThemeDisableCellFocusStyles]="disableCellFocusStyles()"
            [kbqAgGridStatusBar]="statusBarComponent"
            [columnDefs]="columnDefs()"
            [rowSelection]="rowSelection()"
            [defaultColDef]="defaultColDef()"
            [rowData]="rowData()"
            [getRowId]="getRowId"
            [rowDragManaged]="rowDrag()"
            [rowDragMultiRow]="rowDrag()"
            [suppressMoveWhenRowDragging]="suppressMoveWhenRowDragging()"
            [pagination]="pagination()"
            [columnHoverHighlight]="columnHoverHighlight()"
            [suppressCellFocus]="suppressCellFocus()"
            [alwaysMultiSort]="true"
            [tooltipShowDelay]="500"
            [animateRows]="animateRows()"
            [enableCellTextSelection]="cellTextSelection()"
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
            display: flex;
            flex-direction: column;
            padding: var(--kbq-size-m);
            height: calc(100vh - 100px);
        }

        ag-grid-angular {
            height: 100%;
            max-width: 2036px;
        }

        .dev-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: var(--kbq-size-l);
            margin-bottom: var(--kbq-size-l);
        }

        .dev-header img {
            display: block;
            object-fit: contain;
        }
    `,
    styleUrl: './overview-options.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [
        DevColumnStateStore,
        { provide: KBQ_AG_GRID_COLUMN_STATE_STORE, useExisting: DevColumnStateStore },
        kbqAgGridFilterStateStoreProvider(KbqAgGridFilterStateQueryParamsStore),
        kbqAgGridColumnMenuLabelsProvider(KBQ_AG_GRID_COLUMN_MENU_LABELS_EN),
        kbqAgGridSettingsMenuLabelsProvider(KBQ_AG_GRID_SETTINGS_MENU_LABELS_EN)
    ]
})
export class DevOverview {
    private readonly renderer = inject(Renderer2);
    private readonly document = inject(DOCUMENT);
    private readonly columnStore = inject(DevColumnStateStore);
    private readonly router = inject(Router);
    private readonly injector = inject(Injector);
    private gridApi!: GridApi | null;
    readonly rowActionsComponent = DevRowActionsComponent;
    readonly statusBarComponent = DevAgGridStatusBarComponent;
    readonly copyFormatOptions = ['tsv', 'csv', 'json', 'custom'] as const;
    readonly lightTheme = model(true);
    readonly checkboxes = model(true);
    readonly multipleRowSelection = model(true);
    readonly editable = model(false);
    readonly resizable = model(true);
    readonly floatingFilter = model(false);
    readonly sortable = model(true);
    readonly filter = model(true);
    readonly pagination = model(false);
    readonly suppressMovable = model(false);
    readonly columnHoverHighlight = model(false);
    readonly tooltip = model(false);
    readonly animateRows = model(false);
    readonly lockPinned = model(false);
    readonly lockPosition = model(false);
    readonly disableCellFocusStyles = model(true);
    readonly rowDrag = model(true);
    readonly suppressMoveWhenRowDragging = model(true);
    readonly pinFirstColumn = model(false);
    readonly pinLastColumn = model(false);
    readonly suppressCellFocus = model(false);
    readonly selectRowsByShiftArrow = model(true);
    readonly selectRowsByCtrlClick = model(true);
    readonly selectRowsByShiftClick = model(true);
    readonly toNextRowByTab = model(true);
    readonly copyByCtrlC = model(true);
    readonly copyFormat = model<(typeof this.copyFormatOptions)[number]>('tsv');
    readonly enableClickSelection = model(false);
    readonly cellTextSelection = model(true);
    readonly loading = model(false);
    readonly copyFormatter = computed<KbqAgGridCopyFormatter | undefined>(() => {
        const format = this.copyFormat();

        switch (format) {
            case 'custom': {
                const customFormatter: KbqAgGridCopyFormatter = (api) =>
                    `Custom Copy Formatter Output. Selected Nodes: ${api.getSelectedNodes().length}.`;
                return customFormatter;
            }
            case 'csv': {
                return kbqAgGridCopyFormatterCsv;
            }
            case 'json': {
                return kbqAgGridCopyFormatterJson;
            }
            case 'tsv': {
                return kbqAgGridCopyFormatterTsv;
            }
            default: {
                return undefined;
            }
        }
    });
    readonly rowSelection = computed((): RowSelectionOptions => {
        const enableClickSelection = this.enableClickSelection();
        const hideDisabledCheckboxes = false;
        const checkboxes = this.checkboxes();

        return this.multipleRowSelection()
            ? {
                  mode: 'multiRow',
                  enableClickSelection,
                  hideDisabledCheckboxes,
                  checkboxes,
                  headerCheckbox: checkboxes
              }
            : {
                  mode: 'singleRow',
                  enableClickSelection,
                  hideDisabledCheckboxes,
                  checkboxes
              };
    });
    /** Keeps selection attached to the incident when its other fields change. */
    protected readonly getRowId: GetRowIdFunc<DevRowData> = ({ data }) => data.id;
    readonly columnDefs = computed<ColDef<DevRowData>[]>(() => {
        const columns: ColDef<DevRowData>[] = [
            {
                ...devIncidentColumn('incidentNumber'),
                initialWidth: 185,
                rowDrag: this.rowDrag() && (({ node }): boolean => node.rowIndex !== 1 && node.rowIndex !== 2),
                pinned: this.pinFirstColumn() ? 'left' : false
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
            { ...devIncidentColumn('escalated'), pinned: this.pinLastColumn() ? 'right' : false }
        ];

        return this.tooltip()
            ? columns.map((column) => ({
                  ...column,
                  headerTooltip: column.headerName ?? column.field,
                  tooltipField: column.field
              }))
            : columns;
    });
    readonly defaultColDef = computed<ColDef>(() => {
        return {
            editable: this.editable(),
            filter: this.filter(),
            sortable: this.sortable(),
            resizable: this.resizable(),
            floatingFilter: this.floatingFilter(),
            suppressMovable: this.suppressMovable(),
            lockPinned: this.lockPinned(),
            lockPosition: this.lockPosition()
        };
    });
    readonly rowData = devInjectEditableIncidents();

    private readonly optionsTrap = viewChild(CdkTrapFocus);
    protected readonly optionsOpen = signal(false);
    protected readonly optionsPositions: ConnectedPosition[] = [
        { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 8 }
    ];
    protected readonly optionColumns: DevOptionGroup[][] = [
        [
            {
                title: 'Appearance',
                options: [
                    {
                        value: this.lightTheme,
                        label: 'Light Theme',
                        description: 'Switch between the light and dark Koobiq themes.',
                        api: '.kbq-light / .kbq-dark',
                        testId: 'e2eLightThemeToggle'
                    },
                    {
                        value: this.columnHoverHighlight,
                        label: 'Column Hover Highlight',
                        description: 'Highlight the entire column under the pointer.',
                        api: 'columnHoverHighlight'
                    },
                    {
                        value: this.tooltip,
                        label: 'Tooltip',
                        description: 'Hover over a cell or header to see its full text.',
                        api: 'colDef.tooltipField / colDef.headerTooltip',
                        testId: 'e2eTooltipToggle'
                    },
                    {
                        value: this.animateRows,
                        label: 'Animate Rows',
                        description: 'Animate rows as they move after sorting or filtering.',
                        api: 'animateRows'
                    },
                    {
                        value: this.loading,
                        label: 'Loading Overlay',
                        description: 'Show the loading indicator over the rows.',
                        api: 'kbqAgGridLoadingOverlay'
                    }
                ]
            },
            {
                title: 'Row selection',
                options: [
                    {
                        value: this.checkboxes,
                        label: 'Checkboxes',
                        description:
                            'Show a checkbox on each row. In multi-select mode, the header checkbox selects all rows.',
                        api: 'rowSelection.checkboxes'
                    },
                    {
                        value: this.multipleRowSelection,
                        label: 'Multiple Row Selection',
                        description: 'Select more than one row at a time. Switching modes clears the selection.',
                        api: 'rowSelection.mode'
                    },
                    {
                        value: this.enableClickSelection,
                        label: 'Click to Select',
                        description: 'Select a row by clicking a cell in it.',
                        api: 'rowSelection.enableClickSelection'
                    },
                    {
                        value: this.cellTextSelection,
                        label: 'Cell Text Selection',
                        description: 'Drag across cell text to select it for copying.',
                        api: 'enableCellTextSelection',
                        testId: 'e2eCellTextSelectionToggle'
                    }
                ]
            },
            {
                title: 'Columns',
                options: [
                    {
                        value: this.resizable,
                        label: 'Resizable Columns',
                        description: 'Drag a header divider to change the column width.',
                        api: 'defaultColDef.resizable'
                    },
                    {
                        value: this.suppressMovable,
                        label: 'Prevent Column Dragging',
                        description: 'Keep headers from being dragged to a new position.',
                        api: 'defaultColDef.suppressMovable'
                    },
                    {
                        value: this.lockPosition,
                        label: 'Lock Column Positions',
                        description: 'Keep columns in place even when other columns move around them.',
                        api: 'defaultColDef.lockPosition'
                    },
                    {
                        value: this.lockPinned,
                        label: 'Lock Pinning',
                        description: 'Prevent pinning or unpinning by dragging. Toggling this clears existing pins.',
                        api: 'defaultColDef.lockPinned'
                    },
                    {
                        value: this.pinFirstColumn,
                        label: 'Pin First Column',
                        description: 'Keep the ID column visible on the left as you scroll.',
                        api: 'colDef.pinned = "left"',
                        testId: 'e2ePinFirstColumnToggle'
                    },
                    {
                        value: this.pinLastColumn,
                        label: 'Pin Last Column',
                        description: 'Keep the Escalated column visible on the right as you scroll.',
                        api: 'colDef.pinned = "right"',
                        testId: 'e2ePinLastColumnToggle'
                    }
                ]
            }
        ],
        [
            {
                title: 'Filtering, sorting and pagination',
                options: [
                    {
                        value: this.filter,
                        label: 'Filter',
                        description: 'Filter rows from a column header. Required while Floating Filter is on.',
                        api: 'defaultColDef.filter',
                        testId: 'e2eFilterToggle'
                    },
                    {
                        value: this.floatingFilter,
                        label: 'Floating Filter',
                        description: 'Show filter fields below the headers. Toggling this clears active filters.',
                        api: 'defaultColDef.floatingFilter',
                        testId: 'e2eFloatingFilterToggle'
                    },
                    {
                        value: this.sortable,
                        label: 'Sortable Columns',
                        description:
                            'Click headers to sort by one or more columns. Toggling this clears the sort order.',
                        api: 'defaultColDef.sortable'
                    },
                    {
                        value: this.pagination,
                        label: 'Pagination',
                        description: 'Split rows into pages and show page controls below the grid.',
                        api: 'pagination',
                        testId: 'e2ePaginationToggle'
                    }
                ]
            },
            {
                title: 'Editing and dragging',
                options: [
                    {
                        value: this.editable,
                        label: 'Editable Cell',
                        description: 'Double-click a cell to edit it. The incident ID stays read-only.',
                        api: 'defaultColDef.editable'
                    },
                    {
                        value: this.rowDrag,
                        label: 'Row Drag',
                        description: 'Drag the handle next to an incident ID to move one or more rows.',
                        api: 'rowDragManaged / rowDragMultiRow'
                    },
                    {
                        value: this.suppressMoveWhenRowDragging,
                        label: 'Reorder on Drop',
                        description: 'Wait until you release the row before moving other rows.',
                        api: 'suppressMoveWhenRowDragging'
                    }
                ]
            },
            {
                title: 'Keyboard and clipboard',
                options: [
                    {
                        value: this.suppressCellFocus,
                        label: 'Disable Cell Focus',
                        description:
                            'Prevent cells from receiving focus and disable keyboard navigation between cells.',
                        api: 'suppressCellFocus'
                    },
                    {
                        value: this.disableCellFocusStyles,
                        label: 'Hide Cell Focus Outline',
                        description: 'Hide the outline while keeping keyboard navigation available.',
                        api: 'kbqAgGridThemeDisableCellFocusStyles'
                    },
                    {
                        value: this.selectRowsByShiftArrow,
                        label: 'Select Rows by Shift+Arrow',
                        description: 'Press Shift+↑ or Shift+↓ to extend the row selection.',
                        api: 'kbqAgGridSelectRowsByShiftArrow',
                        testId: 'e2eSelectRowsByShiftArrowToggle'
                    },
                    {
                        value: this.toNextRowByTab,
                        label: 'Move Down with Tab',
                        description: 'Press Tab to move down one row in the same column. Shift+Tab moves up.',
                        api: 'kbqAgGridToNextRowByTab',
                        testId: 'e2eToNextRowByTabToggle'
                    },
                    {
                        value: this.selectRowsByCtrlClick,
                        label: 'Select Row by Ctrl+Click',
                        description: 'Ctrl+click a row to toggle its selection. Use Command on macOS.',
                        api: 'kbqAgGridSelectRowsByCtrlClick',
                        testId: 'e2eSelectRowsByCtrlClickToggle'
                    },
                    {
                        value: this.selectRowsByShiftClick,
                        label: 'Select Rows by Shift+Click',
                        description: 'Shift+click a checkbox to select or clear a range of rows.',
                        api: 'kbqAgGridSelectRowsByShiftClick',
                        testId: 'e2eSelectRowsByShiftClickToggle'
                    },
                    {
                        value: this.copyByCtrlC,
                        label: 'Copy by Ctrl+C',
                        description: 'Copy selected rows to the clipboard. Use Command+C on macOS.',
                        api: 'kbqAgGridCopyByCtrlC',
                        testId: 'e2eCopyByCtrlCToggle'
                    }
                ]
            }
        ]
    ];

    private readonly defaultToggles = this.optionColumns
        .flat()
        .flatMap((group) => group.options.map(({ value }) => ({ value, initial: value() })));
    private readonly defaultCopyFormat = this.copyFormat();

    constructor() {
        // CDK auto-capture would also restore focus to the trigger after a click on a grid cell.
        effect(() => {
            this.optionsTrap()?.focusTrap.focusInitialElement();
        });

        toObservable(this.lightTheme)
            .pipe(takeUntilDestroyed())
            .subscribe((lightTheme) => {
                this.renderer.addClass(this.document.body, lightTheme ? DevThemeSelector.Light : DevThemeSelector.Dark);
                this.renderer.removeClass(
                    this.document.body,
                    lightTheme ? DevThemeSelector.Dark : DevThemeSelector.Light
                );
            });

        toObservable(this.multipleRowSelection)
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                this.gridApi?.deselectAll();
            });

        toObservable(this.editable)
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                this.gridApi?.stopEditing();
            });

        toObservable(this.floatingFilter)
            .pipe(takeUntilDestroyed())
            .subscribe((floatingFilter) => {
                if (floatingFilter && !this.filter()) this.filter.set(true);

                this.gridApi?.setFilterModel(null);
            });

        toObservable(this.sortable)
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                this.gridApi?.applyColumnState({
                    defaultState: { sort: null }
                });
            });

        toObservable(this.lockPinned)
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
                this.loading.set(false);
            });
    }

    /** Reset the demo controls and both URL-backed states without losing edits to incident data. */
    protected resetAll(columnKey: string, filterKey: string): void {
        for (const { value, initial } of this.defaultToggles) value.set(initial);
        this.copyFormat.set(this.defaultCopyFormat);

        void this.router.navigate([], {
            queryParams: { [columnKey]: null, [filterKey]: null },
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

    onGridReady(event: GridReadyEvent): void {
        console.debug('onGridReady:', event);

        const { api } = event;

        this.gridApi = api;
        this.columnStore.defaults = api.getColumnState();
    }

    onFirstDataRendered(event: FirstDataRenderedEvent): void {
        console.debug('onFirstDataRendered:', event);

        const { api } = event;

        if (!this.optionsOpen()) api.setFocusedCell(0, 'incidentNumber');
        this.selectDefaultRows(api);
    }

    private selectDefaultRows(api: GridApi): void {
        api.forEachNode((node) => {
            if (node.rowIndex === 4 || node.rowIndex === 5) {
                node.setSelected(true);
            }
        });
    }

    onDragStarted(event: DragStartedEvent): void {
        console.debug('onDragStarted:', event);
    }

    onDragStopped(event: DragStoppedEvent): void {
        console.debug('onDragStopped:', event);
    }

    onRowDragEnter(event: RowDragEvent): void {
        console.debug('onRowDragEnter:', event);
    }

    onRowDragLeave(event: RowDragEvent): void {
        console.debug('onRowDragLeave:', event);
    }

    onRowDragEnd(event: RowDragEvent): void {
        console.debug('onRowDragEnd:', event);
    }

    onCellKeyDown(event: CellKeyDownEvent | FullWidthCellKeyDownEvent): void {
        console.debug('onCellKeyDown:', event);
    }

    onCellClicked(event: CellClickedEvent): void {
        console.debug('onCellClicked:', event);
    }

    onCopyDone(event: KbqAgGridCopyEvent): void {
        console.debug('onCopyDone:', event);
    }

    onSelectionChanged(event: SelectionChangedEvent): void {
        console.debug('onSelectionChanged:', event);
    }
}
