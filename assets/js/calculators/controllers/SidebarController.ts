const SIDEBAR_STORAGE_KEY = 'sidebar_collapsed_v1';

/**
 * Manages the collapsible desktop workspace sidebar rail.
 * Initial state is applied pre-paint in <head> via `data-sidebar-collapsed` on <html>.
 */
export class SidebarController {
    private toggleBtns: HTMLElement[] = [];

    public init(): void {
        const sidebar = document.getElementById('app-workspace-sidebar');
        if (!sidebar) return;

        const railBtn = document.getElementById('sidebar-rail-toggle-btn');
        const headerBtn = document.getElementById('header-sidebar-toggle-btn');
        this.toggleBtns = [railBtn, headerBtn].filter((el): el is HTMLElement => el !== null);

        const pageDefaultCollapsed =
            document.documentElement.getAttribute('data-sidebar-page-collapsed') === 'true';
        const storageKey = pageDefaultCollapsed
            ? 'sidebar_checkup_collapsed_v1'
            : SIDEBAR_STORAGE_KEY;

        this.syncExpandedAttributes();

        this.toggleBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                const currentlyCollapsed =
                    document.documentElement.getAttribute('data-sidebar-collapsed') === 'true';
                const nextCollapsed = !currentlyCollapsed;
                document.documentElement.setAttribute(
                    'data-sidebar-collapsed',
                    nextCollapsed ? 'true' : 'false'
                );
                try {
                    localStorage.setItem(storageKey, nextCollapsed ? 'true' : 'false');
                } catch {
                    // Safe ignore when storage is restricted
                }
                this.syncExpandedAttributes();
            });
        });
    }

    private syncExpandedAttributes(): void {
        const isCollapsed =
            document.documentElement.getAttribute('data-sidebar-collapsed') === 'true';
        const expanded = isCollapsed ? 'false' : 'true';
        this.toggleBtns.forEach((btn) => {
            btn.setAttribute('aria-expanded', expanded);
            btn.setAttribute(
                'title',
                isCollapsed ? 'Expand tool rail' : 'Collapse tool rail'
            );
        });
    }
}
