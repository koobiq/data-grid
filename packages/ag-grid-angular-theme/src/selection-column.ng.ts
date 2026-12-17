import { inject, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AgGridAngular } from 'ag-grid-angular';
import { CellRendererSelectorResult, ColumnEvent, GridApi, SelectionColumnDef } from 'ag-grid-community';
import { distinctUntilChanged, EMPTY, fromEvent, map, merge, switchMap } from 'rxjs';

/** Shared by the directives on one grid so a new input needs at most one corrective write. */
// eslint-disable-next-line @angular-eslint/use-injectable-provided-in -- each grid needs its own instance
@Injectable()
export class KbqAgGridSelectionColumn {
    private readonly grid = inject(AgGridAngular);
    private defaultWidth?: number;
    private renderers?: SelectionColumnDef;
    private lastInput?: SelectionColumnDef;

    /**
     * Called after AgGridAngular.ngOnChanges in the same change detection pass. Waiting for the
     * queued componentStateChanged event would let the browser paint AG Grid's 50px default.
     * All directives on the grid share this reference check, so only the first one does any work.
     */
    syncInput(): void {
        const input = this.grid.selectionColumnDef;
        if (input === this.lastInput) return;
        this.lastInput = input;

        // On the first pass AgGridAngular has yet to create the grid in ngAfterViewInit.
        const api = this.grid.api as GridApi | undefined;
        if (!api || api.isDestroyed()) return;

        const current = api.getGridOption('selectionColumnDef');
        if (!this.renderers && current?.width != null) return;

        api.setGridOption('selectionColumnDef', this.merge(current));
    }

    /**
     * AG Grid 35 emits colDefChanged after creating its own selection ColDef but before applying
     * its width to the column. Correct that generated definition here so a header change cannot
     * emit two resize events (36 → 50 → 36). The consumer's input may be frozen.
     */
    observeWidth(width: number): void {
        this.defaultWidth = width;
        merge(this.grid.gridReady, this.grid.gridColumnsChanged)
            .pipe(
                map(({ api }) => api.getColumn('ag-Grid-SelectionColumn')),
                distinctUntilChanged(),
                switchMap((column) =>
                    column ? fromEvent<ColumnEvent<'colDefChanged'>>(column, 'colDefChanged') : EMPTY
                ),
                takeUntilDestroyed()
            )
            .subscribe(({ column, source }) => {
                if (!column || source !== 'gridOptionsChanged' || this.grid.selectionColumnDef?.width != null) return;

                const def = column.getColDef();
                def.width = this.getDefaultWidth(width, def);
            });
    }

    /** Set the theme width before AgGridAngular creates the grid, avoiding a resize on first render. */
    applyDefaultWidth(): void {
        // As in AgGridAngular, the input replaces the whole definition from gridOptions.
        this.grid.selectionColumnDef = this.merge(
            this.grid.selectionColumnDef ?? this.grid.gridOptions?.selectionColumnDef
        );
    }

    /** Install the selection feature's renderers at gridReady and retain them across input replacements. */
    setRenderers(renderers: SelectionColumnDef): void {
        this.renderers = renderers;
        const { api } = this.grid;
        api.setGridOption('selectionColumnDef', this.merge(api.getGridOption('selectionColumnDef')));
    }

    private getDefaultWidth(width: number, def: SelectionColumnDef): number {
        // Unlike initial layout, AG Grid ignores a width below minWidth on updates.
        return Math.max(width, def.minWidth ?? 0);
    }

    private merge(current: SelectionColumnDef | undefined): SelectionColumnDef {
        const merged = { ...current, ...this.renderers };
        if (this.defaultWidth != null) merged.width ??= this.getDefaultWidth(this.defaultWidth, merged);

        const selectGroup = this.renderers?.cellRendererSelector;
        const selectCell = current?.cellRendererSelector;
        if (selectGroup && selectCell && selectGroup !== selectCell) {
            merged.cellRendererSelector = (params): CellRendererSelectorResult | undefined =>
                selectGroup(params) ?? selectCell(params);
        }

        return merged;
    }
}
