import { GridApi, IRowNode, SelectionEventSourceType } from 'ag-grid-community';

/** Shared by the tree's keyboard handling and the optional checkbox directive on the same grid. */
export class KbqAgGridSelectionRange {
    /** Keep the node, since filtering or collapsing can reuse its index for a different record. */
    anchor?: IRowNode;
    /** Selection state to apply on the next custom Shift+click. */
    intent = true;
    /** Resolve the native origin before a custom checkbox gesture on a tree. */
    syncTreeOrigin?: () => void;

    /** Starts a new range at the user or API selection origin. */
    start(node: IRowNode, intent: boolean): void {
        this.anchor = node;
        this.intent = intent;
    }
}

type NativeRange = {
    selectAll: boolean;
    getRoot: () => IRowNode | undefined;
    getEnd: () => IRowNode | undefined;
    getRange: () => IRowNode[];
    setRoot: (node: IRowNode) => void;
    setEndRange: (node: IRowNode) => void;
    reset: () => void;
};

function isNativeRange(value: unknown): value is NativeRange {
    return (
        typeof value === 'object' &&
        value !== null &&
        typeof Reflect.get(value, 'selectAll') === 'boolean' &&
        ['getRoot', 'getEnd', 'getRange', 'setRoot', 'setEndRange', 'reset'].every(
            (key) => typeof Reflect.get(value, key) === 'function'
        )
    );
}

type SelectionService = {
    selectionCtx?: unknown;
    handleSelectionEvent: (
        event: MouseEvent | KeyboardEvent,
        node: IRowNode,
        source: SelectionEventSourceType
    ) => number;
};

type TreeDisplay = {
    api: GridApi;
    hiddenAt: (id: string) => number | undefined;
};

function refreshRange(range: NativeRange, node: IRowNode, { api, hiddenAt }: TreeDisplay): void {
    // AG Grid's reset() clears the endpoints but keeps selectAll. Its next Shift gesture
    // would otherwise start at row zero and clear even the selected rows outside the display.
    if (range.selectAll && api.getSelectedNodes().some((selected) => selected.rowIndex == null)) {
        range.selectAll = false;
    }
    const root = range.getRoot();
    if (root?.rowIndex == null) {
        range.reset();
        return;
    }
    let end = range.getEnd();
    if (end?.rowIndex == null) {
        // Keep the old range's visible portion so shrinking it can deselect rows beyond
        // the new target. Pick the edge facing the origin in either selection direction.
        const position = end?.id == null ? undefined : hiddenAt(end.id);
        if (position == null) {
            range.setRoot(root);
            return;
        }
        end = api.getDisplayedRowAtIndex(root.rowIndex < position ? position - 1 : position);
        if (!end) return;
    }

    range.setEndRange(end);
    // Native truncation assumes its target is already selected. A newly revealed
    // target inside the previous range must go through the grid's extension path.
    if (!node.isSelected()) {
        const previous = range.getRange();
        const index = previous.indexOf(node);
        if (index !== -1) previous.splice(index, 1);
    }
}

/**
 * AG Grid 35 calls the selection service after checking the consumer's event suppression
 * callbacks. A capturing DOM listener runs too early, and rowSelected misses no-op selections.
 * Keep the version-specific adapter on this grid only and restore it on destruction.
 */
export function kbqBindTreeSelectionRange(
    row: IRowNode & { beans?: { selectionSvc?: SelectionService } },
    display: TreeDisplay,
    custom: KbqAgGridSelectionRange | null
): (() => void) | undefined {
    const service = row.beans?.selectionSvc;
    const range = service?.selectionCtx;
    if (!service || typeof service.handleSelectionEvent !== 'function' || !isNativeRange(range)) return undefined;

    if (custom) {
        custom.syncTreeOrigin = (): void => {
            const origin = range.getRoot();
            if (origin?.rowIndex == null) custom.anchor = undefined;
            else if (custom.anchor !== origin) custom.start(origin, !!origin.isSelected());
        };
    }

    const original = service.handleSelectionEvent;
    service.handleSelectionEvent = (event, node, source): number => {
        const selection = display.api.getGridOption('rowSelection');
        const multiple = selection === 'multiple' || (typeof selection === 'object' && selection.mode === 'multiRow');
        // Legacy grids still handle Shift+click when only deselection is enabled.
        const clickEnabled =
            typeof selection === 'object'
                ? selection.enableClickSelection
                : !display.api.getGridOption('suppressRowClickSelection') ||
                  !display.api.getGridOption('suppressRowDeselection');
        if (multiple && node.selectable && (source !== 'rowClicked' || clickEnabled)) {
            if (custom && source !== 'checkboxSelected') custom.anchor = undefined;
            if (event.shiftKey) refreshRange(range, node, display);
        }
        return original.call(service, event, node, source);
    };
    return () => {
        service.handleSelectionEvent = original;
        if (custom) custom.syncTreeOrigin = undefined;
    };
}
