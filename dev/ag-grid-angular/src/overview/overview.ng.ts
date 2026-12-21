import { ChangeDetectionStrategy, Component, isDevMode } from '@angular/core';
import { DevOverviewE2eRoutes } from './e2e-routes.ng';
import { DevOverviewGrid } from './grid.ng';
import { DevOverviewOptions } from './options.ng';

@Component({
    standalone: true,
    imports: [DevOverviewGrid, DevOverviewOptions, DevOverviewE2eRoutes],
    selector: 'dev-overview',
    template: `
        <header class="dev-header">
            <dev-overview-options [grid]="grid" />
            @if (devMode) {
                <dev-overview-e2e-routes />
            }
            <a href="https://github.com/koobiq/data-grid" target="_blank" rel="noopener noreferrer">
                <img
                    src="https://img.shields.io/github/stars/koobiq/data-grid?style=social"
                    alt="GitHub"
                    width="80"
                    height="20"
                />
            </a>
        </header>
        <dev-overview-grid #grid />
    `,
    styles: `
        :host {
            display: flex;
            flex-direction: column;
            padding: var(--kbq-size-m);
            height: calc(100vh - 100px);
        }

        .dev-header {
            display: flex;
            align-items: center;
            gap: var(--kbq-size-s);
            margin-bottom: var(--kbq-size-l);
        }

        .dev-header > a {
            margin-left: auto;
        }

        .dev-header img {
            display: block;
            object-fit: contain;
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevOverview {
    protected readonly devMode = isDevMode();
}
