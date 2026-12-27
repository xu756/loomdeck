import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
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
  useApplyTheme(theme);

  return (
    <TooltipProvider delayDuration={200}>
      <div className="relative min-h-screen flex flex-col">
        <WallpaperBackdrop />
        <TopNav />
        <main className="flex-1 pb-12">
          <Outlet />
        </main>
        <footer className="border-t border-border/45 py-4 text-center text-xs text-muted-foreground/85">
          <span>LoomDeck · Local-first Start Page, Bookmarks &amp; GH-Proxy</span>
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
