import { Link, useRouterState } from '@tanstack/react-router';
import { Bookmark, Compass, Layers, Settings2, Zap } from 'lucide-react';
import { LoomDeckLogo } from '@/components/brand/LoomDeckLogo';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { Badge } from '@/components/ui/badge';
import { ThemePopover } from '@/components/workspace/ThemePopover';
import { TodosDrawer } from '@/components/workspace/TodosDrawer';
import {
  useAcceleratorSettingsQuery,
  useOpenTabsQuery,
  useThemeSettingsQuery,
} from '@/hooks/use-harbor-data';
import { DEFAULT_THEME_SETTINGS } from '@/lib/chrome-adapter';
import { DEFAULT_ACCELERATOR_SETTINGS } from '@/lib/gh-proxy';
import { t } from '@/lib/i18n';
import { isInternalExtensionUrl } from '@/lib/tab-grouping';
import { cn } from '@/lib/utils';

export function TopNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery();
  const { data: accel = DEFAULT_ACCELERATOR_SETTINGS } = useAcceleratorSettingsQuery();
  const { data: tabsData } = useOpenTabsQuery();

  const lang = theme.language;
  const openTabCount = (tabsData?.tabs ?? []).filter(
    (tab) => !isInternalExtensionUrl(tab.url),
  ).length;

  const navItems = [
    { to: '/' as const, label: t(lang, 'navHome'), icon: Compass },
    { to: '/tabs' as const, label: t(lang, 'navTabs'), icon: Layers, count: openTabCount },
    { to: '/bookmarks' as const, label: t(lang, 'navBookmarks'), icon: Bookmark },
    { to: '/accelerator' as const, label: t(lang, 'navAccelerator'), icon: Zap },
    { to: '/settings' as const, label: t(lang, 'navSettings'), icon: Settings2 },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-border/65 bg-background/75 backdrop-blur-lg">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left brand */}
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-foreground hover:opacity-85 transition-opacity"
          >
            <LoomDeckLogo className="h-7 w-7" />
            <span className="font-editorial text-xl tracking-tight">LoomDeck</span>
          </Link>

          <Link to="/accelerator" className="hidden lg:inline-flex">
            <Badge
              variant={accel.enabled ? 'success' : 'outline'}
              className="gap-1.5 font-mono text-[11px] hover:opacity-85 transition-opacity"
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  accel.enabled ? 'bg-emerald-500' : 'bg-muted-foreground',
                )}
              />
              <span>{accel.activeDomain}</span>
            </Badge>
          </Link>
        </div>

        {/* Center navigation */}
        <nav
          aria-label="Main navigation"
          className="flex items-center gap-0.5 rounded-xl bg-muted/65 p-1"
        >
          {navItems.map((item) => {
            const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{item.label}</span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="font-mono text-[10px] text-muted-foreground">{item.count}</span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right quiet utilities */}
        <div className="flex items-center gap-1">
          <CommandPalette />
          <TodosDrawer />
          <ThemePopover />
        </div>
      </div>
    </header>
  );
}
