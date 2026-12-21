import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { KBQ_AG_GRID_ROW_ACTIONS_PARAMS } from '@koobiq/ag-grid-angular-theme';

@Component({
    standalone: true,
    selector: 'dev-row-actions',
    template: `
        <button type="button" aria-label="Delete row" title="Delete row" (click)="onDelete()">
            <i class="kbq kbq-trash_16" aria-hidden="true"></i>
        </button>
    `,
    styles: `
        :host {
            display: flex;
            align-items: center;
            height: 100%;
            padding: 0 var(--kbq-size-xxs) 0 var(--kbq-size-5xl);
        }

        button {
            display: grid;
            place-items: center;
            width: var(--kbq-size-3xl);
            height: var(--kbq-size-3xl);
            padding: 0;
            border: 0;
            border-radius: var(--kbq-size-border-radius);
            background: transparent;
            color: var(--kbq-foreground-contrast-secondary);
            cursor: pointer;

            &:hover,
            &:focus-visible {
                background: var(--kbq-states-background-transparent-hover);
            }
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevRowActionsComponent {
    private readonly params = inject(KBQ_AG_GRID_ROW_ACTIONS_PARAMS);

    protected onDelete(): void {
        this.params.api.applyTransaction({ remove: [this.params.data] });
    }
}
