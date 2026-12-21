import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DevOverviewPanel } from './panel.ng';

@Component({
    standalone: true,
    imports: [DevOverviewPanel],
    selector: 'dev-overview-e2e-routes',
    template: `
        <dev-overview-panel panelId="dev-routes" label="E2E routes" compact focusBody (closed)="routeSearch.set('')">
            <i class="kbq kbq-node-tree_16" aria-hidden="true"></i>
            E2E
            <ng-template>
                <input
                    #search
                    cdkFocusInitial
                    type="search"
                    aria-label="Search routes"
                    placeholder="Search routes"
                    (input)="routeSearch.set(search.value)"
                />
                <nav aria-label="E2E routes">
                    @for (path of filteredPaths(); track path) {
                        <a [href]="path">{{ path }}</a>
                    } @empty {
                        <p role="status">No matching routes</p>
                    }
                </nav>
            </ng-template>
        </dev-overview-panel>
    `,
    styleUrl: './e2e-routes.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevOverviewE2eRoutes {
    // The router only registers the E2E group in development builds.
    private readonly e2ePaths = (inject(Router).config.find(({ path }) => path === 'e2e')?.children ?? [])
        .flatMap(({ path }) => (path ? [`/e2e/${path}`] : []))
        .sort();
    protected readonly routeSearch = signal('');
    protected readonly filteredPaths = computed(() => {
        const query = this.routeSearch().trim().toLowerCase().replaceAll(' ', '-');

        return this.e2ePaths.filter((path) => path.includes(query));
    });
}
