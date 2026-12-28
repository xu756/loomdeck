import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useRouterState,
} from '@tanstack/react-router';
import { Toaster } from 'sonner';
import { TopNav } from '@/components/layout/TopNav';
import { WallpaperBackdrop } from '@/components/layout/WallpaperBackdrop';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useApplyTheme } from '@/hooks/use-apply-theme';
import { useChromeLiveSync, useThemeSettingsQuery } from '@/hooks/use-harbor-data';
import { AcceleratorPage } from '@/pages/AcceleratorPage';
import { BookmarksPage } from '@/pages/BookmarksPage';
import { SessionsPage } from '@/pages/SessionsPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { TabsPage } from '@/pages/TabsPage';
import { WorkspacePage } from '@/pages/WorkspacePage';

function RootLayout() {
  useChromeLiveSync();
  const { data: theme } = useThemeSettingsQuery();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useApplyTheme(theme);

  return (
    <TooltipProvider delay={200}>
      <div className="relative flex min-h-screen flex-col">
        <WallpaperBackdrop />
        <TopNav />
        <main key={pathname} className="page-enter flex-1 pb-12">
          <Outlet />
        </main>
        <footer className="py-5 text-center text-[11px] text-muted-foreground/75">
          <span>LoomDeck · Local-first Start Workspace</span>
        </footer>
        <Toaster position="bottom-right" richColors />
      </div>
    </TooltipProvider>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
});

const workspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: WorkspacePage,
});

const tabsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tabs',
  component: TabsPage,
});

const bookmarksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/bookmarks',
  component: BookmarksPage,
});

const acceleratorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/accelerator',
  component: AcceleratorPage,
});

const sessionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sessions',
  component: () => <SessionsPage />,
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: SettingsPage,
});

const routeTree = rootRoute.addChildren([
  workspaceRoute,
  tabsRoute,
  bookmarksRoute,
  acceleratorRoute,
  sessionsRoute,
  settingsRoute,
]);

const hashHistory = createHashHistory();

export const router = createRouter({
  routeTree,
  history: hashHistory,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
