export type SupportedAiProvider = 'openai' | 'anthropic';

export const DEFAULT_WORKSPACE_ID = 'local';

export function resolveWorkspaceId(envValue?: string | null): string {
  const cleaned = (envValue || '').trim().toLowerCase();
  if (!cleaned) return DEFAULT_WORKSPACE_ID;
  const sanitized = cleaned.replace(/[^a-z0-9._@-]/g, '');
  return sanitized || DEFAULT_WORKSPACE_ID;
}

export function normalizeAiProvider(raw?: string | null): SupportedAiProvider {
  const lower = String(raw || '').trim().toLowerCase();
  if (lower === 'anthropic' || lower === 'claude') {
    return 'anthropic';
  }
  return 'openai';
}

export function getDefaultModelForProvider(provider: SupportedAiProvider): string {
  return provider === 'anthropic' ? 'claude-3-5-sonnet-20241022' : 'gpt-4o-mini';
}

export function parseOAuthScopes(rawScope?: string | null): string[] {
  const parts = String(rawScope || '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? Array.from(new Set(parts)) : ['mcp:tools'];
}

export function isAllowedOAuthRedirectUri(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
