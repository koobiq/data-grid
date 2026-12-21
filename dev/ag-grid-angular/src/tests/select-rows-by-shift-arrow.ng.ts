import { ChangeDetectionStrategy, Component, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { KbqAgGridThemeModule } from '@koobiq/ag-grid-angular-theme';
import { AgGridModule } from 'ag-grid-angular';
import { AllCommunityModule, ColDef, ModuleRegistry, RowSelectionOptions } from 'ag-grid-community';
import { devCompactIncidentColumns, devInjectRowData } from '../row-data';

ModuleRegistry.registerModules([AllCommunityModule]);

const COLUMN_DEFS: ColDef[] = devCompactIncidentColumns();

const ROW_SELECTION: RowSelectionOptions = {
    mode: 'multiRow',
    checkboxes: true,
    headerCheckbox: true
};

@Component({
    standalone: true,
    imports: [AgGridModule, KbqAgGridThemeModule, FormsModule],
    selector: 'dev-select-rows-by-shift-arrow',
    template: `
        <label data-testid="e2eSelectRowsByShiftArrowToggle">
            <input type="checkbox" [(ngModel)]="selectRowsByShiftArrow" />
            Select Rows by Shift+Arrow
        </label>
        <ag-grid-angular
            data-testid="e2eScreenshotTarget"
            kbqAgGridTheme
            animateRows="false"
            [kbqAgGridSelectRowsByShiftArrow]="selectRowsByShiftArrow()"
            [rowData]="rowData()"
            [columnDefs]="columnDefs"
            [rowSelection]="rowSelection"
        />
    `,
    host: { class: 'dev-grid-padded' },
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevSelectRowsByShiftArrow {
    readonly rowData = devInjectRowData();
    readonly columnDefs = COLUMN_DEFS;
    readonly rowSelection = ROW_SELECTION;
    readonly selectRowsByShiftArrow = model(true);
}
