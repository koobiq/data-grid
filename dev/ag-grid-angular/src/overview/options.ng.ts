import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { DevOverviewGrid } from './grid.ng';
import { DevOverviewPanel } from './panel.ng';

type DevOptionGroup = {
    title: string;
    options: {
        label: string;
        description: string;
        api: string;
        key: keyof DevOverviewGrid['options'];
        testId?: string;
    }[];
};

@Component({
    standalone: true,
    imports: [DevOverviewPanel, FormsModule],
    selector: 'dev-overview-options',
    templateUrl: './options.ng.html',
    styleUrl: './options.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevOverviewOptions {
    /** Grid whose live settings and saved state this panel controls. */
    readonly grid = input.required<DevOverviewGrid>();

    protected readonly optionColumns: DevOptionGroup[][] = [
        [
            {
                title: 'Appearance',
                options: [
                    {
                        key: 'lightTheme',
                        label: 'Light Theme',
                        description: 'Switch between the light and dark Koobiq themes.',
                        api: '.kbq-light / .kbq-dark',
                        testId: 'e2eLightThemeToggle'
                    },
                    {
                        key: 'columnHoverHighlight',
                        label: 'Column Hover Highlight',
                        description: 'Highlight the entire column under the pointer.',
                        api: 'columnHoverHighlight'
                    },
                    {
                        key: 'tooltip',
                        label: 'Tooltip',
                        description: 'Hover over a cell or header to see its full text.',
                        api: 'colDef.tooltipField / colDef.headerTooltip',
                        testId: 'e2eTooltipToggle'
                    },
                    {
                        key: 'animateRows',
                        label: 'Animate Rows',
                        description: 'Animate rows as they move after sorting or filtering.',
                        api: 'animateRows'
                    },
                    {
                        key: 'loading',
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
                        key: 'checkboxes',
                        label: 'Checkboxes',
                        description:
                            'Show a checkbox on each row. In multi-select mode, the header checkbox selects all rows.',
                        api: 'rowSelection.checkboxes'
                    },
                    {
                        key: 'multipleRowSelection',
                        label: 'Multiple Row Selection',
                        description: 'Select more than one row at a time. Switching modes clears the selection.',
                        api: 'rowSelection.mode'
                    },
                    {
                        key: 'enableClickSelection',
                        label: 'Click to Select',
                        description: 'Select a row by clicking a cell in it.',
                        api: 'rowSelection.enableClickSelection'
                    },
                    {
                        key: 'cellTextSelection',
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
                        key: 'resizable',
                        label: 'Resizable Columns',
                        description: 'Drag a header divider to change the column width.',
                        api: 'defaultColDef.resizable'
                    },
                    {
                        key: 'suppressMovable',
                        label: 'Prevent Column Dragging',
                        description: 'Keep headers from being dragged to a new position.',
                        api: 'defaultColDef.suppressMovable'
                    },
                    {
                        key: 'lockPosition',
                        label: 'Lock Column Positions',
                        description: 'Keep columns in place even when other columns move around them.',
                        api: 'defaultColDef.lockPosition'
                    },
                    {
                        key: 'lockPinned',
                        label: 'Lock Pinning',
                        description: 'Prevent pinning or unpinning by dragging. Toggling this clears existing pins.',
                        api: 'defaultColDef.lockPinned'
                    },
                    {
                        key: 'pinFirstColumn',
                        label: 'Pin First Column',
                        description: 'Keep the ID column visible on the left as you scroll.',
                        api: 'colDef.pinned = "left"',
                        testId: 'e2ePinFirstColumnToggle'
                    },
                    {
                        key: 'pinLastColumn',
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
                        key: 'filter',
                        label: 'Filter',
                        description: 'Filter rows from a column header. Required while Floating Filter is on.',
                        api: 'defaultColDef.filter',
                        testId: 'e2eFilterToggle'
                    },
                    {
                        key: 'floatingFilter',
                        label: 'Floating Filter',
                        description: 'Show filter fields below the headers. Toggling this clears active filters.',
                        api: 'defaultColDef.floatingFilter',
                        testId: 'e2eFloatingFilterToggle'
                    },
                    {
                        key: 'sortable',
                        label: 'Sortable Columns',
                        description:
                            'Click headers to sort by one or more columns. Toggling this clears the sort order.',
                        api: 'defaultColDef.sortable'
                    },
                    {
                        key: 'pagination',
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
                        key: 'editable',
                        label: 'Editable Cell',
                        description: 'Double-click a cell to edit it. The incident ID stays read-only.',
                        api: 'defaultColDef.editable'
                    },
                    {
                        key: 'rowDrag',
                        label: 'Row Drag',
                        description: 'Drag the handle next to an incident ID to move one or more rows.',
                        api: 'rowDragManaged / rowDragMultiRow'
                    },
                    {
                        key: 'suppressMoveWhenRowDragging',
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
                        key: 'suppressCellFocus',
                        label: 'Disable Cell Focus',
                        description:
                            'Prevent cells from receiving focus and disable keyboard navigation between cells.',
                        api: 'suppressCellFocus'
                    },
                    {
                        key: 'disableCellFocusStyles',
                        label: 'Hide Cell Focus Outline',
                        description: 'Hide the outline while keeping keyboard navigation available.',
                        api: 'kbqAgGridThemeDisableCellFocusStyles'
                    },
                    {
                        key: 'selectRowsByShiftArrow',
                        label: 'Select Rows by Shift+Arrow',
                        description: 'Press Shift+↑ or Shift+↓ to extend the row selection.',
                        api: 'kbqAgGridSelectRowsByShiftArrow',
                        testId: 'e2eSelectRowsByShiftArrowToggle'
                    },
                    {
                        key: 'toNextRowByTab',
                        label: 'Move Down with Tab',
                        description: 'Press Tab to move down one row in the same column. Shift+Tab moves up.',
                        api: 'kbqAgGridToNextRowByTab',
                        testId: 'e2eToNextRowByTabToggle'
                    },
                    {
                        key: 'selectRowsByCtrlClick',
                        label: 'Select Row by Ctrl+Click',
                        description: 'Ctrl+click a row to toggle its selection. Use Command on macOS.',
                        api: 'kbqAgGridSelectRowsByCtrlClick',
                        testId: 'e2eSelectRowsByCtrlClickToggle'
                    },
                    {
                        key: 'selectRowsByShiftClick',
                        label: 'Select Rows by Shift+Click',
                        description: 'Shift+click a checkbox to select or clear a range of rows.',
                        api: 'kbqAgGridSelectRowsByShiftClick',
                        testId: 'e2eSelectRowsByShiftClickToggle'
                    },
                    {
                        key: 'copyByCtrlC',
                        label: 'Copy by Ctrl+C',
                        description: 'Copy selected rows to the clipboard. Use Command+C on macOS.',
                        api: 'kbqAgGridCopyByCtrlC',
                        testId: 'e2eCopyByCtrlCToggle'
                    }
                ]
            }
        ]
    ];
}
