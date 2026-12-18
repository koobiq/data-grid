import { InteractivityChecker } from '@angular/cdk/a11y';
import { NgTemplateOutlet } from '@angular/common';
import {
    AfterViewInit,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    Directive,
    ElementRef,
    inject,
    input,
    OnChanges,
    OnInit,
    signal,
    SimpleChanges,
    TemplateRef,
    untracked
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AgGridAngular, ICellRendererAngularComp } from 'ag-grid-angular';
import {
    _getGlobalGridOption,
    AgEvent,
    ClientSideRowModelApiModule,
    ColDef,
    GridApi,
    ICellRendererParams,
    IRowNode,
    ManagedGridOptions,
    PostSortRowsParams,
    ProcessRowParams,
    RowApiModule,
    SuppressKeyboardEventParams
} from 'ag-grid-community';
import { KbqAgGridSelectionRange, kbqBindTreeSelectionRange } from './selection-range';

const originalCallback = Symbol('originalCallback');
type TreeCallback<P> = ((params: P) => void) & { [originalCallback]?: (params: P) => void };

// Options read back through getGridOption can be reapplied here or passed to another grid.
// Keep only the consumer callback across grids and reuse the wrapper for unchanged inputs.
function composeCallback<P extends { api: GridApi }>(
    owner: { api?: GridApi },
    after: (params: P) => void
): (callback?: TreeCallback<P>) => TreeCallback<P> {
    let current: TreeCallback<P> | undefined = undefined;
    return (callback) => {
        const original = callback && originalCallback in callback ? callback[originalCallback] : callback;
        if (!current || current[originalCallback] !== original) {
            current = Object.assign(
                (params: P): void => {
                    // The initial sort runs before Angular assigns grid.api. Bind before the
                    // consumer callback can copy this wrapper to a grid without the directive.
                    owner.api ??= params.api;
                    original?.(params);
                    if (params.api === owner.api) after(params);
                },
                { [originalCallback]: original }
            );
        }
        return current;
    };
}

type TreeRow = {
    level: number;
    /** Position where a hidden subtree would be inserted in the displayed rows. */
    hiddenAt?: number;
    /** Absent on leaves. */
    expanded?: boolean;
};

type TreeCellParams = ICellRendererParams<unknown, string | number>;
type BranchLabelContext<T> = { $implicit: T; label: string; expanded: boolean };
type TreeBindings = {
    branchLabelTemplate: () => TemplateRef<BranchLabelContext<unknown>> | undefined;
    state: (id: string) => TreeRow | undefined;
    toggle: (id: string) => void;
    handleKey: (params: SuppressKeyboardEventParams) => boolean;
};

// getColumnDefs() materializes column types. A copied definition must always operate
// on the receiving grid and must not keep the original directive alive.
const trees = new WeakMap<GridApi, TreeBindings>();

@Component({
    standalone: true,
    selector: 'kbq-ag-grid-tree-cell',
    imports: [NgTemplateOutlet],
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'kbq-ag-grid-tree-cell',
        '[style.--kbq-tree-depth]': '(row()?.level ?? 1) - 1'
    },
    template: `
        @if (row()?.expanded !== undefined) {
            <button
                type="button"
                tabindex="-1"
                class="kbq-ag-grid-tree-toggle"
                [attr.aria-label]="toggleLabel()"
                [attr.aria-expanded]="row()?.expanded"
                (click)="toggle($event)"
                (keydown.space)="$event.stopPropagation()"
                (keydown.enter)="$event.stopPropagation()"
            >
                <i
                    class="kbq kbq-icon"
                    aria-hidden="true"
                    [class.kbq-chevron-down-s_16]="row()?.expanded"
                    [class.kbq-chevron-left-s_16]="!row()?.expanded && rtl()"
                    [class.kbq-chevron-right-s_16]="!row()?.expanded && !rtl()"
                ></i>
            </button>
        }
        @if (branchLabelTemplate(); as template) {
            <ng-container
                [ngTemplateOutlet]="template"
                [ngTemplateOutletContext]="{
                    $implicit: params()?.data,
                    label: label(),
                    expanded: row()?.expanded === true
                }"
            />
        } @else {
            <span class="kbq-ag-grid-tree-value">{{ label() }}</span>
        }
    `
})
class KbqAgGridTreeCell implements ICellRendererAngularComp {
    protected readonly params = signal<TreeCellParams | undefined>(undefined);
    protected readonly branchLabelTemplate = computed(() => {
        const params = this.params();
        return params && this.row()?.expanded !== undefined ? trees.get(params.api)?.branchLabelTemplate() : undefined;
    });
    protected readonly rtl = computed(() => this.params()?.api.getGridOption('enableRtl') ?? false);
    protected readonly row = computed(() => {
        const params = this.params();
        return params?.node.id == null ? undefined : trees.get(params.api)?.state(params.node.id);
    });
    protected readonly label = computed(() => {
        const params = this.params();
        return params?.valueFormatted ?? String(params?.value ?? params?.node.id ?? '');
    });

