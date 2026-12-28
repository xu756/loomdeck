import type { ProxyNode } from '@/types';

export interface NodeLatencyResult {
  host: string;
  latencyMs: number | null; // null means timeout or unreachable
  status: 'fast' | 'medium' | 'slow' | 'error';
}

export function classifyLatency(ms: number | null): NodeLatencyResult['status'] {
  if (ms === null) return 'error';
  if (ms < 220) return 'fast';
  if (ms < 600) return 'medium';
  return 'slow';
}

export async function measureProxyNodeLatency(
  host: string,
  timeoutMs = 4500,
): Promise<NodeLatencyResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();

  try {
    // Use no-cors lightweight probe with cache-busting query so browser measures real TLS + TTFB
    await fetch(`https://${host}/favicon.ico?_ld_ping=${Date.now()}`, {
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    return {
      host,
      latencyMs,
      status: classifyLatency(latencyMs),
    };
  } catch {
    return {
      host,
      latencyMs: null,
      status: 'error',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function measureAllProxyNodes(
  nodes: ProxyNode[],
): Promise<Record<string, NodeLatencyResult>> {
  const results = await Promise.all(nodes.map((node) => measureProxyNodeLatency(node.host)));
  const map: Record<string, NodeLatencyResult> = {};
  for (const res of results) {
    map[res.host] = res;
  }
  return map;
}

export function pickFastestNodeHost(
  results: Record<string, NodeLatencyResult>,
): string | null {
  let fastestHost: string | null = null;
  let bestMs = Number.POSITIVE_INFINITY;

  for (const item of Object.values(results)) {
    if (item.latencyMs !== null && item.latencyMs < bestMs) {
      bestMs = item.latencyMs;
      fastestHost = item.host;
    }
  }
  return fastestHost;
}
