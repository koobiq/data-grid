import { ChangeDetectionStrategy, Component, viewChild } from '@angular/core';
import {
    KBQ_AG_GRID_COLUMN_MENU_LABELS_EN,
    KBQ_AG_GRID_SETTINGS_MENU_LABELS_EN,
    kbqAgGridColumnMenuLabelsProvider,
    kbqAgGridSettingsMenuLabelsProvider,
    KbqAgGridThemeModule,
    KbqAgGridTreeData
} from '@koobiq/ag-grid-angular-theme';
import { AgGridModule } from 'ag-grid-angular';
import { AllCommunityModule, ColDef, GetRowIdFunc, ModuleRegistry, RowSelectionOptions } from 'ag-grid-community';

ModuleRegistry.registerModules([AllCommunityModule]);

type FileEntry = {
    id: string;
    parentId?: string;
    name: string;
    size: number;
    created: string;
    modified: string;
};

const sizeFormatter = new Intl.NumberFormat('en-US');
const dateFormatter = new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit'
});

@Component({
    standalone: true,
    selector: 'dev-tree-data',
    imports: [AgGridModule, KbqAgGridThemeModule],
    providers: [
        kbqAgGridSettingsMenuLabelsProvider(KBQ_AG_GRID_SETTINGS_MENU_LABELS_EN),
        kbqAgGridColumnMenuLabelsProvider(KBQ_AG_GRID_COLUMN_MENU_LABELS_EN)
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <ng-template #folderLabel let-label="label" let-expanded="expanded">
            <span class="dev-folder-icon" aria-hidden="true">
                <i class="kbq kbq-icon" [class.kbq-folder-open_16]="expanded" [class.kbq-folder_16]="!expanded"></i>
            </span>
            <a
                class="dev-folder-link"
                href="#"
                (click)="$event.preventDefault(); $event.stopPropagation()"
                (auxclick)="$event.preventDefault()"
            >
                {{ label }}
            </a>
        </ng-template>
        <ag-grid-angular
            data-testid="e2eScreenshotTarget"
            kbqAgGridTheme
            kbqAgGridSettingsMenu
            animateRows="false"
            domLayout="autoHeight"
            [kbqAgGridTreeData]="getParentId"
            [kbqAgGridTreeDataBranchLabelTemplate]="folderLabel"
            [getRowId]="getRowId"
            [rowData]="files"
            [rowSelection]="selection"
            [columnDefs]="columns"
            (gridReady)="openInitialFolders()"
        />
    `,
    styles: `
        :host {
            display: flex;
            align-items: flex-start;
            padding: var(--kbq-size-m);
        }

        ag-grid-angular {
            width: 100%;
            max-width: 840px;
        }

        .dev-folder-icon {
            display: grid;
            place-items: center;
            flex: none;
            width: var(--kbq-size-xxl);
            height: var(--kbq-size-xxl);
            color: var(--kbq-icon-contrast-fade);
        }

        .dev-folder-icon i {
            width: var(--kbq-size-l);
            height: var(--kbq-size-l);
        }

        .dev-folder-link {
            margin-inline-start: var(--kbq-size-xxs);
            overflow: hidden;
            text-overflow: ellipsis;
            color: var(--kbq-foreground-theme);
            text-decoration-color: var(--kbq-line-theme-less);
            text-underline-offset: var(--kbq-size-3xs);
        }

        .dev-folder-link:hover {
            color: var(--kbq-foreground-theme-secondary);
            text-decoration-color: currentcolor;
        }

        .dev-folder-link:focus-visible {
            outline: var(--kbq-size-border-width) solid var(--kbq-states-line-focus-theme);
            outline-offset: var(--kbq-size-3xs);
        }
    `
})
export class DevTreeData {
    private readonly tree = viewChild.required(KbqAgGridTreeData);

    protected readonly getRowId: GetRowIdFunc<FileEntry> = ({ data }) => data.id;
    protected readonly getParentId = (file: FileEntry): string | undefined => file.parentId;
    protected readonly selection: RowSelectionOptions<FileEntry> = { mode: 'multiRow' };

    protected readonly columns: ColDef<FileEntry>[] = [
        { field: 'name', headerName: 'File', type: 'kbqTreeData', lockVisible: true, flex: 2, minWidth: 250 },
        {
            field: 'size',
            headerName: 'Size',
            width: 130,
            valueFormatter: ({ value }) => `${sizeFormatter.format(Number(value))} KB`
        },
        {
            field: 'created',
            headerName: 'Created',
            minWidth: 150,
            flex: 1,
            valueFormatter: ({ value }) => dateFormatter.format(new Date(String(value)))
        },
        {
            field: 'modified',
            headerName: 'Modified',
            minWidth: 198,
            flex: 1,
            valueFormatter: ({ value }) => dateFormatter.format(new Date(String(value)))
        }
    ];

    protected readonly files: FileEntry[] = [
        { id: 'desktop', name: 'Desktop', size: 426, created: '2026-08-22T16:45', modified: '2026-08-22T16:45' },
        {
            id: 'notes',
            parentId: 'desktop',
            name: 'Notes.txt',
            size: 10,
            created: '2026-08-23T12:15',
            modified: '2026-08-23T12:16'
        },
        { id: 'project', name: 'ProjectAlpha', size: 91, created: '2025-11-30T23:59', modified: '2026-05-09T15:17' },
        {
            id: 'proposal',
            parentId: 'project',
            name: 'Proposal.docx',
            size: 2,
            created: '2026-03-07T20:01',
            modified: '2026-05-14T12:30'
        },
        {
            id: 'timeline',
            parentId: 'project',
            name: 'Timeline.xlsx',
            size: 81,
            created: '2025-08-16T08:52',
            modified: '2026-07-08T14:31'
        },
        { id: 'documents', name: 'Documents', size: 524, created: '2025-12-06T17:55', modified: '2026-01-01T12:25' },
        {
            id: 'work',
            parentId: 'documents',
            name: 'Work',
            size: 3700,
            created: '2025-10-06T01:03',
            modified: '2026-04-12T07:14'
        },
        {
            id: 'copy',
            parentId: 'work',
            name: 'ProjectAlpha',
            size: 2600,
            created: '2025-12-04T16:11',
            modified: '2026-05-14T12:30'
        },
        {
            id: 'draft',
            parentId: 'copy',
            name: 'Proposal.docx',
            size: 136,
            created: '2026-01-02T13:44',
            modified: '2026-11-30T23:59'
        }
    ];

    protected openInitialFolders(): void {
        for (const id of ['project', 'documents', 'work']) this.tree().setExpanded(id, true);
    }
}