    protected readonly toggleLabel = computed(
        () =>
            this.label().trim() ||
            (this.params()?.node.id ?? '').trim() ||
            String((this.params()?.node.rowIndex ?? 0) + 1)
    );

    /** Binds the cell to the current row. */
    agInit(params: TreeCellParams): void {
        untracked(() => this.params.set(params));
    }

    /** Updates formatted values after a data change. */
    refresh(params: TreeCellParams): boolean {
        this.agInit(params);
        return true;
    }

    protected toggle(event: MouseEvent): void {
        event.stopPropagation();
        const params = this.params();
        if (params?.node.id != null) trees.get(params.api)?.toggle(params.node.id);
    }
}

const treeColumn = {
    cellRenderer: KbqAgGridTreeCell,
    suppressKeyboardEvent: (params): boolean => trees.get(params.api)?.handleKey(params) ?? false
} satisfies ColDef;

/**
 * Displays a parent-linked tree in the Community client-side row model. Supply stable, unique
 * string ids via `getRowId` and mark the hierarchy column with `type: 'kbqTreeData'`.
 * Every node is an ordinary, independently selectable data row. Branches start collapsed.
 *
 * @example
 * ```html
 * <ag-grid-angular kbqAgGridTheme [kbqAgGridTreeData]="getParentId"
 *     [getRowId]="getRowId" [rowData]="files" [columnDefs]="columns" />
 * ```
 */
@Directive({
    standalone: true,
    selector: 'ag-grid-angular[kbqAgGridTreeData]',
    exportAs: 'kbqAgGridTreeData'
})
export class KbqAgGridTreeData<T> implements OnInit, OnChanges, AfterViewInit {
    private readonly grid = inject(AgGridAngular<T>);
    private readonly interactivity = inject(InteractivityChecker);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly rows = signal(new Map<string, TreeRow>());
    private readonly overrides = new Map<string, boolean>();
    private readonly pendingExpansion = new Set<string>();
    private expandedByDefault = false;
    private readonly rendered = new WeakMap<HTMLElement, IRowNode<T>>();
    private readonly destroyRef = inject(DestroyRef);
    private releaseSelection?: () => void;
    private readonly range = inject(KbqAgGridSelectionRange, { optional: true, self: true });
    private readonly bindings: TreeBindings = {
        branchLabelTemplate: () => this.branchLabelTemplate(),
        state: (id) => this.rows().get(id),
        toggle: (id) => this.toggle(id),
        handleKey: (params) => this.handleKey(params)
    };
    private readonly owner: { api?: GridApi } = {};
    private readonly composeSort = composeCallback<PostSortRowsParams<T>>(this.owner, ({ nodes, api }) =>
        untracked(() => this.orderRows(nodes, api))
    );
    private readonly composeRow = composeCallback<ProcessRowParams<T>>(this.owner, (params) =>
        this.registerRow(params)
    );

    /** Returns the parent's row id, or null/undefined for a root. */
    readonly getParentId = input.required<(data: T) => string | null | undefined>({ alias: 'kbqAgGridTreeData' });
    /** Optional content after the chevron for parent rows. Receives the row, formatted label and expansion state. */
    readonly branchLabelTemplate = input<TemplateRef<BranchLabelContext<T>> | undefined>(undefined, {
        alias: 'kbqAgGridTreeDataBranchLabelTemplate'
    });

