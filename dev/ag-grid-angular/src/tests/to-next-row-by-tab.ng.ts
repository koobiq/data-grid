import { ChangeDetectionStrategy, Component, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { KbqAgGridThemeModule } from '@koobiq/ag-grid-angular-theme';
import { AgGridModule } from 'ag-grid-angular';
import { AllCommunityModule, ColDef, ModuleRegistry } from 'ag-grid-community';
import { devCompactIncidentColumns, devInjectRowData } from '../row-data';

ModuleRegistry.registerModules([AllCommunityModule]);

const COLUMN_DEFS: ColDef[] = devCompactIncidentColumns();

@Component({
    standalone: true,
    imports: [AgGridModule, KbqAgGridThemeModule, FormsModule],
    selector: 'dev-to-next-row-by-tab',
    template: `
        <div>
            <label data-testid="e2eToNextRowByTabToggle">
                <input type="checkbox" [(ngModel)]="toNextRowByTab" />
                To Next Row by Tab
            </label>
        </div>
        <ag-grid-angular
            data-testid="e2eScreenshotTarget"
            kbqAgGridTheme
            animateRows="false"
            [kbqAgGridToNextRowByTab]="toNextRowByTab()"
            [rowData]="rowData()"
            [columnDefs]="columnDefs"
        />
    `,
    host: { class: 'dev-grid-padded' },
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevToNextRowByTab {
    readonly rowData = devInjectRowData();
    readonly columnDefs = COLUMN_DEFS;
    readonly toNextRowByTab = model(true);
}
