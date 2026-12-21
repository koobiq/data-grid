# 35.0.0 (2026-12-21)

### 🚀 Features

- **ag-grid-angular-theme:** add searchable E2E routes to the demo in development mode ([#293](https://github.com/koobiq/data-grid/pull/293))
- **ag-grid-angular-theme:** added `KbqAgGridTreeData` (#DS-4973) ([#289](https://github.com/koobiq/data-grid/pull/289))
- **ag-grid-angular-theme:** migrate theme to @koobiq/design-tokens v4 (#DS-5837) ([#264](https://github.com/koobiq/data-grid/pull/264))
- ⚠️ **ag-grid-angular-theme:** updated ag-grid to 35 version (#DS-5094) ([#262](https://github.com/koobiq/data-grid/pull/262))

### 🩹 Fixes

- **ag-grid-angular-theme:** preserve width and checkboxes when `selectionColumnDef` changes (#DS-5880) ([#290](https://github.com/koobiq/data-grid/pull/290))
- **ag-grid-angular-theme:** keep columns visible when dragging headers outside the grid (#DS-5405) ([#291](https://github.com/koobiq/data-grid/pull/291))
- **ag-grid-angular-theme:** align the editors and filter fields with the cells and koobiq inputs (#DS-5701) ([#281](https://github.com/koobiq/data-grid/pull/281))
- **ag-grid-angular-theme:** keep the expanded row from covering the rows below while it opens (#DS-5839) ([#280](https://github.com/koobiq/data-grid/pull/280))
- **ag-grid-angular-theme:** keep the bottom corners of the load error row rounded (#DS-4087) ([#258](https://github.com/koobiq/data-grid/pull/258))
- **ag-grid-angular-theme:** stop hover flicker and wave restart on skeleton rows (#DS-5435) ([#261](https://github.com/koobiq/data-grid/pull/261))
- **ag-grid-angular-theme:** paint active background across row parts split by pinned columns (#DS-5404) ([#260](https://github.com/koobiq/data-grid/pull/260))
- **ag-grid-angular-theme:** set the load error renderer params before the renderer (#DS-4087) ([#259](https://github.com/koobiq/data-grid/pull/259))
- **ag-grid-angular-theme:** hide default scrollbars in horizontal scroll spacers (#DS-5190) ([#233](https://github.com/koobiq/data-grid/pull/233))

### ⚠️ Breaking Changes

- ⚠️ **ag-grid-angular-theme:** updated ag-grid to 35 version (#DS-5094) ([#262](https://github.com/koobiq/data-grid/pull/262))

### ❤️ Thank You

- Artem Belik @artembelik
- Nikita Guryev

## 34.7.0 (2026-10-30)

### 🚀 Features

- **ag-grid-angular-theme:** added KbqAgGridLoadError and KbqAgGridSkeletonSelection directives (#DS-4087) ([#234](https://github.com/koobiq/data-grid/pull/234))

### ❤️ Thank You

- Nikita Guryev

## 34.6.0 (2026-09-29)

### 🚀 Features

- **ag-grid-angular-theme:** added KbqAgGridRowDetail directive (#DS-2605) ([#231](https://github.com/koobiq/data-grid/pull/231))
- **ag-grid-angular-theme:** add KbqAgGridSettingsMenu directive with columns and sorting screens (#DS-4962) ([#227](https://github.com/koobiq/data-grid/pull/227))
- tag-based publication (#DS-5212) ([#214](https://github.com/koobiq/data-grid/pull/214))

### 🩹 Fixes

- **ag-grid-angular-theme:** paint a row across the width of the center section ([#235](https://github.com/koobiq/data-grid/pull/235))
- **ag-grid-angular-theme:** shade pinned columns before the first scroll ([#230](https://github.com/koobiq/data-grid/pull/230))
- **ag-grid-angular-theme:** highlight the focused row only while it contains focus (#DS-5567) ([#229](https://github.com/koobiq/data-grid/pull/229))
- **ag-grid-angular-theme:** move focus to the last row by tab in kbqAgGridToNextRowByTab (#DS-5567) ([#228](https://github.com/koobiq/data-grid/pull/228))
- **ag-grid-angular-theme:** add hover/active/selected states to ag-grid selects (#DS-5339) ([#226](https://github.com/koobiq/data-grid/pull/226))
- **ag-grid-angular-theme:** prevent text selection in firefox on shift+click (#DS-4836) ([#213](https://github.com/koobiq/data-grid/pull/213))
- **ag-grid-angular-theme:** transparent checkbox states color (#DS-5308) ([#210](https://github.com/koobiq/data-grid/pull/210))

### ❤️ Thank You

- Artem Belik
- Nikita Guryev

## 34.5.1 (2026-07-23)

### 🩹 Fixes

- **ag-grid-angular-theme:** restore selection/focus state (#DS-5312,#DS-5046) ([#198](https://github.com/koobiq/data-grid/pull/198))

### ❤️ Thank You

- Artem Belik @artembelik

## 34.5.0 (2026-07-21)

### 🚀 Features

- **ag-grid-angular-theme:** added row (row group) state and store directives (#DS-5046) ([#195](https://github.com/koobiq/data-grid/pull/195))
- **ag-grid-angular-theme:** added `KbqAgGridRowGroup` directive (#DS-4970) ([#190](https://github.com/koobiq/data-grid/pull/190))

### ❤️ Thank You

- Artem Belik @artembelik

## 34.4.0 (2026-07-01)

### 🚀 Features

- **ag-grid-angular-theme:** added `KbqAgGridInfiniteSelection` directive (#DS-3628) ([#177](https://github.com/koobiq/data-grid/pull/177))
- **ag-grid-angular-theme:** added `KbqAgGridColumnMenu` directive (#DS-3660) ([#167](https://github.com/koobiq/data-grid/pull/167))
- **ag-grid-angular-theme:** added multi sort styles (#DS-4844) ([#175](https://github.com/koobiq/data-grid/pull/175))
- **ag-grid-angular-theme:** added `KbqAgGridLoadingOverlay`, `KbqAgGridSkeletonCellRenderer` directives (#DS-4937) ([#174](https://github.com/koobiq/data-grid/pull/174))

### 🩹 Fixes

- **ag-grid-angular-theme:** pinned column overflow delay (#DS-5108) ([#176](https://github.com/koobiq/data-grid/pull/176))

### ❤️ Thank You

- Artem Belik @artembelik

## 34.3.1 (2026-05-15)

### 🩹 Fixes

- **ag-grid-angular-theme:** path to theme.scss ([#166](https://github.com/koobiq/data-grid/pull/166))

### ❤️ Thank You

- Artem Belik

## 34.3.0 (2026-05-15)

### 🚀 Features

- **ag-grid-angular-theme:** added `KbqAgGridFilterState`, `KbqAgGridQuickFilterState`, `KbqAgGridExternalFilterState` directives (#DS-4943) ([#161](https://github.com/koobiq/data-grid/pull/161))
- **ag-grid-angular-theme:** added `KbqAgGridColumnState` directive (#DS-4936) ([#152](https://github.com/koobiq/data-grid/pull/152))

### 🩹 Fixes

- **ag-grid-angular-theme:** dropdown background (#DS-5077) ([#163](https://github.com/koobiq/data-grid/pull/163))
- **ag-grid-angular-theme:** scrollbar tokens (#DS-5039) ([#160](https://github.com/koobiq/data-grid/pull/160))

### ❤️ Thank You

- Artem Belik

## 34.2.0 (2026-03-24)

### 🚀 Features

- **ag-grid-angular-theme:** added shadows for pinned columns (#DS-4581) ([#145](https://github.com/koobiq/data-grid/pull/145))
- **ag-grid-angular-theme:** added `KbqAgGridSelectRowsByShiftClick` directive (#DS-3939) ([#143](https://github.com/koobiq/data-grid/pull/143))
- **ag-grid-angular-theme:** add transparent background (#DS-4748) ([#139](https://github.com/koobiq/data-grid/pull/139))

### 🩹 Fixes

- **ag-grid-angular-theme:** actions overlay position ([#144](https://github.com/koobiq/data-grid/pull/144))

### ❤️ Thank You

- Artem Belik @artembelik

## 34.1.2 (2026-03-03)

### 🩹 Fixes

- **ag-grid-angular-theme:** copy formatter rows order (#DS-4222) ([#138](https://github.com/koobiq/data-grid/pull/138))

### ❤️ Thank You

- Artem Belik @artembelik

## 34.1.1 (2026-02-27)

### 🩹 Fixes

- **ag-grid-angular-theme:** emit copy event (#DS-4222) ([#131](https://github.com/koobiq/data-grid/pull/131))

### ❤️ Thank You

- Artem Belik @artembelik

## 34.1.0 (2026-02-26)

### 🚀 Features

- **ag-grid-angular-theme:** add `KbqAgGridStatusBar` directive (#DS-3622) ([#130](https://github.com/koobiq/data-grid/pull/130))
- **ag-grid-angular-theme:** add `KbqAgGridRowActions` directive (#DS-3944) ([#129](https://github.com/koobiq/data-grid/pull/129))
- **ag-grid-angular-theme:** add `KbqAgGridCopyByCtrlC` directive (#DS-4222) ([#128](https://github.com/koobiq/data-grid/pull/128))

### ❤️ Thank You

- Artem Belik

# 34.0.0 (2025-11-21)

### 🚀 Features

- **ag-grid-angular-theme:** updated ag-grid to 34 version (#DS-3957) ([#99](https://github.com/koobiq/data-grid/pull/99))

### ❤️ Thank You

- Artem Belik @artembelik

# 33.0.0 (2025-11-21)

### 🚀 Features

- **ag-grid-angular-theme:** updated ag-grid to 33 version (#DS-3957) ([#98](https://github.com/koobiq/data-grid/pull/98))

### ❤️ Thank You

- Artem Belik @artembelik

# 32.0.0 (2025-10-27)

### 🚀 Features

- **ag-grid-angular-theme:** updated ag-grid to 32 version (#DS-4179) ([#90](https://github.com/koobiq/data-grid/pull/90))

### ❤️ Thank You

- Artem Belik @artembelik

# 31.0.0 (2025-10-27)

### 🚀 Features

- **ag-grid-angular-theme:** updated ag-grid to 31 version (#DS-4179) ([#89](https://github.com/koobiq/data-grid/pull/89))

### ❤️ Thank You

- Artem Belik @artembelik

## 30.2.0 (2025-08-07)

### 🚀 Features

- **ag-grid-angular-theme:** added pagination customization (#DS-3623) ([#71](https://github.com/koobiq/data-grid/pull/71))
- **ag-grid-angular-theme:** expanded row selection checkbox click-area (#DS-3630) ([#72](https://github.com/koobiq/data-grid/pull/72))
- **ag-grid-angular-theme:** added keyboard interaction directives for selection and focus rows (#DS-3629) ([#69](https://github.com/koobiq/data-grid/pull/69))
- **ag-grid-angular-theme:** updated pinned columns styles (#DS-3625) ([#68](https://github.com/koobiq/data-grid/pull/68))

### 🩹 Fixes

- **ag-grid-angular-theme:** renamed dnd shadow css-variable (#DS-3956) ([#70](https://github.com/koobiq/data-grid/pull/70))

### ❤️ Thank You

- Artem Belik @artembelik
- Nikita Guryev

## 30.1.0 (2025-07-04)

### 🚀 Features

- **ag-grid-angular-theme:** added drag and drop styles (#DS-3890) ([#67](https://github.com/koobiq/data-grid/pull/67))
- **ag-grid-angular-theme:** added disableCellFocusStyles input (#DS-3614) ([#64](https://github.com/koobiq/data-grid/pull/64))

### 🩹 Fixes

- **ag-grid-angular-theme:** minimal @koobiq/icons version (#DS-3910) ([#66](https://github.com/koobiq/data-grid/pull/66))

### ❤️ Thank You

- Artem Belik @artembelik

## 30.0.6 (2025-04-25)

### 🩹 Fixes

- **ag-grid-angular-theme:** pinned column hover and border (#DS-3626) ([#32](https://github.com/koobiq/data-grid/pull/32))
- **ag-grid-angular-theme:** first/last cell padding (#DS-3654) ([#31](https://github.com/koobiq/data-grid/pull/31))

### ❤️ Thank You

- Artem Belik @artembelik

## 30.0.5 (2025-04-17)

### 🩹 Fixes

- **ag-grid-angular-theme:** webkit scrollbar (#DS-3609) ([c679d75](https://github.com/koobiq/data-grid/commit/c679d75))

### ❤️ Thank You

- Artem Belik @artembelik

## 30.0.4 (2025-04-16)

### 🩹 Fixes

- **ag-grid-angular-theme:** koobiq CSS component design tokens (#DS-3662) ([#26](https://github.com/koobiq/data-grid/pull/26))

### ❤️ Thank You

- Artem Belik @artembelik

## 30.0.3 (2025-04-15)

### 🚀 Features

- **ag-grid-angular-theme:** added scrollbar customization (#DS-3609) ([#20](https://github.com/koobiq/data-grid/pull/20))
- **ag-grid-angular-theme:** set minimum Angular version to >=16 ([daf6d85](https://github.com/koobiq/data-grid/commit/daf6d85))

### ❤️ Thank You

- Artem Belik @artembelik

## 30.0.2 (2025-04-10)

This was a version bump only for ag-grid-angular-theme to align it with other projects, there were no code changes.
