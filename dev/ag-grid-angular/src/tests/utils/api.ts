import { JSHandle, Page } from '@playwright/test';
import { GridApi } from 'ag-grid-community';

// eslint-disable-next-line @typescript-eslint/naming-convention
export const getAgGridApi = async (page: Page): Promise<JSHandle<GridApi>> => {
    await page.locator('ag-grid-angular .ag-root-wrapper').waitFor();
    return page.evaluateHandle(
        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-member-access
        () => (window as any).ng.getComponent(document.querySelector('ag-grid-angular')).api as GridApi
    );
};
