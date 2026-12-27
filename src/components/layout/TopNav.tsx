import { Link, useRouterState } from '@tanstack/react-router';
import { Bookmark, Compass, Layers, Settings2, Zap } from 'lucide-react';
import { LoomDeckLogo } from '@/components/brand/LoomDeckLogo';
import { CommandPalette } from '@/components/layout/CommandPalette';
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
    <header className="sticky top-0 z-30 pt-3.5 pb-2 px-4 sm:px-6 pointer-events-none">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        {/* Left floating brand capsule */}
        <div className="pointer-events-auto flex items-center gap-2">
          <Link
            to="/"
            className="glass-dock flex h-10 items-center gap-2.5 rounded-full border border-border/70 pl-2 pr-3.5 text-foreground transition-all hover:border-primary/40"
          >
            <LoomDeckLogo className="h-6.5 w-6.5" />
            <span className="font-editorial text-[19px] leading-none tracking-tight">LoomDeck</span>
          </Link>

          <Link
            to="/accelerator"
            title={`GH-Proxy · ${accel.activeDomain}`}
            className="glass-dock hidden lg:inline-flex h-8 items-center gap-1.5 rounded-full border border-border/65 px-2.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                accel.enabled ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]' : 'bg-muted-foreground/60',
              )}
            />
            <span>{accel.activeDomain}</span>
          </Link>
        </div>

        {/* Center floating pill navigation dock */}
        <nav
          aria-label="Main navigation"
          className="pointer-events-auto glass-dock flex items-center gap-0.5 rounded-full border border-border/75 p-1"
        >
          {navItems.map((item) => {
            const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-all duration-150',
                  active
                    ? 'bg-primary text-primary-foreground shadow-[0_2px_8px_rgba(20,14,10,0.18)]'
                    : 'text-muted-foreground hover:bg-accent/70 hover:text-foreground',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{item.label}</span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={cn(
                      'font-mono text-[10px]',
                      active ? 'text-primary-foreground/85' : 'text-muted-foreground',
                    )}
                  >
                    {item.count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right floating utility cluster */}
        <div className="pointer-events-auto glass-dock flex h-10 items-center gap-0.5 rounded-full border border-border/70 px-1.5">
          <CommandPalette />
          <TodosDrawer />
          <ThemePopover />
        </div>
      </div>
    </header>
  );
}
