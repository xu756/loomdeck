import type { BrowserTabGroup, ManualGroup, OpenTabItem, TabGroupBucket } from '@/types';
import { extractHostname } from './utils';

export function isInternalExtensionUrl(url: string): boolean {
  if (!url) return true;
  return (
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:')
  );
}

export function isHomepageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return cleanPath === '' && !parsed.search;
  } catch {
    return false;
  }
}

export function findDuplicateTabs(tabs: OpenTabItem[]): OpenTabItem[] {
  const seen = new Map<string, OpenTabItem>();
  const dupes: OpenTabItem[] = [];

  for (const tab of tabs) {
    if (!tab.url || isInternalExtensionUrl(tab.url)) continue;
    const normalized = tab.url.replace(/#.*$/, '');
    const existing = seen.get(normalized);
    if (!existing) {
      seen.set(normalized, tab);
    } else {
      // Prefer keeping active or pinned tab
      if ((tab.active || tab.pinned) && !existing.active && !existing.pinned) {
        dupes.push(existing);
        seen.set(normalized, tab);
      } else {
        dupes.push(tab);
      }
    }
  }
  return dupes;
}

export function groupOpenTabs(
  tabs: OpenTabItem[],
  chromeGroups: BrowserTabGroup[] = [],
  manualGroups: ManualGroup[] = [],
  searchQuery = '',
): TabGroupBucket[] {
  const query = searchQuery.trim().toLowerCase();
  const visibleTabs = tabs.filter((tab) => {
    if (isInternalExtensionUrl(tab.url)) return false;
    if (!query) return true;
    return (
      tab.title.toLowerCase().includes(query) ||
      tab.url.toLowerCase().includes(query)
    );
  });

  const chromeGroupMap = new Map(chromeGroups.map((g) => [g.id, g]));
  const buckets = new Map<string, TabGroupBucket>();
  const assignedTabIds = new Set<number>();

  // 1. Chrome native tab groups first
  for (const tab of visibleTabs) {
    if (tab.groupId > -1) {
      const cg = chromeGroupMap.get(tab.groupId);
      const bucketId = `cg:${tab.groupId}`;
      if (!buckets.has(bucketId)) {
        buckets.set(bucketId, {
          id: bucketId,
          title: cg?.title?.trim() || `Group ${tab.groupId}`,
          kind: 'chrome-group',
          accent: cg?.color || 'blue',
          tabs: [],
        });
      }
      buckets.get(bucketId)!.tabs.push(tab);
      assignedTabIds.add(tab.id);
    }
  }

  // 2. Manual user groups
  for (const group of manualGroups) {
    const urlSet = new Set(group.tabUrls);
    const matched = visibleTabs.filter(
      (tab) => !assignedTabIds.has(tab.id) && urlSet.has(tab.url),
    );
    if (matched.length > 0) {
      buckets.set(`manual:${group.id}`, {
        id: `manual:${group.id}`,
        title: group.name,
        kind: 'manual',
        tabs: matched,
      });
      matched.forEach((t) => assignedTabIds.add(t.id));
    }
  }

  // 3. Domain grouping + Homepages bucket
  const domainMap = new Map<string, OpenTabItem[]>();
  const homepages: OpenTabItem[] = [];

  for (const tab of visibleTabs) {
    if (assignedTabIds.has(tab.id)) continue;
    const host = extractHostname(tab.url);
    const existing = domainMap.get(host) ?? [];
    existing.push(tab);
    domainMap.set(host, existing);
  }

  for (const [host, hostTabs] of domainMap.entries()) {
    if (hostTabs.length === 1 && isHomepageUrl(hostTabs[0].url)) {
      homepages.push(hostTabs[0]);
      continue;
    }
    buckets.set(`domain:${host}`, {
      id: `domain:${host}`,
      title: host,
      kind: 'domain',
      tabs: hostTabs,
    });
  }

  const ordered = [...buckets.values()].sort((a, b) => {
    const rank = { 'chrome-group': 0, manual: 1, domain: 2, homepages: 3 };
    if (rank[a.kind] !== rank[b.kind]) return rank[a.kind] - rank[b.kind];
    if (b.tabs.length !== a.tabs.length) return b.tabs.length - a.tabs.length;
    return a.title.localeCompare(b.title);
  });

  if (homepages.length > 0) {
    ordered.push({
      id: 'homepages',
      title: 'Homepages',
      kind: 'homepages',
      tabs: homepages,
    });
  }

  return ordered;
}
