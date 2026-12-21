import { CdkTrapFocus } from '@angular/cdk/a11y';
import { hasModifierKey } from '@angular/cdk/keycodes';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    contentChild,
    effect,
    input,
    output,
    signal,
    TemplateRef,
    viewChild
} from '@angular/core';

@Component({
    standalone: true,
    imports: [CdkConnectedOverlay, CdkOverlayOrigin, CdkTrapFocus, NgTemplateOutlet],
    selector: 'dev-overview-panel',
    template: `
        <button
            #trigger
            #origin="cdkOverlayOrigin"
            cdkOverlayOrigin
            type="button"
            class="dev-panel-trigger"
            aria-haspopup="dialog"
            [attr.aria-label]="label()"
            [attr.aria-expanded]="open()"
            [attr.aria-controls]="open() ? panelId() : null"
            (click)="open.set(!open())"
        >
            <ng-content />
        </button>
        <ng-template
            cdkConnectedOverlay
            [cdkConnectedOverlayOrigin]="origin"
            [cdkConnectedOverlayOpen]="open()"
            [cdkConnectedOverlayPositions]="positions"
            [cdkConnectedOverlayViewportMargin]="8"
            [cdkConnectedOverlayPush]="true"
            (overlayOutsideClick)="open.set(false)"
            (overlayKeydown)="onOverlayKeydown($event, trigger)"
            (detach)="open.set(false); closed.emit()"
        >
            <section
                class="dev-overview-panel"
                role="dialog"
                tabindex="-1"
                cdkTrapFocus
                [id]="panelId()"
                [class.dev-overview-panel_compact]="compact()"
                [attr.aria-labelledby]="panelId() + '-title'"
            >
                <div class="dev-panel-header">
                    <h2 [id]="panelId() + '-title'">{{ heading() || label() }}</h2>
                    <ng-content select="button" />
                    <button
                        class="dev-panel-close"
                        type="button"
                        [attr.cdkFocusInitial]="focusBody() ? null : ''"
                        [attr.aria-label]="'Close ' + label()"
                        (click)="open.set(false); trigger.focus()"
                    >
                        <i class="kbq kbq-xmark_16" aria-hidden="true"></i>
                    </button>
                </div>
                <ng-container [ngTemplateOutlet]="body()" />
            </section>
        </ng-template>
    `,
    styleUrl: './panel.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevOverviewPanel {
    /** Links the trigger and the dialog to its heading. */
    readonly panelId = input.required<string>();
    /** Accessible trigger name and default heading. */
    readonly label = input.required<string>();
    /** Longer heading when the trigger name needs more context. */
    readonly heading = input<string>();
    /** Use the smaller panel for short lists. */
    readonly compact = input(false, { transform: booleanAttribute });
    /** Let the body supply the initial focus target instead of the close button. */
    readonly focusBody = input(false, { transform: booleanAttribute });
    /** Notify the owner after the overlay has detached. */
    readonly closed = output();

    protected readonly body = contentChild.required(TemplateRef);
    protected readonly open = signal(false);
    protected readonly positions: ConnectedPosition[] = [
        { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 8 }
    ];
    private readonly trap = viewChild(CdkTrapFocus);

    constructor() {
        // Auto-capture would steal focus back from a cell clicked outside the panel.
        effect(() => {
            this.trap()?.focusTrap.focusInitialElement();
        });
    }

    protected onOverlayKeydown(event: KeyboardEvent, trigger: HTMLButtonElement): void {
        // CDK closes on plain Escape even if focus has left the dialog.
        if (event.key === 'Escape' && !hasModifierKey(event)) trigger.focus();
    }
}
