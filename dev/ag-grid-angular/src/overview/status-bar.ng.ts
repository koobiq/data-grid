import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { KBQ_AG_GRID_STATUS_BAR_PARAMS } from '@koobiq/ag-grid-angular-theme';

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

    protected readonly totalRows = signal(0);
    protected readonly selectedRows = signal(0);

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
