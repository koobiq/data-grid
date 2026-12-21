import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
    KbqAgGridColumnStateLocalStorageStore,
    KbqAgGridColumnStateQueryParamsStore,
    KbqAgGridThemeModule
} from '@koobiq/ag-grid-angular-theme';
import { AgGridModule } from 'ag-grid-angular';
import { AllCommunityModule, ColDef, ModuleRegistry } from 'ag-grid-community';
import { DEV_INCIDENT_COLUMNS, devInjectRowData } from '../row-data';

ModuleRegistry.registerModules([AllCommunityModule]);

const DEFAULT_COL_DEF: ColDef = {
    editable: true,
    filter: true,
    sortable: true,
    resizable: true,
    floatingFilter: false,
    suppressMovable: false,
    lockPinned: false,
    lockPosition: false
};

const STATE_KEY = 'dev-ag-grid-column-state';

const STATE_TEMPLATE = `
    <div class="dev-toolbar">
        <button type="button" (click)="columnState.reset()">Reset state</button>
    </div>
    <ag-grid-angular
        #columnState="kbqAgGridColumnState"
        data-testid="e2eScreenshotTarget"
        kbqAgGridTheme
        animateRows="false"
        [kbqAgGridColumnState]="stateKey"
        [kbqAgGridColumnStateStore]="store"
        [rowData]="rowData()"
        [columnDefs]="columnDefs"
        [defaultColDef]="defaultColDef"
    />
`;

@Component({
    standalone: true,
    imports: [AgGridModule, KbqAgGridThemeModule],
    selector: 'dev-column-state',
    template: STATE_TEMPLATE,
    host: { class: 'dev-grid-fill' },
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevColumnState {
    readonly rowData = devInjectRowData();
    readonly store = inject(KbqAgGridColumnStateLocalStorageStore);
    readonly stateKey = STATE_KEY;
    readonly columnDefs = DEV_INCIDENT_COLUMNS;
    readonly defaultColDef = DEFAULT_COL_DEF;
}

@Component({
    standalone: true,
    imports: [AgGridModule, KbqAgGridThemeModule],
    selector: 'dev-column-state-query-params',
    template: STATE_TEMPLATE,
    host: { class: 'dev-grid-fill' },
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevColumnStateQueryParams {
    readonly rowData = devInjectRowData();
    readonly store = inject(KbqAgGridColumnStateQueryParamsStore);
    readonly stateKey = STATE_KEY;
    readonly columnDefs = DEV_INCIDENT_COLUMNS;
    readonly defaultColDef = DEFAULT_COL_DEF;
}
