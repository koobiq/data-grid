import { booleanAttribute, DestroyRef, Directive, ElementRef, inject, input, NgZone } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AgGridAngular } from 'ag-grid-angular';
import { GridApi, IRowNode } from 'ag-grid-community';
import { KbqAgGridSelectionRange } from './selection-range';

/**
 * Directive that enables selecting/deselecting a range of rows by holding Shift and clicking a row's selection checkbox.
 *
 * Overrides the default AG Grid Shift+Click behavior on checkboxes.
 *
 * @example
 * ```html
 * <ag-grid-angular kbqAgGridTheme kbqAgGridSelectRowsByShiftClick />
 * ```
 */
@Directive({
    standalone: true,
    selector: 'ag-grid-angular[kbqAgGridSelectRowsByShiftClick]',
    providers: [KbqAgGridSelectionRange]
})
export class KbqAgGridSelectRowsByShiftClick {
    private readonly grid = inject(AgGridAngular);
    private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly destroyRef = inject(DestroyRef);
    private readonly zone = inject(NgZone);

    /** Indicates whether the directive is enabled. */
    readonly enabled = input(true, { transform: booleanAttribute, alias: 'kbqAgGridSelectRowsByShiftClick' });

    private readonly range = inject(KbqAgGridSelectionRange, { self: true });

    constructor() {
        this.grid.gridReady.pipe(takeUntilDestroyed()).subscribe(({ api }) => this.init(api));
    }

    private init(api: GridApi): void {
        const root = this.elementRef.nativeElement;

        const isRangeCheckbox = (target: EventTarget | null): target is Element => {
            if (!this.enabled() || !(target instanceof Element) || !target.closest('.ag-selection-checkbox'))
                return false;
            if (target.closest('ag-grid-angular') !== root) return false;
            const selection = api.getGridOption('rowSelection');
            return typeof selection === 'object' ? selection.mode === 'multiRow' : selection === 'multiple';
        };

        const mouseDownHandler = (event: MouseEvent): void => {
            if (!event.shiftKey || !isRangeCheckbox(event.target)) return;

            event.preventDefault();
        };

        const handler = (event: MouseEvent): void => {
            const { target } = event;
            if (!isRangeCheckbox(target)) return;

            const rowIndexStr = target.closest('[row-index]')?.getAttribute('row-index');

            if (rowIndexStr == null) return;

            const rowIndex = parseInt(rowIndexStr, 10);

            if (isNaN(rowIndex)) return;

            const targetNode = api.getDisplayedRowAtIndex(rowIndex);
            if (!targetNode?.selectable || targetNode.id == null) return;

            if (!event.shiftKey) {
                this.range.start(targetNode, !targetNode.isSelected());
                return;
            }

            event.stopPropagation();

            this.range.syncTreeOrigin?.();
            const { anchor } = this.range;
            const origin = anchor?.rowIndex ?? (anchor?.id == null ? undefined : api.getRowNode(anchor.id)?.rowIndex);
            const anchorIndex = origin ?? rowIndex;
            const rangeStart = Math.min(anchorIndex, rowIndex);
            const rangeEnd = Math.max(anchorIndex, rowIndex);
            const totalRows = api.getDisplayedRowCount();

            const rangeNodes: IRowNode[] = [];

            for (let i = rangeStart; i <= rangeEnd; i++) {
                if (i >= 0 && i < totalRows) {
                    const node = api.getDisplayedRowAtIndex(i);

                    if (node?.selectable && node.id != null) rangeNodes.push(node);
                }
            }

            const allSelected = rangeNodes.every((node) => node.isSelected());
            const shouldSelect = !allSelected && (origin == null || this.range.intent);

            this.range.start(targetNode, !shouldSelect);
            targetNode.setSelected(!!targetNode.isSelected());
            api.setNodesSelected({
                nodes: rangeNodes,
                newValue: shouldSelect,
                source: 'checkboxSelected'
            });
        };

        this.zone.runOutsideAngular(() => {
            root.addEventListener('mousedown', mouseDownHandler, true);
            root.addEventListener('click', handler, true);
        });
        this.destroyRef.onDestroy(() => {
            root.removeEventListener('mousedown', mouseDownHandler, true);
            root.removeEventListener('click', handler, true);
        });
    }
}
