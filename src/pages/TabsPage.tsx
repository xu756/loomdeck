import { Bookmark, Layers } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { OpenTabsPanel } from '@/components/workspace/OpenTabsPanel';
import {
  useOpenTabsQuery,
  useSavedSessionsQuery,
  useThemeSettingsQuery,
} from '@/hooks/use-harbor-data';
import { DEFAULT_THEME_SETTINGS } from '@/lib/chrome-adapter';
import { t } from '@/lib/i18n';
import { isInternalExtensionUrl } from '@/lib/tab-grouping';
import { SessionsPage } from '@/pages/SessionsPage';

export function TabsPage() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery();
  const { data: tabsData } = useOpenTabsQuery();
  const { data: sessions = [] } = useSavedSessionsQuery();

  const lang = theme.language;
  const openCount = (tabsData?.tabs ?? []).filter((tab) => !isInternalExtensionUrl(tab.url)).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-6">
      <Tabs defaultValue="open" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <TabsList className="grid w-full max-w-sm grid-cols-2">
            <TabsTrigger value="open">
              <Layers className="h-3.5 w-3.5" />
              <span>
                {t(lang, 'openTabsTitle')} ({openCount})
              </span>
            </TabsTrigger>
            <TabsTrigger value="sessions">
              <Bookmark className="h-3.5 w-3.5" />
              <span>
                {t(lang, 'sessionsTitle')} ({sessions.length})
              </span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="open">
          <OpenTabsPanel />
        </TabsContent>

        <TabsContent value="sessions">
          <SessionsPage embedded />
        </TabsContent>
      </Tabs>
    </div>
  );
}