    constructor() {
        this.grid.gridReady.pipe(takeUntilDestroyed()).subscribe(() => {
            this.host.querySelector('.ag-root')?.setAttribute('role', 'treegrid');
        });
        this.grid.modelUpdated.pipe(takeUntilDestroyed()).subscribe(() => this.updateRenderedRows());
        this.destroyRef.onDestroy(() => {
            this.releaseSelection?.();
            this.releaseSelection = undefined;
        });
    }

    /** Registers the tree before AG Grid creates the row model. */
    ngOnInit(): void {
        const { gridOptions, columnTypes, postSortRows, getRowId, processRowPostCreate } = this.grid;
        // AG Grid merges global options after Angular's inputs, when the tree hooks are already installed.
        if (!getRowId && !gridOptions?.getRowId && !_getGlobalGridOption('getRowId')) {
            throw new Error('kbqAgGridTreeData requires getRowId.');
        }
        this.grid.ensureDomOrder ??= gridOptions?.ensureDomOrder ?? _getGlobalGridOption('ensureDomOrder') ?? true;

        this.grid.modules = [...(this.grid.modules ?? []), ClientSideRowModelApiModule, RowApiModule];
        Object.assign(
            this.grid,
            this.composeOptions({
                columnTypes: columnTypes ?? gridOptions?.columnTypes ?? _getGlobalGridOption('columnTypes'),
                postSortRows: postSortRows ?? gridOptions?.postSortRows ?? _getGlobalGridOption('postSortRows'),
                processRowPostCreate:
                    processRowPostCreate ??
                    gridOptions?.processRowPostCreate ??
                    _getGlobalGridOption('processRowPostCreate')
            })
        );
    }

    /** Composes later updates before AG Grid processes them synchronously. */
    ngAfterViewInit(): void {
        this.owner.api = this.grid.api;
        this.observeOptionWrites(this.grid.api);
    }

    /** Rebuilds the hierarchy even when the data array itself did not change. */
    ngOnChanges(changes: SimpleChanges): void {
        if ('getParentId' in changes && !changes.getParentId.firstChange)
            this.grid.api.refreshClientSideRowModel('sort');
    }

    // AG Grid applies options before any public change event fires. Reapplying columnDefs on
    // newColumnsLoaded resets state and reapplying postSortRows exposes an intermediate flat list.
    // Scope these adapters to this grid and restore the original functions on teardown.
    private observeOptionWrites(api: GridApi<T>): void {
        // AG Grid creates these as bound functions. Retain their identity for teardown.
        // eslint-disable-next-line @typescript-eslint/unbound-method
        const { setGridOption, updateGridOptions, dispatchEvent } = api;
        api.setGridOption = (key, value): void => {
            if (key === 'columnTypes' || key === 'postSortRows' || key === 'processRowPostCreate') {
                updateGridOptions(this.composeOptions({ [key]: value }));
            } else {
                setGridOption(key, value);
            }
        };
        api.updateGridOptions = (options): void => updateGridOptions(this.composeOptions(options));
        // ag-grid-angular 35 sends changed Angular inputs through dispatchEvent.
        api.dispatchEvent = (event: AgEvent & { options?: ManagedGridOptions<T> }): void => {
            if (event.type === 'gridOptionsChanged' && event.options) {
                const update = { ...event, options: this.composeOptions(event.options) };
                dispatchEvent(update);
            } else {
                dispatchEvent(event);
            }
        };
        this.destroyRef.onDestroy(() => {
            trees.delete(api);
            Object.assign(api, { setGridOption, updateGridOptions, dispatchEvent });
        });
    }

