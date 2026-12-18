# @koobiq/ag-grid-angular-theme

[![NPM Version](https://img.shields.io/npm/v/%40koobiq%2Fag-grid-angular-theme?label=%40koobiq%2Fag-grid-angular-theme&link=https%3A%2F%2Fwww.npmjs.com%2Fpackage%2F%40koobiq%2Fag-grid-angular-theme)](https://www.npmjs.com/package/@koobiq/ag-grid-angular-theme)

The package provides a theme for the [ag-grid-angular@^35.1.0](https://www.ag-grid.com/archive/35.3.1/angular-data-grid/) (see [overview](https://data-grid-next.web.app/)).

Navigation:

- [Installation](#installation)
- [Usage](#usage)
- [Settings Menu](#settings-menu)
- [Tree Data](#tree-data)
- [Expandable Rows](#expandable-rows)
- [Custom Keyboard Shortcuts](#custom-keyboard-shortcuts)
- [State Persistence](#state-persistence)
- [Loading and Load Failures](#loading-and-load-failures)
- [Development](#development)

## Installation

```bash
npm install @koobiq/ag-grid-angular-theme@^35 ag-grid-community@^35.1.0 ag-grid-angular@^35.1.0
```

## Usage

Setup your main [`styles.scss`](/dev/ag-grid-angular/src/styles.scss) file:

```scss
// Import theme
@use '@koobiq/ag-grid-angular-theme';

// Import @koobiq/icons
// https://github.com/koobiq/icons
@use '@koobiq/icons/fonts/kbq-icons';

// Import @koobiq/design-tokens
// https://github.com/koobiq/design-tokens
@use '@koobiq/design-tokens/web/css-tokens';
@use '@koobiq/design-tokens/web/css-tokens-light';
@use '@koobiq/design-tokens/web/css-tokens-dark';
@use '@koobiq/design-tokens/web/css/components/skeleton.css';

// Import Inter font
// https://koobiq.io/en/main/typography/overview#installing-fonts
@import '@fontsource/inter/400.css';
@import '@fontsource/inter/500.css';
@import '@fontsource/inter/600.css';
@import '@fontsource/inter/700.css';
@import '@fontsource/inter/400-italic.css';
@import '@fontsource/inter/500-italic.css';
```

Apply the theme for `<ag-grid-angular>` in your template:

```ts
import { KbqAgGridTheme } from '@koobiq/ag-grid-angular-theme';
import { AgGridModule } from 'ag-grid-angular';

@Component({
    imports: [AgGridModule, KbqAgGridTheme],
    template: `<ag-grid-angular kbqAgGridTheme />`
})
```

The selection checkbox column defaults to 36px. You can bind `[selectionColumnDef]` to a signal or a `computed()`.
Each new object replaces your previous settings. Set `width` to override the default. The column respects `minWidth` and `maxWidth`.
`kbqAgGridRowGroup` and `kbqAgGridInfiniteSelection` keep their checkbox renderers across these changes.
With row grouping, your `cellRendererSelector` still applies to data rows.

With `kbqAgGridTheme`, users can reorder columns by dragging their headers. Dragging a header outside the grid
keeps the column visible, even when the [settings menu](#settings-menu) is available. To allow hiding columns
this way, set `[suppressDragLeaveHidesColumns]="false"` on `<ag-grid-angular>`. The input takes precedence over
`gridOptions`, which in turn overrides the value set with `provideGlobalGridOptions`.

### Settings menu

`kbqAgGridSettingsMenu` adds a table settings button to the grid header. Nested levels open in place of the list,
with a back button in the header.

```ts
import { KbqAgGridSettingsMenu, KbqAgGridTheme } from '@koobiq/ag-grid-angular-theme';

@Component({
    imports: [AgGridModule, KbqAgGridTheme, KbqAgGridSettingsMenu],
    template: `<ag-grid-angular kbqAgGridTheme kbqAgGridSettingsMenu />`
})
```

By default the menu contains two items:

| Item      | Factory                              | Lets the user                                            |
| --------- | ------------------------------------ | -------------------------------------------------------- |
| `Columns` | `kbqAgGridSettingsMenuColumnsItem()` | Show, hide, pin and reorder columns                      |
| `Sorting` | `kbqAgGridSettingsMenuSortItem()`    | Sort by several columns, change direction and sort order |

- `Reset to default` restores the columns or the sorting from the column definitions.
- The sorting screen lists only sortable columns. A column whose `sortingOrder` has a single direction cannot change
  it, and with `suppressMultiSort` only one column can be sorted.
- Columns with an icon-only header are named after `headerTooltip`.

#### Custom items

Pass `kbqAgGridSettingsMenuItems` to reorder or drop the built-in items and add your own:

```ts
export class MyGrid {
    readonly density = signal<'compact' | 'normal'>('normal');

    readonly items: KbqAgGridSettingsMenuItems = [
        kbqAgGridSettingsMenuColumnsItem(),
        kbqAgGridSettingsMenuSortItem(),
        kbqAgGridSettingsMenuSeparator(),
        {
            id: 'density',
            label: 'Density',
            icon: 'kbq-bars-sort-center_16',
            mode: 'single',
            value: this.density,
            items: (['compact', 'normal'] as const).map((density) => ({
                id: density,
                label: density,
                checked: computed(() => this.density() === density),
                keepOpen: true,
                action: () => this.density.set(density)
            }))
        },
        {
            id: 'refresh',
            label: 'Refresh',
            icon: 'kbq-arrows-rotate_16',
            action: (api) => api.refreshCells({ force: true })
        }
    ];
}
```

| Property                          | Description                                                                                    |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| `id`, `label`, `icon`             | Identifier, title and a [@koobiq/icons](https://github.com/koobiq/icons) class                 |
| `value`, `valueSuffix`, `counter` | Value, text kept after a truncated value (e.g. `↑`) and `+N` counter to the right of the title |
| `items`, `mode`                   | Nested list; with `mode: 'single'` it becomes a single-value selector marked by `checked`      |
| `screen`, `screenTitle`           | Nested level rendered by your component                                                        |
| `action`, `keepOpen`              | Handler of a leaf item; the menu closes after it unless `keepOpen` is set                      |
| `reset`                           | Handler of the `Reset to default` button of the nested level                                   |
| `disabled`, `hidden`              | Item state                                                                                     |

`label`, `screenTitle`, `value`, `valueSuffix`, `counter`, `checked`, `disabled` and `hidden` accept a value, a signal or a
function `(api, labels) => value`. Functions are re-evaluated when the menu opens and when columns or sorting change; use
signals for other state.

The factories of the built-in items accept overrides of these properties, e.g.
`kbqAgGridSettingsMenuSortItem({ hidden: true })`.

If the menu has a single item with a nested level, the button opens that level directly. A menu of
`kbqAgGridSettingsMenuColumnsItem()` alone replaces the deprecated `kbqAgGridColumnMenu`, which will be removed in the
next major release.

#### Custom screen

A `screen` component receives `KBQ_AG_GRID_SETTINGS_MENU_PARAMS`: the grid `api`, `back()`, `close()` and
`setResetHandler()`, which shows the `Reset to default` button and returns a function that hides it.

```ts
@Component({
    selector: 'my-screen',
    standalone: true,
    template: '<button (click)="params.close()">Close</button>'
})
export class MyScreen {
    protected readonly params = inject(KBQ_AG_GRID_SETTINGS_MENU_PARAMS);

    constructor() {
        inject(DestroyRef).onDestroy(this.params.setResetHandler(() => this.params.api.resetColumnState()));
    }
}
```

The menu does not handle `←` and `Esc` in text fields or when the screen calls `event.preventDefault()`, and clicks
in CDK overlays opened from the screen do not close it.

#### Keyboard

| Key                 | Action                                                                  |
| ------------------- | ----------------------------------------------------------------------- |
| `↓` `↑`             | Move between items                                                      |
| `Enter` `Space`     | Activate the item                                                       |
| `→`                 | Open the nested level                                                   |
| `←`                 | Return to the previous level                                            |
| `Esc`               | Return to the previous level, close the menu at the root                |
| `Tab` `Shift + Tab` | Move between the header buttons and the current item or screen controls |

#### Labels

The default labels are Russian. Pass `KBQ_AG_GRID_SETTINGS_MENU_LABELS_EN` or your own strings to the
`kbqAgGridSettingsMenuLabels` input or `kbqAgGridSettingsMenuLabelsProvider()`. The columns screen takes its labels from
`kbqAgGridColumnMenuLabelsProvider()`.

### Tree data

Use `kbqAgGridTreeData` when records already describe a hierarchy, such as folders and files. Each parent is a
regular data row with its own cell values and checkbox. For grouping flat records by shared column values, use
`kbqAgGridRowGroup` instead. Use one of these directives per grid.

The directive works with the AG Grid Community client-side row model. Supply the entire flat array through
`rowData`, a stable unique string ID through `getRowId` and a function returning the parent ID through
`kbqAgGridTreeData`. Return `null` or `undefined` for roots. Names can repeat and children can precede their parents.
Register `AllCommunityModule` for the example below. With individual modules, the basic tree requires
`ClientSideRowModelModule`. Add `RowSelectionModule` for checkboxes, `ColumnApiModule` and `EventApiModule` for the
theme and settings menu, and `ScrollApiModule` for pinned column overflow.
The directive adds `ClientSideRowModelApiModule` and `RowApiModule` to this grid, preserving any modules you supply.

```ts
import { Component } from '@angular/core';
import { KbqAgGridSettingsMenu, KbqAgGridTheme, KbqAgGridTreeData } from '@koobiq/ag-grid-angular-theme';
import { AgGridModule } from 'ag-grid-angular';
import { ColDef, GetRowIdFunc } from 'ag-grid-community';

type FileEntry = { id: string; parentId?: string; name: string; size: number };

@Component({
    standalone: true,
    imports: [AgGridModule, KbqAgGridTheme, KbqAgGridTreeData, KbqAgGridSettingsMenu],
    template: `
        <ag-grid-angular
            #tree="kbqAgGridTreeData"
            kbqAgGridTheme
            kbqAgGridSettingsMenu
            [kbqAgGridTreeData]="getParentId"
            [getRowId]="getRowId"
            [rowData]="files"
            [columnDefs]="columns"
            [rowSelection]="{ mode: 'multiRow' }"
            (gridReady)="tree.setExpanded('work', true)"
        />
    `
})
export class FileGrid {
    protected readonly getRowId: GetRowIdFunc<FileEntry> = ({ data }) => data.id;
    protected readonly getParentId = (file: FileEntry) => file.parentId;
    protected readonly columns: ColDef<FileEntry>[] = [
        { field: 'name', type: 'kbqTreeData', lockVisible: true },
        { field: 'size' }
    ];
    protected readonly files: FileEntry[] = [
        { id: 'work', name: 'Work', size: 42 },
        { id: 'report', parentId: 'work', name: 'Report.pdf', size: 42 }
    ];
}
```

- Set `type: 'kbqTreeData'` on one column. Its renderer displays the formatted value, indentation and a toggle for
  parents. Keep the column visible and leave its `cellRenderer` and `suppressKeyboardEvent` to the directive.
- To customize the content after the chevron, pass an Angular template to `[kbqAgGridTreeDataBranchLabelTemplate]`.
  The template receives the parent row as its implicit value, the formatted `label` and the boolean `expanded` state.
  Leaves keep their plain text. Tab moves from the cell through the template's controls to the next cell.
  Shift+Tab on the first control returns focus to the cell. Enter on the cell itself still toggles the branch.
- The directive defaults `ensureDomOrder` to `true` so screen readers encounter rows in their displayed order.
  An explicit grid setting takes precedence.
- Branches start collapsed. Click a chevron or press Enter in the tree cell to toggle it. Right opens a closed branch
  and Left closes an open one. In RTL mode, Left opens and Right closes. Collapsing a branch preserves nested
  expansion and selected rows.
- When a selection starts inside a branch that is later collapsed, Shift+click on a checkbox or Shift+Space on a
  focused cell starts a new range. If only the end of the range is hidden, the next Shift action extends the
  range from the visible starting row. In both cases, the hidden rows keep their selection.
  To export all selected rows to CSV, including collapsed and filtered-out rows, use
  `api.exportDataAsCsv({ onlySelectedAllPages: true })` with `CsvExportModule`. The default filtered and sorted
  export with `onlySelected: true` skips collapsed descendants.
- `kbqAgGridRowDetail` can display its own toggle in the tree column. To put the detail toggle in another column,
  set `kbqAgGridRowDetailToggleColumn` to that column's ID.
- The default [settings menu](#settings-menu) adds **Expand all** and **Collapse all**. With custom menu items, call
  `tree.expandAll()` and `tree.collapseAll()` from your actions. Use `tree.setExpanded(id, expanded)` for a single branch.
  When called on an empty grid, it applies to the first nonempty batch of rows.
- AG Grid sorts siblings within each parent. Its filters apply to individual rows. A matching row whose parent is
  missing or filtered out becomes a root. Supply acyclic links. Records unreachable because of a cycle appear as flat rows.

See the [file tree demo](/dev/ag-grid-angular/src/tests/tree-data.ng.ts) at `/e2e/tree-data` in the development app.

### Expandable rows

`kbqAgGridRowDetail` expands a row to show your own component below its cells — a nested grid, a code block, plain text. It does not need AG Grid Enterprise's Master Detail: the expanded part belongs to the row itself, so row indexes, row counts, selection, sorting, filtering, pagination and CSV export stay exactly as they are without the directive.

```ts
import { KBQ_AG_GRID_ROW_DETAIL_PARAMS, KbqAgGridRowDetail, KbqAgGridTheme } from '@koobiq/ag-grid-angular-theme';
import { AgGridModule } from 'ag-grid-angular';

@Component({
    template: `
        <div>{{ athlete }}</div>
    `
})
export class MyRowDetail {
    protected readonly athlete = (inject(KBQ_AG_GRID_ROW_DETAIL_PARAMS).data as { athlete: string }).athlete;
}

@Component({
    imports: [AgGridModule, KbqAgGridTheme, KbqAgGridRowDetail],
    template: `
        <ag-grid-angular
            kbqAgGridTheme
            kbqAgGridRowDetail
            [getRowId]="getRowId"
            [kbqAgGridRowDetailComponent]="detailComponent"
        />
    `
})
export class MyGrid {
    protected readonly detailComponent = MyRowDetail;
    protected readonly getRowId: GetRowIdFunc = ({ data }) => data.id;
}
```

| Input                            | Description                                                                                                                                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `kbqAgGridRowDetailComponent`    | Component rendered in the expanded part, or a function picking one per row (`null` makes the row non-expandable)                                                                                                                     |
| `kbqAgGridRowDetailSingleExpand` | Collapses the previously expanded row when another one is expanded. `true` by default, set it to `false` to keep several rows expanded                                                                                               |
| `kbqAgGridRowDetailFilled`       | Fills an expanded row with `--kbq-background-contrast-less` and stops it from reacting to hover, active, selection and focus. Collapsed rows keep the default states. `false` by default                                             |
| `kbqAgGridRowDetailSticky`       | Keeps the expanded part within the visible width of the grid: it stays put while the columns scroll and scrolls its own content when that does not fit. `true` by default, set it to `false` to stretch the part across every column |
| `kbqAgGridRowDetailToggleColumn` | `colId` of the column hosting the expand toggle. Defaults to the first non-pinned column                                                                                                                                             |
| `kbqAgGridRowDetailHeight`       | Fixed height (px) of the expanded part. By default the detail component's own host height is measured instead                                                                                                                        |
| `kbqAgGridRowDetailExpanded`     | Ids of the expanded rows, supports two-way binding                                                                                                                                                                                   |
| `kbqAgGridRowDetailLabels`       | Screen reader labels of the expand/collapse toggle. Russian by default, English preset is `KBQ_AG_GRID_ROW_DETAIL_LABELS_EN`                                                                                                         |
| `kbqAgGridRowDetailState`        | Key under which the expanded rows are persisted (see [State persistence](#state-persistence))                                                                                                                                        |
| `kbqAgGridRowDetailStateStore`   | Store keeping the persisted rows. Defaults to `KBQ_AG_GRID_ROW_DETAIL_STATE_STORE`, which is backed by `localStorage`                                                                                                                |

The component is created on expand and destroyed on collapse (with `animateRows` on, once the row has closed: the content stays in place while the row shrinks), and receives `{ api, node, data, rowIndex, collapse }` through the `KBQ_AG_GRID_ROW_DETAIL_PARAMS` token. `collapse()` closes the row from inside the component, e.g. from a close button, and hands focus back to the row's toggle. Its own host element defines the height of the expanded part, so a component that grows while loading its data grows the row with it. The expanded part is clipped to the row, so that with `animateRows` on it opens in step with the rows below sliding down: anything that has to spill out of it, such as a dropdown, belongs in an overlay. A nested grid places its own popups (menus, filters, tooltips) inside itself unless its `popupParent` is set, e.g. to `document.body`. Expanding and collapsing from your own UI goes through `#rowDetail="kbqAgGridRowDetail"`, which exposes `expand()`, `collapse()`, `toggle()` and `collapseAll()`. `reset()` collapses every row and drops the persisted state.

Keep in mind:

- Set `getRowId` — expanded rows are tracked by row id.
- A row that leaves the filtered set keeps its expanded state: the panel is only detached from the DOM, its component stays alive, and both come back once the row matches the filter again. Collapse it yourself when you want the opposite:

    ```ts
    onFilterChanged(rowDetail: KbqAgGridRowDetail, api: GridApi): void {
        for (const id of rowDetail.expanded()) {
            if (!api.getRowNode(id)?.displayed) rowDetail.collapse(id);
        }
    }
    ```

- Not supported with the infinite row model, which gives every row the same height.
- The toggle column must not use `cellRendererSelector`: AG Grid gives it precedence over the `cellRenderer` the directive injects, so the toggle would not be rendered.
- With pinned columns the expanded part spans the center (non-pinned) section only; the pinned sections of the row stay empty.
- Not combinable with `kbqAgGridRowGroup`: that directive rebuilds `columnDefs` from its own snapshot of your definitions, so the injected toggle would be rewritten on every grouping change.
- Not combinable with `kbqAgGridRowActions` while `kbqAgGridRowDetailSticky` is on: that directive floats its overlay into the same row, so the actions end up under the expanded part. Turn the sticky layout off to combine them.
- `kbqAgGridRowDetailSticky` is not supported with `domLayout="print"`, where AG Grid positions rows relatively and the offset of the expanded part collapses out of the row.

### Custom keyboard shortcuts

You can apply custom keyboard shortcuts by adding the corresponding directives to your `<ag-grid-angular>` component.

| Key             | Action                        | Directive                         |
| --------------- | ----------------------------- | --------------------------------- |
| `Tab`           | Move focus to the next row    | `kbqAgGridToNextRowByTab`         |
| `Shift + ↓↑`    | Select multiple rows          | `kbqAgGridSelectRowsByShiftArrow` |
| `Ctrl + Click`  | Select row                    | `kbqAgGridSelectRowsByCtrlClick`  |
| `Ctrl + C`      | Copy selected rows            | `kbqAgGridCopyByCtrlC`            |
| `Shift + Click` | Select/deselect range of rows | `kbqAgGridSelectRowsByShiftClick` |
| `Ctrl + A`      | Select all rows               | `kbqAgGridInfiniteSelection`      |

### State persistence

Directives for persisting and restoring grid state across page reloads.

| Directive                      | Saves                                 | Built-in stores                                                                                           |
| ------------------------------ | ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `kbqAgGridColumnState`         | Sort, column order, visibility, width | `KbqAgGridColumnStateLocalStorageStore` (default), `KbqAgGridColumnStateQueryParamsStore`                 |
| `kbqAgGridFilterState`         | Column filter models                  | `KbqAgGridFilterStateLocalStorageStore` (default), `KbqAgGridFilterStateQueryParamsStore`                 |
| `kbqAgGridQuickFilterState`    | Quick filter text                     | `KbqAgGridQuickFilterStateLocalStorageStore` (default), `KbqAgGridQuickFilterStateQueryParamsStore`       |
| `kbqAgGridExternalFilterState` | External filter value                 | `KbqAgGridExternalFilterStateLocalStorageStore` (default), `KbqAgGridExternalFilterStateQueryParamsStore` |
| `kbqAgGridRowSelectionState`   | Selected row ids                      | `KbqAgGridRowSelectionStateLocalStorageStore` (default), `KbqAgGridRowSelectionStateQueryParamsStore`     |
| `kbqAgGridRowFocusState`       | Focused cell (row id, column id)      | `KbqAgGridRowFocusStateLocalStorageStore` (default), `KbqAgGridRowFocusStateQueryParamsStore`             |
| `kbqAgGridRowDetail`           | Expanded row ids                      | `KbqAgGridRowDetailStateLocalStorageStore` (default), `KbqAgGridRowDetailStateQueryParamsStore`           |

`kbqAgGridRowSelectionState`, `kbqAgGridRowFocusState` and `kbqAgGridRowDetail` also need `getRowId` set on the grid, so that row identity survives a reload.

### Loading and load failures

Rows of a page the infinite row model is still loading have no data. Fill them with skeletons through `cellRendererSelector` — `KbqAgGridSkeletonCellRenderer` for your own columns, `KbqAgGridSkeletonSelectionCellComponent` for the selection column AG Grid generates:

```ts
readonly defaultColDef: ColDef = {
    cellRendererSelector: ({ data }) => (data === undefined ? { component: KbqAgGridSkeletonCellRenderer } : undefined)
};
```

Returning `undefined` leaves a loaded row to the column's own renderer. The theme stops at the renderers on purpose: AG Grid replaces a column definition wholesale on every new input reference, so a directive merging into one would be dropped without warning. `infiniteInitialRowCount` and `cacheOverflowSize`, both `1` by default, set how many skeleton rows appear before the first load and while the next page loads. Before the grid exists at all, `kbqAgGridLoadingOverlay` puts a grid-shaped placeholder in its place, sized by `kbqAgGridLoadingOverlayConfigProvider({ rows, cols, firstColWidth })`.

Under the theme a row without data ignores the pointer in any infinite grid, skeletons or not: it neither highlights on hover nor takes clicks, so keep anything interactive out of a loading cell. Full width rows are the exception, which is what keeps the retry link below clickable.

When a page fails, `kbqAgGridLoadError` replaces it with a full width error row carrying a retry link, which scrolls with the data, stays put during horizontal scrolling and spans the pinned columns. `failCallback()` raises no grid event, so the datasource reports the failure itself:

```ts
error: () => {
    params.failCallback();
    this.loadError().fail(params.startRow);
};
```

| Member                    | Description                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------- |
| `fail(startRow)`          | Replaces the failed page with the error row and stops the grid requesting more blocks. |
| `retry()`                 | Removes the error row and re-requests the failed page. Also bound to the retry link.   |
| `clear()`                 | Removes the error row without requesting anything, releasing the focus it held.        |
| `failedAtRow`             | Signal holding the index of the error row, or `null`.                                  |
| `kbqAgGridLoadErrorRetry` | Emitted after the cache has been refreshed.                                            |

Labels default to Russian; swap them with `kbqAgGridLoadErrorLabelsProvider(KBQ_AG_GRID_LOAD_ERROR_LABELS_EN)` for an app or the `kbqAgGridLoadErrorLabels` input for one grid. Retrying calls `refreshInfiniteCache()`, which reloads **every** cached block, so cache fetched pages in your datasource to keep the network to the failed one. Sorting and filtering destroy the cache and the directive drops the error row itself; call `clear()` for the reloads it cannot see, such as `purgeInfiniteCache()`. It claims `fullWidthCellRenderer` but composes: a renderer you registered yourself still gets every full width row except the failed one.

---

## Development

To set up the repository, run the tests or send a pull request, see the [contributing guide](https://github.com/koobiq/data-grid/blob/main/CONTRIBUTING.md). Maintainers release the package as described in [Releases](https://github.com/koobiq/data-grid/blob/main/AGENTS.md#releases).
