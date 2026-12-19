// src/utils/toolCache.ts

export interface CachedTool {
  id: string;
  name: string;
  description: string;
  toolSchema?: any;
  schema?: any;
  config?: any;
  createdAt?: string;
  [key: string]: any;
}

const CACHE_PREFIX = 'mcp_tools_cache_v2_';
const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes TTL

const inMemoryCaches: Record<string, {
  timestamp: number;
  toolsMap: Record<string, CachedTool>;
  toolsList: CachedTool[];
}> = {};

function getStorageKey(endpoint: string): string {
  const cleanEndpoint = (endpoint || '/api/tools').replace(/[^a-zA-Z0-9_]/g, '_');
  return `${CACHE_PREFIX}${cleanEndpoint}`;
}

/**
 * Get cached tools index from localStorage or in-memory for a specific endpoint
 */
export function getCachedToolsIndex(endpoint = '/api/tools'): { toolsMap: Record<string, CachedTool>; toolsList: CachedTool[]; isFresh: boolean } | null {
  try {
    const key = getStorageKey(endpoint);
    if (inMemoryCaches[key]) {
      const isFresh = (Date.now() - inMemoryCaches[key].timestamp) < CACHE_TTL_MS;
      return { ...inMemoryCaches[key], isFresh };
    }

    const raw = localStorage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.toolsList)) {
      return null;
    }

    const isFresh = (Date.now() - (parsed.timestamp || 0)) < CACHE_TTL_MS;
    
    inMemoryCaches[key] = {
      timestamp: parsed.timestamp || Date.now(),
      toolsMap: parsed.toolsMap || {},
      toolsList: parsed.toolsList || []
    };

    return {
      toolsMap: inMemoryCaches[key].toolsMap,
      toolsList: inMemoryCaches[key].toolsList,
      isFresh
    };
  } catch (err) {
    console.warn('[ToolCache] Failed to read cached tools:', err);
    return null;
  }
}

/**
 * Save or update tools index in localStorage and in-memory
 */
export function setCachedToolsIndex(toolsList: CachedTool[], endpoint = '/api/tools'): void {
  try {
    const key = getStorageKey(endpoint);
    const toolsMap: Record<string, CachedTool> = {};
    if (Array.isArray(toolsList)) {
      for (const t of toolsList) {
        if (t && t.id) {
          toolsMap[t.id] = t;
        }
      }
    }

    const timestamp = Date.now();
    inMemoryCaches[key] = {
      timestamp,
      toolsMap,
      toolsList: Array.isArray(toolsList) ? toolsList : []
    };

    localStorage.setItem(key, JSON.stringify({
      timestamp,
      toolsMap,
      toolsList: inMemoryCaches[key].toolsList
    }));

    window.dispatchEvent(new CustomEvent('tools-cache-updated', { detail: { count: toolsList.length, endpoint } }));
  } catch (err) {
    console.warn('[ToolCache] Failed to write tools cache:', err);
  }
}

/**
 * Invalidate all tool cache indexes across all endpoints
 */
export function invalidateToolCache(notify = true): void {
  for (const k of Object.keys(inMemoryCaches)) {
    delete inMemoryCaches[k];
  }
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('mcp_tools_cache_') || k.startsWith(CACHE_PREFIX))) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch (err) {}

  if (notify) {
    window.dispatchEvent(new CustomEvent('tools-cache-updated', { detail: { invalidated: true } }));
    window.dispatchEvent(new CustomEvent('tools-updated'));
  }
}

/**
 * Save or update a single tool in the cache index
 */
export function updateCachedTool(tool: CachedTool, endpoint = '/api/tools'): void {
  if (!tool || !tool.id) return;
  const current = getCachedToolsIndex(endpoint);
  const toolsList = current ? [...current.toolsList] : [];
  
  const idx = toolsList.findIndex(t => t.id === tool.id || t.name === tool.name);
  if (idx !== -1) {
    toolsList[idx] = { ...toolsList[idx], ...tool };
  } else {
    toolsList.unshift(tool);
  }

  setCachedToolsIndex(toolsList, endpoint);
}

/**
 * Remove a tool from the cache index
 */
export function removeCachedTool(toolId: string, endpoint = '/api/tools'): void {
  if (!toolId) return;
  const current = getCachedToolsIndex(endpoint);
  if (!current) return;

  const toolsList = current.toolsList.filter(t => t.id !== toolId && t.name !== toolId);
  setCachedToolsIndex(toolsList, endpoint);
}

/**
 * Fetch tools with stale-while-revalidate caching
 */
export async function fetchToolsCached<T = any>(
  endpoint = '/api/tools',
  headers: Record<string, string> = {},
  forceRefresh = false
): Promise<T[]> {
  if (forceRefresh) {
    invalidateToolCache(false);
  }

  const cached = forceRefresh ? null : getCachedToolsIndex(endpoint);

  // If cache is fresh, return cached tools immediately
  if (cached && cached.isFresh && cached.toolsList.length > 0) {
    // Revalidate in background asynchronously
    fetch(endpoint, { headers })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        const freshList = Array.isArray(data) ? data : (Array.isArray(data?.tools) ? data.tools : null);
        if (freshList) {
          setCachedToolsIndex(freshList, endpoint);
        }
      })
      .catch(() => {});

    return cached.toolsList as unknown as T[];
  }

  // Standard network fetch
  try {
    const res = await fetch(endpoint, { headers });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    const freshList = Array.isArray(data) ? data : (Array.isArray(data?.tools) ? data.tools : []);
    setCachedToolsIndex(freshList, endpoint);
    return freshList as unknown as T[];
  } catch (err) {
    // Fallback to cached data if network fetch fails
    if (cached && cached.toolsList) {
      return cached.toolsList as unknown as T[];
    }
    throw err;
  }
}