    private composeOptions(options: ManagedGridOptions): ManagedGridOptions<T> {
        if (!('columnTypes' in options || 'postSortRows' in options || 'processRowPostCreate' in options)) {
            return options;
        }
        const result: ManagedGridOptions<T> = { ...options };
        const { postSortRows, processRowPostCreate } = options;
        if ('columnTypes' in options) result.columnTypes = { ...options.columnTypes, kbqTreeData: treeColumn };
        if ('postSortRows' in options) result.postSortRows = this.composeSort(postSortRows);
        if ('processRowPostCreate' in options) result.processRowPostCreate = this.composeRow(processRowPostCreate);
        return result;
    }

    /** Opens or closes a branch without changing its descendants' expansion state. */
    setExpanded(id: string, expanded: boolean): void {
        const { api } = this.grid;
        if (api.isRowDataEmpty()) {
            if (expanded === this.expandedByDefault) this.pendingExpansion.delete(id);
            else this.pendingExpansion.add(id);
            return;
        }
        if ((this.overrides.get(id) ?? this.expandedByDefault) === expanded || !api.getRowNode(id)) return;
        if (expanded === this.expandedByDefault) this.overrides.delete(id);
        else this.overrides.set(id, expanded);
        api.refreshClientSideRowModel('sort');
    }

    /** Expands every branch, including descendants hidden by collapsed parents. */
    expandAll(): void {
        this.setAll(true);
    }

    /** Collapses every branch at every level. */
    collapseAll(): void {
        this.setAll(false);
    }

    private setAll(expanded: boolean): void {
        this.pendingExpansion.clear();
        if (expanded === this.expandedByDefault && !this.overrides.size) return;
        this.expandedByDefault = expanded;
        this.overrides.clear();
        if (!this.grid.api.isRowDataEmpty()) this.grid.api.refreshClientSideRowModel('sort');
    }

    private toggle(id: string): void {
        this.setExpanded(id, !this.rows().get(id)?.expanded);
    }

    private handleTab(event: KeyboardEvent, target: HTMLElement): boolean {
        const cell = target.closest<HTMLElement>('.ag-cell');
        const tree = cell?.querySelector('.kbq-ag-grid-tree-cell');
        if (!cell || !tree || (target !== cell && !tree.contains(target))) return false;

        // Native :disabled accounts for disabled fieldsets and their first legend.
        const controls = Array.from(tree.querySelectorAll<HTMLElement>(':not(:disabled)')).filter(
            (element) => this.interactivity.isFocusable(element) && this.interactivity.isTabbable(element)
        );
        // Positive tabindex values apply across the document. Keep their order local to this cell.
        const hasPositiveTabIndex = controls.some((control) => control.tabIndex > 0);
        if (hasPositiveTabIndex) {
            const order = (control: HTMLElement): number =>
                control.tabIndex > 0 ? control.tabIndex : Number.MAX_SAFE_INTEGER;
            controls.sort((a, b) => order(a) - order(b));
        }

        // The toggle precedes the label and can receive pointer focus despite tabindex="-1".
        const stops = [cell, ...controls];
        const index = target.classList.contains('kbq-ag-grid-tree-toggle') ? 0 : stops.indexOf(target);
        if (index === -1) return false;
        const next = index + (event.shiftKey ? -1 : 1);
        if (next < 0 || next >= stops.length) return false;
        if (next === 0 || hasPositiveTabIndex) {
            event.preventDefault();
            stops[next].focus();
        }
        return true;
    }

    private handleKey({ node, event, editing }: SuppressKeyboardEventParams): boolean {
        if (editing) return false;
        const { target } = event;
        if (target instanceof HTMLElement && this.branchLabelTemplate()) {
            if (event.key === 'Tab') return this.handleTab(event, target);
            if (target.isContentEditable || target.closest('input, select, textarea')) return true;
            if (event.key === 'Enter' && target.closest('a[href]')) return true;
        }
        const button = target instanceof Element ? target.closest('button') : null;
        if (button && !button.classList.contains('kbq-ag-grid-tree-toggle')) return false;
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || node.id == null) {
            return false;
        }

        const expanded = this.rows().get(node.id)?.expanded;
        if (expanded === undefined) return false;
        const rtl = this.grid.api.getGridOption('enableRtl');
        const expandKey = rtl ? 'ArrowLeft' : 'ArrowRight';
        const collapseKey = rtl ? 'ArrowRight' : 'ArrowLeft';
        if (event.key !== 'Enter' && event.key !== (expanded ? collapseKey : expandKey)) return false;

