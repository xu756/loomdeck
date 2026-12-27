import { useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { HomeAcceleratorCard } from '@/components/workspace/HomeAcceleratorCard';
import { OpenTabsPanel } from '@/components/workspace/OpenTabsPanel';
import { QuickLinksPanel } from '@/components/workspace/QuickLinksPanel';
import { useThemeSettingsQuery } from '@/hooks/use-harbor-data';
import { DEFAULT_THEME_SETTINGS, performWebSearch } from '@/lib/chrome-adapter';
import { getDateDisplay, getGreeting, t } from '@/lib/i18n';

export function WorkspacePage() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery();
  const [searchQuery, setSearchQuery] = useState('');
  const lang = theme.language;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    performWebSearch(searchQuery);
    setSearchQuery('');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.28fr_0.92fr] lg:items-start">
        {/* Left: Open tabs reading surface */}
        <OpenTabsPanel />

        {/* Right: Calm desk rail (Greeting + Search + Quick Links + GH-Proxy Quick Boost) */}
        <aside className="space-y-6 lg:sticky lg:top-20">
          <div className="space-y-1">
            <h1 className="font-editorial text-4xl font-normal tracking-tight text-foreground">
              {getGreeting(lang)}
            </h1>
            <p className="text-xs text-muted-foreground">{getDateDisplay(lang)}</p>
          </div>

          <form onSubmit={handleSearch} className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, 'searchPlaceholder')}
              className="h-10 rounded-xl bg-card/85 pl-10 text-sm shadow-2xs"
            />
          </form>

          <QuickLinksPanel />

          <HomeAcceleratorCard />
        </aside>
      </div>
    </div>
  );
}