        event.preventDefault();
        this.toggle(node.id);
        return true;
    }

    /**
     * AG Grid has already applied filters, comparators and multi-column sorting. Bucket in that
     * order, then walk parent first. Only the display list changes, so collapsed descendants
     * keep their row nodes and selection. Use an explicit stack for deep trees.
     */
    private orderRows(nodes: IRowNode<T>[], api: GridApi<T>): void {
        // The initial sort runs before Angular assigns grid.api and creates the first cells.
        trees.set(api, this.bindings);
        if (nodes.length && !this.releaseSelection) {
            this.releaseSelection = kbqBindTreeSelectionRange(
                nodes[0],
                { api, hiddenAt: (id) => this.rows().get(id)?.hiddenAt },
                this.range
            );
        }
        // gridReady can precede the first response from an asynchronous data source.
        if (this.pendingExpansion.size && !api.isRowDataEmpty()) {
            for (const id of this.pendingExpansion) this.overrides.set(id, !this.expandedByDefault);
            this.pendingExpansion.clear();
        }
        for (const id of this.overrides.keys()) {
            if (!api.getRowNode(id)) this.overrides.delete(id);
        }
        const ids = new Set(nodes.map((node) => node.id));
        const getParentId = this.getParentId();
        const children = new Map<string, IRowNode<T>[]>();
        const roots: IRowNode<T>[] = [];

        for (const node of nodes) {
            const parent = node.data == null ? null : getParentId(node.data);
            if (parent == null || !ids.has(parent)) {
                roots.push(node);
            } else {
                const siblings = children.get(parent) ?? [];
                siblings.push(node);
                children.set(parent, siblings);
            }
        }

        const rows = new Map<string, TreeRow>();
        const stack = roots.reverse().map((node) => ({ node, level: 1, visible: true }));
        const visibleNodes: IRowNode<T>[] = [];

        while (stack.length) {
            const { node, level, visible } = stack.pop()!;
            const id = node.id!;
            if (rows.has(id)) continue;

            const descendants = children.get(id);
            const expanded = descendants && (this.overrides.get(id) ?? this.expandedByDefault);
            rows.set(id, { level, expanded, hiddenAt: visible ? undefined : visibleNodes.length });
            if (visible) visibleNodes.push(node);
            if (!descendants) continue;
            for (let i = descendants.length - 1; i >= 0; i--) {
                stack.push({ node: descendants[i], level: level + 1, visible: visible && !!expanded });
            }
        }

        // A cycle has no root. Keep its records accessible as flat rows.
        if (rows.size < nodes.length) {
            for (const node of nodes) {
                if (rows.has(node.id!)) continue;
                visibleNodes.push(node);
                rows.set(node.id!, { level: 1 });
            }
        }

        nodes.length = 0;
        for (const node of visibleNodes) nodes.push(node);
        this.rows.set(rows);
    }

    private registerRow({ node, eRow, ePinnedLeftRow, ePinnedRightRow }: ProcessRowParams<T>): void {
        if (node.id == null || node.rowPinned) return;
        for (const element of [eRow, ePinnedLeftRow, ePinnedRightRow]) {
            if (!element) continue;
            this.rendered.set(element, node);
            this.updateAria(element, node);
        }
    }

    // Pinning can replace individual containers without virtualRowRemoved. Only visit live
    // elements created for this grid. Weak keys allow detached elements to be collected.
    private updateRenderedRows(): void {
        this.host.querySelectorAll<HTMLElement>('.ag-row').forEach((element) => {
            const node = this.rendered.get(element);
            if (node) this.updateAria(element, node);
        });
    }

    private updateAria(element: HTMLElement, node: IRowNode<T>): void {
        const row = node.id == null ? undefined : this.rows().get(node.id);
        if (!row) return;
        element.setAttribute('aria-level', String(row.level));
        if (row.expanded === undefined) element.removeAttribute('aria-expanded');
        else element.setAttribute('aria-expanded', String(row.expanded));
    }
}
