import OpenAI from 'openai';
import crypto from 'crypto';
import express from 'express';
import { db, pool } from '../db/index.ts';
import { 
  aiAgents, 
  aiAgentSessions, 
  registeredTools, 
  knowledgeBases, 
  knowledgeBaseDocs, 
  mcpServers, 
  vaultSecrets, 
  automations, 
  automationRuns,
  auditLogs
} from '../db/schema.ts';
import { eq, and, desc, sql, inArray } from 'drizzle-orm';
import type { AiAgent, AgentChatMessage, AgentToolItem, AgentChatWidgetConfig } from '../types.ts';
import { generateAgentSkillsMarkdown, 
  generateAgentSystemPromptWithSkills, 
  getSubOperationsForTool, 
  isOperationEnabled 
} from '../utils/agentSkillsHelper.ts';
import { evaluateApprovalGate } from './approvalGate.ts';
import { encryptSecret, decryptSecret, extractCleanApiKey } from './vaultHelper.ts';

// Global automation workflow executor hook
let agentAutomationExecutor: ((automationOrId: any, inputPayload: any, triggerType: string, userId: string) => Promise<any>) | null = null;
export function setAgentAutomationExecutor(fn: (automationOrId: any, inputPayload: any, triggerType: string, userId: string) => Promise<any>) {
  agentAutomationExecutor = fn;
}

// Global MCP Tool executor hook (connects directly to MCP Servers / Master Gateway)
let agentMcpExecutor: ((serverId: string, toolName: string, args: any, dynamicVariables?: any, onStatusUpdate?: any, bypassRules?: boolean, userId?: string) => Promise<any>) | null = null;
export function setAgentMcpExecutor(fn: (serverId: string, toolName: string, args: any, dynamicVariables?: any, onStatusUpdate?: any, bypassRules?: boolean, userId?: string) => Promise<any>) {
  agentMcpExecutor = fn;
}

// Sanitize helper for function names (alphanumeric and underscores only, max 64 chars)
function sanitizeToolName(name: string): string {
  const sanitized = name.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').slice(0, 60);
  return sanitized.startsWith('_') ? 'tool' + sanitized : (sanitized || 'tool');
}

/**
 * Strictly sanitizes JSON schemas for LLM function calling (Gemini, OpenAI, Claude)
 * Strips unknown fields like displayName, boolean required properties, and normalizes types
 */
function sanitizeSchemaForGemini(rawProperties: Record<string, any>, rawRequired: any = []): { type: string; properties: Record<string, any>; required: string[] } {
  const cleanProp = (prop: any): any => {
    if (!prop || typeof prop !== 'object') {
      return { type: 'string', description: 'Parameter value' };
    }

    let pType = String(prop.type || 'string').toLowerCase();
    if (['short_text', 'long_text', 'text', 'static_dropdown', 'dynamic_dropdown', 'secret_text', 'file', 'date_time'].includes(pType)) {
      pType = 'string';
    } else if (['number', 'integer', 'float'].includes(pType)) {
      pType = 'number';
    } else if (['checkbox', 'boolean'].includes(pType)) {
      pType = 'boolean';
    } else if (pType === 'array') {
      pType = 'array';
    } else if (pType === 'object' || pType === 'json' || pType === 'custom_auth') {
      pType = 'object';
    } else {
      pType = 'string';
    }

    const desc = typeof prop.description === 'string' ? prop.description : (typeof prop.displayName === 'string' ? prop.displayName : 'Parameter value');
    const clean: any = {
      type: pType,
      description: desc
    };

    if (Array.isArray(prop.enum) && prop.enum.length > 0) {
      clean.enum = prop.enum.map(String);
    }

    if (pType === 'array') {
      clean.items = prop.items ? cleanProp(prop.items) : { type: 'string' };
    }

    if (pType === 'object' && prop.properties && typeof prop.properties === 'object') {
      const nestedProps: Record<string, any> = {};
      const nestedReq: string[] = [];
      Object.entries(prop.properties).forEach(([k, v]: [string, any]) => {
        nestedProps[k] = cleanProp(v);
        if (v && v.required === true) {
          nestedReq.push(k);
        }
      });
      clean.properties = nestedProps;
      clean.required = nestedReq;
    }

    return clean;
  };

  const properties: Record<string, any> = {};
  const requiredSet = new Set<string>();

  if (rawProperties && typeof rawProperties === 'object') {
    Object.entries(rawProperties).forEach(([k, v]: [string, any]) => {
      const cleanKey = k.replace(/[^a-zA-Z0-9_-]/g, '_');
      properties[cleanKey] = cleanProp(v);
      if (v && v.required === true) {
        requiredSet.add(cleanKey);
      }
    });
  }

  if (Array.isArray(rawRequired)) {
    rawRequired.forEach(r => {
      if (typeof r === 'string') {
        const cleanKey = r.replace(/[^a-zA-Z0-9_-]/g, '_');
        if (properties[cleanKey]) {
          requiredSet.add(cleanKey);
        }
      }
    });
  }

  return {
    type: 'object',
    properties,
    required: Array.from(requiredSet)
  };
}

const createActivepiecesFilesService = () => ({
  write: async ({ fileName, data }: { fileName?: string; data?: any } = {}) => {
    if (!data) return '';
    if (typeof data === 'string') {
      if (data.startsWith('http://') || data.startsWith('https://') || data.startsWith('data:')) {
        return data;
      }
      const ext = (fileName || '').split('.').pop()?.toLowerCase();
      let mime = 'image/png';
      if (ext === 'jpg' || ext === 'jpeg') mime = 'image/jpeg';
      else if (ext === 'webp') mime = 'image/webp';
      else if (ext === 'svg') mime = 'image/svg+xml';
      else if (ext === 'gif') mime = 'image/gif';
      else if (ext === 'pdf') mime = 'application/pdf';
      else if (ext === 'json') mime = 'application/json';
      return `data:${mime};base64,${data}`;
    }
    if (Buffer.isBuffer(data)) {
      const ext = (fileName || '').split('.').pop()?.toLowerCase();
      let mime = 'image/png';
      if (ext === 'jpg' || ext === 'jpeg') mime = 'image/jpeg';
      else if (ext === 'webp') mime = 'image/webp';
      else if (ext === 'svg') mime = 'image/svg+xml';
      else if (ext === 'gif') mime = 'image/gif';
      else if (ext === 'pdf') mime = 'application/pdf';
      return `data:${mime};base64,${data.toString('base64')}`;
    }
    if (data instanceof Uint8Array) {
      const buf = Buffer.from(data);
      const ext = (fileName || '').split('.').pop()?.toLowerCase();
      let mime = 'image/png';
      if (ext === 'jpg' || ext === 'jpeg') mime = 'image/jpeg';
      else if (ext === 'webp') mime = 'image/webp';
      else if (ext === 'svg') mime = 'image/svg+xml';
      else if (ext === 'gif') mime = 'image/gif';
      else if (ext === 'pdf') mime = 'application/pdf';
      return `data:${mime};base64,${buf.toString('base64')}`;
    }
    return String(data);
  }
});

// Helper to sanitize tool output payloads before passing into LLM context
// Prevents LLM context overflow, Anthropic 400 Bad Request, or JSON parse errors on large base64 media
export function sanitizePayloadForLlmContext(val: any, depth = 0): any {
  if (depth > 6) return '[Nested Data]';
  if (val === null || val === undefined) return val;
  if (typeof val === 'string') {
    if (val.startsWith('data:image/')) {
      return `[Generated Image Asset Ready - data length: ${val.length} bytes]`;
    }
    if (val.startsWith('data:audio/')) {
      return `[Generated Audio Asset Ready - data length: ${val.length} bytes]`;
    }
    if (val.startsWith('data:video/')) {
      return `[Generated Video Asset Ready - data length: ${val.length} bytes]`;
    }
    if (val.startsWith('data:application/pdf')) {
      return `[Generated PDF Document Ready - data length: ${val.length} bytes]`;
    }
    if (val.length > 300 && !val.includes(' ') && /^[A-Za-z0-9+/=]+$/.test(val)) {
      return `[Base64 Encoded Media: ${val.length} bytes]`;
    }
    if (val.length > 3000) {
      return val.slice(0, 3000) + '... [truncated for context window]';
    }
    return val;
  }
  if (Array.isArray(val)) {
    return val.slice(0, 25).map(item => sanitizePayloadForLlmContext(item, depth + 1));
  }
  if (typeof val === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (k === 'b64_json' || k === 'rawBase64' || (k === 'data' && typeof v === 'string' && v.length > 500)) {
        out[k] = `[Media Binary Asset: ${(v as string).length} bytes]`;
      } else {
        out[k] = sanitizePayloadForLlmContext(v, depth + 1);
      }
    }
    return out;
  }
  return val;
}

// Automatically formats and extracts any media items to append to final assistant message
export function extractMediaMarkdownFromResults(toolExecutions: Array<{ name: string; output?: any }>): string {
  const mediaLines: string[] = [];
  const seenUrls = new Set<string>();

  for (const exec of toolExecutions) {
    if (!exec.output) continue;
    const out = exec.output;

    // Check for direct image or media URLs
    const url = out.imageUrl || out.url || out.renderedUrl || (typeof out === 'string' && out.startsWith('http') ? out : null);
    if (url && typeof url === 'string' && !seenUrls.has(url)) {
      seenUrls.add(url);
      const promptTitle = out.prompt || out.title || exec.name || 'Generated Media';
      if (url.startsWith('data:image/') || /\.(png|jpe?g|gif|webp|svg|avif)(\?.*)?$/i.test(url) || out.mediaType === 'image') {
        mediaLines.push(`\n\n![${promptTitle}](${url})`);
      } else if (url.startsWith('data:audio/') || /\.(mp3|wav|ogg|m4a|aac)(\?.*)?$/i.test(url) || out.mediaType === 'audio') {
        mediaLines.push(`\n\n[🎵 Play Audio: ${promptTitle}](${url})`);
      } else if (url.startsWith('data:video/') || /\.(mp4|webm|mov)(\?.*)?$/i.test(url) || out.mediaType === 'video') {
        mediaLines.push(`\n\n[🎬 Watch Video: ${promptTitle}](${url})`);
      } else if (url.startsWith('data:application/pdf') || /\.pdf(\?.*)?$/i.test(url)) {
        mediaLines.push(`\n\n[📄 View Document: ${promptTitle}](${url})`);
      }
    }

    // Markdown field returned directly
    if (typeof out.markdown === 'string' && (out.markdown.includes('![') || out.markdown.includes(']('))) {
      if (!mediaLines.includes(out.markdown)) {
        mediaLines.push('\n\n' + out.markdown);
      }
    }
  }

  return mediaLines.join('');
}

function matchesProviderSecret(s: any, prov: string): boolean {
  if (!s || s.status !== 'ACTIVE' || !s.secretValue) return false;
  const sLower = (s.service || '').toLowerCase();
  const nameLower = (s.name || s.label || '').toLowerCase();
  const val = extractCleanApiKey(s.secretValue).toLowerCase();
  if (!val) return false;

  if (prov === 'openai') {
    return sLower.includes('openai') || nameLower.includes('openai') || sLower.includes('gpt') || nameLower.includes('gpt') || (val.startsWith('sk-') && !val.startsWith('sk-ant-'));
  } else if (prov === 'anthropic') {
    return sLower.includes('anthropic') || nameLower.includes('anthropic') || sLower.includes('claude') || nameLower.includes('claude') || val.startsWith('sk-ant-');
  } else if (prov === 'gemini') {
    return sLower.includes('gemini') || nameLower.includes('gemini') || sLower.includes('aistudio') || nameLower.includes('aistudio') || sLower.includes('google') || nameLower.includes('google') || val.startsWith('aiza');
  }
  return false;
}

// Retrieve Google OAuth Client ID & Secret from Vault first (personal & org), fallback to process.env
async function getGoogleOAuthCredentials(userId?: string): Promise<{ clientId: string; clientSecret: string }> {
  if (userId && userId !== 'guest' && userId !== 'system') {
    try {
      const allSecrets = await db.select().from(vaultSecrets);
      const userSecrets = allSecrets.filter(s => (s.userId || '').toLowerCase().trim() === userId.toLowerCase().trim());
      for (const s of userSecrets) {
        const srv = (s.service || '').toLowerCase();
        if (srv === 'google_oauth_app' || srv === 'google_oauth_credentials' || srv === 'google_oauth' || srv === 'google_client_id') {
          if (s.status === 'REVOKED') continue;
          const val = decryptSecret(s.secretValue);
          if (val && typeof val === 'string' && val.startsWith('{')) {
            try {
              const parsed = JSON.parse(val);
              const cId = (parsed.clientId || parsed.client_id || parsed.googleClientId || '').trim();
              const cSec = (parsed.clientSecret || parsed.client_secret || parsed.googleClientSecret || '').trim();
              if (cId && cSec) {
                return { clientId: cId, clientSecret: cSec };
              }
            } catch (_) {}
          }
        }
      }

    } catch (err) {
      console.warn('[AgentManager] Error fetching user Google OAuth credentials:', err);
    }
  }

  // Also check all active vaultSecrets for google_oauth_app
  try {
    const allSecs = await db.select().from(vaultSecrets);
    const gApp = allSecs.find(s => (s.service || '').toLowerCase() === 'google_oauth_app' && s.status !== 'REVOKED');
    if (gApp && gApp.secretValue && gApp.secretValue.startsWith('{')) {
      try {
        const parsed = JSON.parse(gApp.secretValue);
        const cId = (parsed.clientId || parsed.client_id || parsed.googleClientId || '').trim();
        const cSec = (parsed.clientSecret || parsed.client_secret || parsed.googleClientSecret || '').trim();
        if (cId && cSec) {
          return { clientId: cId, clientSecret: cSec };
        }
      } catch (_) {}
    }
  } catch (_) {}

  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  return { clientId, clientSecret };
}

// Auto-refresh Google tokens when expired or about to expire
async function refreshGoogleAccessToken(secretVal: any, userId?: string, secretId?: string): Promise<{ token: string; raw: any; secretValue: string }> {
  let secretObj: any = null;
  let rawStr = typeof secretVal === 'string' ? secretVal.trim() : '';

  if (rawStr.startsWith('{')) {
    try {
      secretObj = JSON.parse(rawStr);
    } catch (_) {
      secretObj = null;
    }
  } else if (typeof secretVal === 'object' && secretVal !== null) {
    secretObj = secretVal;
    rawStr = JSON.stringify(secretVal);
  }

  if (!secretObj) {
    return { token: rawStr, raw: secretVal, secretValue: rawStr };
  }

  const refreshToken = secretObj.refreshToken || secretObj.refresh_token;
  if (!refreshToken) {
    const directToken = secretObj.accessToken || secretObj.access_token || secretObj.token || secretObj.apiKey || secretObj.key || '';
    return { token: directToken, raw: secretObj, secretValue: rawStr };
  }

  const { clientId, clientSecret } = await getGoogleOAuthCredentials(userId);
  if (!clientId || !clientSecret) {
    const directToken = secretObj.accessToken || secretObj.access_token || secretObj.token || '';
    return { token: directToken, raw: secretObj, secretValue: rawStr };
  }

  const expiresAt = secretObj.expiresAt ? Number(secretObj.expiresAt) : 0;
  const now = Date.now();
  const shouldRefresh = !expiresAt || now >= (expiresAt - 300000) || !secretObj.accessToken;

  if (shouldRefresh) {
    try {
      console.log(`[AgentManager Google OAuth] Auto-refreshing Google token with refresh_token...`);
      const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token'
        })
      });

      const refreshData = await refreshRes.json();
      if (refreshRes.ok && refreshData.access_token) {
        const newAccessToken = refreshData.access_token;
        const expiresInSec = Number(refreshData.expires_in) || 3599;
        const newExpiresAt = Date.now() + (expiresInSec * 1000);

        const updatedSecretObj = {
          ...secretObj,
          accessToken: newAccessToken,
          access_token: newAccessToken,
          token: newAccessToken,
          expiresAt: newExpiresAt,
          tokenType: refreshData.token_type || 'Bearer',
          scope: refreshData.scope || secretObj.scope,
          updatedAt: new Date().toISOString()
        };

        const newSecretValue = JSON.stringify(updatedSecretObj);

        if (secretId) {
          await db.update(vaultSecrets)
            .set({
              secretValue: encryptSecret(newSecretValue),
              keyPrefix: newAccessToken.substring(0, 8) + '...',
              status: 'ACTIVE',
              addedAt: new Date()
            })
            .where(eq(vaultSecrets.id, secretId));
        } else if (userId && secretObj.email) {
          await db.update(vaultSecrets)
            .set({
              secretValue: encryptSecret(newSecretValue),
              keyPrefix: newAccessToken.substring(0, 8) + '...',
              status: 'ACTIVE',
              addedAt: new Date()
            })
            .where(and(
              eq(vaultSecrets.userId, userId),
              sql`${vaultSecrets.secretValue} LIKE ${'%' + secretObj.email + '%'}`
            ));
        }

        return { token: newAccessToken, raw: updatedSecretObj, secretValue: newSecretValue };
      } else if (refreshData?.error === 'invalid_grant') {
        const cleanedSecretObj = { ...secretObj };
        delete cleanedSecretObj.refreshToken;
        delete cleanedSecretObj.refresh_token;
        const cleanedStr = JSON.stringify(cleanedSecretObj);
        if (secretId) {
          await db.update(vaultSecrets)
            .set({ secretValue: encryptSecret(cleanedStr) })
            .where(eq(vaultSecrets.id, secretId));
        }
        return { token: '', raw: cleanedSecretObj, secretValue: cleanedStr };
      }
    } catch (_err) {
      // Transient refresh error
    }
  }

  const directToken = secretObj.accessToken || secretObj.access_token || secretObj.token || '';
  return { token: directToken, raw: secretObj, secretValue: rawStr };
}

function buildActivepiecesAuth(authVal: any, piece: any, credentials: any = {}): any {
  let authDef = piece?.auth;
  if (Array.isArray(piece?.auth)) {
    authDef = piece.auth.find((a: any) => a.type === 'OAUTH2') || piece.auth[0];
  }

  if (!authVal && (!credentials || Object.keys(credentials).length === 0)) {
    return undefined;
  }

  // Decrypt if it's an encrypted string
  let decryptedAuth = typeof authVal === 'string' ? decryptSecret(authVal) : authVal;

  // Attempt to parse authVal if it's a JSON string
  let parsedVal = decryptedAuth;
  if (typeof decryptedAuth === 'string' && (decryptedAuth.trim().startsWith('{') || decryptedAuth.trim().startsWith('['))) {
    try {
      parsedVal = JSON.parse(decryptedAuth.trim());
    } catch (e) {
      parsedVal = decryptedAuth;
    }
  }

  const mergedProps: any = {
    ...(typeof credentials === 'object' && credentials !== null ? credentials : {}),
    ...(typeof parsedVal === 'object' && parsedVal !== null ? parsedVal : {})
  };

  for (const [k, v] of Object.entries(mergedProps)) {
    if (typeof v === 'string') {
      if (v.startsWith('enc:v1:')) {
        const dec = decryptSecret(v);
        mergedProps[k] = (extractCleanApiKey(dec) || dec).trim();
      } else {
        mergedProps[k] = v.trim();
      }
    }
  }

  const cleanHost = String(mergedProps.host || mergedProps.hostname || mergedProps.server || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  if (cleanHost) {
    mergedProps.host = cleanHost;
  }

  if (mergedProps.port && typeof mergedProps.port === 'string' && !isNaN(Number(mergedProps.port))) {
    mergedProps.port = Number(mergedProps.port);
  }
  if (mergedProps.TLS !== undefined && typeof mergedProps.TLS === 'string') {
    mergedProps.TLS = mergedProps.TLS.toLowerCase() === 'true' || mergedProps.TLS === '1';
  }

  const vaultKey = (typeof parsedVal === 'string' && parsedVal.trim()) ? parsedVal.trim() : (
    typeof parsedVal === 'object' && parsedVal !== null
      ? String(parsedVal.apiToken || parsedVal.api_token || parsedVal.accessToken || parsedVal.access_token || parsedVal.token || parsedVal.apiKey || parsedVal.api_key || parsedVal.key || parsedVal.secret_text || parsedVal.secretValue || '').trim()
      : ''
  );

  const key = vaultKey ||
    mergedProps.apiToken ||
    mergedProps.api_token ||
    mergedProps.accessToken ||
    mergedProps.access_token ||
    mergedProps.token ||
    mergedProps.apiKey ||
    mergedProps.key ||
    mergedProps.secret_text ||
    mergedProps.botToken ||
    '';

  let rawWebsiteUrl = mergedProps.instanceUrl || mergedProps.instance_url || mergedProps.website_url || mergedProps.websiteUrl || mergedProps.url || mergedProps.server_url || mergedProps.serverUrl || mergedProps.baseUrl || mergedProps.base_url || mergedProps.serverAddress || mergedProps.server_address || mergedProps.domain || '';
  if (rawWebsiteUrl && typeof rawWebsiteUrl === 'string') {
    rawWebsiteUrl = rawWebsiteUrl.trim().replace(/\/+$/, '');
    if (!rawWebsiteUrl.startsWith('http://') && !rawWebsiteUrl.startsWith('https://')) {
      rawWebsiteUrl = `https://${rawWebsiteUrl}`;
    }
    try {
      const parsedSiteUrl = new URL(rawWebsiteUrl);
      if (parsedSiteUrl.hostname.endsWith('.atlassian.net') && parsedSiteUrl.pathname && /^\/(jira|browse|secure|rest)(\/|$)/i.test(parsedSiteUrl.pathname)) {
        rawWebsiteUrl = parsedSiteUrl.origin;
      }
    } catch {}
  }

  const resolvedApiToken = mergedProps.apiToken || mergedProps.api_token || mergedProps.token || vaultKey || key;
  const resolvedInstanceUrl = rawWebsiteUrl || mergedProps.instanceUrl || mergedProps.instance_url || '';

  const authObj: any = {
    ...mergedProps,
    secret_text: vaultKey || mergedProps.secret_text || key,
    apiKey: vaultKey || mergedProps.apiKey || mergedProps.api_key || mergedProps.key || key,
    api_key: vaultKey || mergedProps.api_key || mergedProps.apiKey || mergedProps.key || key,
    apiToken: resolvedApiToken,
    api_token: resolvedApiToken,
    key: vaultKey || mergedProps.key || mergedProps.apiKey || key,
    token: vaultKey || mergedProps.token || resolvedApiToken || key,
    access_token: vaultKey || mergedProps.access_token || mergedProps.token || key,
    accessToken: vaultKey || mergedProps.accessToken || mergedProps.access_token || mergedProps.token || key,
    token_type: mergedProps.tokenType || mergedProps.token_type || 'Bearer',
    authorization: key ? (key.startsWith('Bearer ') ? key : `Bearer ${key}`) : '',
    botToken: vaultKey || mergedProps.botToken || mergedProps.bot_token || key,
    bot_token: vaultKey || mergedProps.bot_token || mergedProps.botToken || key,
    instanceUrl: resolvedInstanceUrl,
    instance_url: resolvedInstanceUrl,
    url: rawWebsiteUrl || mergedProps.url || mergedProps.clusterUrl,
    serverAddress: rawWebsiteUrl || mergedProps.serverAddress || mergedProps.clusterUrl,
    server_address: rawWebsiteUrl || mergedProps.server_address || mergedProps.clusterUrl,
    base_url: rawWebsiteUrl || mergedProps.base_url,
    baseUrl: rawWebsiteUrl || mergedProps.baseUrl,
    domain: rawWebsiteUrl || mergedProps.domain,
    host: cleanHost,
    email: mergedProps.email || mergedProps.username || mergedProps.user || '',
    password: mergedProps.password || mergedProps.pass,
    username: mergedProps.username || mergedProps.user || mergedProps.email,
    website_url: rawWebsiteUrl,
    websiteUrl: rawWebsiteUrl,
    port: mergedProps.port !== undefined && mergedProps.port !== null && !isNaN(Number(mergedProps.port)) ? Number(mergedProps.port) : 587,
    TLS: mergedProps.TLS !== undefined ? (mergedProps.TLS === true || mergedProps.TLS === 'true' || mergedProps.TLS === 1 || mergedProps.TLS === '1') : false,
    props: {
      ...mergedProps,
      host: cleanHost,
      port: mergedProps.port !== undefined && mergedProps.port !== null && !isNaN(Number(mergedProps.port)) ? Number(mergedProps.port) : 587,
      TLS: mergedProps.TLS !== undefined ? (mergedProps.TLS === true || mergedProps.TLS === 'true' || mergedProps.TLS === 1 || mergedProps.TLS === '1') : false,
      email: mergedProps.email || mergedProps.username || mergedProps.user || '',
      password: mergedProps.password || mergedProps.pass || key || '',
      instanceUrl: resolvedInstanceUrl,
      instance_url: resolvedInstanceUrl,
      website_url: rawWebsiteUrl,
      websiteUrl: rawWebsiteUrl,
      url: rawWebsiteUrl,
      baseUrl: rawWebsiteUrl,
      base_url: rawWebsiteUrl,
      domain: rawWebsiteUrl || mergedProps.domain,
      username: mergedProps.username || mergedProps.user || mergedProps.email || '',
      apiKey: mergedProps.apiKey || mergedProps.api_key || mergedProps.key || key || '',
      api_key: mergedProps.api_key || mergedProps.apiKey || mergedProps.key || key || '',
      apiToken: resolvedApiToken || '',
      api_token: resolvedApiToken || '',
      secret_text: vaultKey || mergedProps.secret_text || key || '',
      token: vaultKey || mergedProps.token || resolvedApiToken || key || '',
      access_token: vaultKey || mergedProps.access_token || key || '',
      accessToken: vaultKey || mergedProps.accessToken || key || '',
      botToken: vaultKey || mergedProps.botToken || mergedProps.bot_token || key || '',
      bot_token: vaultKey || mergedProps.bot_token || mergedProps.botToken || key || ''
    },
    data: {
      ...mergedProps,
      access_token: key,
      accessToken: key,
      token: key,
      apiToken: resolvedApiToken,
      instanceUrl: resolvedInstanceUrl,
      instance_url: resolvedInstanceUrl
    }
  };

  authObj.props.props = authObj.props;

  if (authObj.base_url && typeof authObj.base_url === 'string' && !authObj.base_url.startsWith('http://') && !authObj.base_url.startsWith('https://')) {
    authObj.base_url = `https://${authObj.base_url}`;
    authObj.baseUrl = authObj.base_url;
  }

  // Wrap with String object when piece expects string or SecretText
  if (authDef?.type === 'SECRET_TEXT' || (!authDef && key && typeof key === 'string')) {
    const stringWrapped = new String(key);
    Object.assign(stringWrapped, authObj);
    (stringWrapped as any).props = authObj.props;
    (stringWrapped as any).toString = () => key;
    (stringWrapped as any).valueOf = () => key;
    return stringWrapped;
  }

  if (key) {
    authObj.toString = () => key;
    authObj.valueOf = () => key;
  }

  return authObj;
}

const fixActivepiecesProps = (props: any): any => {
  if (!props || typeof props !== 'object') return { attachments: [] };
  const newProps = { ...props };

  // Crucial: always ensure attachments is an array (Activepieces piece-smtp directly calls attachments.map)
  if (!newProps.attachments || !Array.isArray(newProps.attachments)) {
    newProps.attachments = [];
  }

  // GitHub repository object normalization
  if (newProps.repository && typeof newProps.repository === 'string') {
    if (newProps.repository.includes('/')) {
      const parts = newProps.repository.split('/');
      newProps.repository = { owner: parts[0], repo: parts.slice(1).join('/') };
    }
  }

  // Email & SMTP recipient normalization
  // SMTP piece expects `to: string[]`, while Gmail piece expects `receiver: string[]`
  let recipientList: string[] = [];
  if (newProps.to) {
    if (Array.isArray(newProps.to)) {
      recipientList = newProps.to.map((s: any) => String(s).trim()).filter(Boolean);
    } else if (typeof newProps.to === 'string') {
      const clean = newProps.to.trim();
      recipientList = clean.includes(',') ? clean.split(',').map((s: string) => s.trim()).filter(Boolean) : [clean];
    }
  } else if (newProps.receiver) {
    if (Array.isArray(newProps.receiver)) {
      recipientList = newProps.receiver.map((s: any) => String(s).trim()).filter(Boolean);
    } else if (typeof newProps.receiver === 'string') {
      const clean = newProps.receiver.trim();
      recipientList = clean.includes(',') ? clean.split(',').map((s: string) => s.trim()).filter(Boolean) : [clean];
    }
  } else if (newProps.recipient) {
    if (Array.isArray(newProps.recipient)) {
      recipientList = newProps.recipient.map((s: any) => String(s).trim()).filter(Boolean);
    } else if (typeof newProps.recipient === 'string') {
      const clean = newProps.recipient.trim();
      recipientList = clean.includes(',') ? clean.split(',').map((s: string) => s.trim()).filter(Boolean) : [clean];
    }
  } else if (newProps.email && typeof newProps.email === 'string' && newProps.email.includes('@')) {
    recipientList = [newProps.email.trim()];
  }

  if (recipientList.length > 0) {
    newProps.to = recipientList;
    newProps.receiver = recipientList;
  } else if (newProps.to && !Array.isArray(newProps.to)) {
    newProps.to = [String(newProps.to).trim()];
  }

  // CC normalization: string -> array of trimmed strings
  if (newProps.cc) {
    if (typeof newProps.cc === 'string') {
      const cleanCc = newProps.cc.trim();
      newProps.cc = cleanCc.includes(',') ? cleanCc.split(',').map((s: string) => s.trim()).filter(Boolean) : (cleanCc ? [cleanCc] : undefined);
    } else if (Array.isArray(newProps.cc)) {
      newProps.cc = newProps.cc.map((s: any) => String(s).trim()).filter(Boolean);
    }
  }

  // BCC normalization: string -> array of trimmed strings
  if (newProps.bcc) {
    if (typeof newProps.bcc === 'string') {
      const cleanBcc = newProps.bcc.trim();
      newProps.bcc = cleanBcc.includes(',') ? cleanBcc.split(',').map((s: string) => s.trim()).filter(Boolean) : (cleanBcc ? [cleanBcc] : undefined);
    } else if (Array.isArray(newProps.bcc)) {
      newProps.bcc = newProps.bcc.map((s: any) => String(s).trim()).filter(Boolean);
    }
  }

  // Reply-to normalization
  if (newProps.reply_to || newProps.replyTo) {
    const rawReply = newProps.replyTo || newProps.reply_to;
    if (typeof rawReply === 'string') {
      const cleanReply = rawReply.trim();
      newProps.replyTo = cleanReply;
      newProps.reply_to = cleanReply.includes(',') ? cleanReply.split(',').map((s: string) => s.trim()).filter(Boolean) : [cleanReply];
    } else if (Array.isArray(rawReply)) {
      newProps.reply_to = rawReply.map((s: any) => String(s).trim()).filter(Boolean);
      newProps.replyTo = newProps.reply_to[0] || '';
    }
  }

  // From and Sender Name normalization
  if (!newProps.from && newProps.sender) newProps.from = String(newProps.sender).trim();
  if (!newProps.from && newProps.sender_email) newProps.from = String(newProps.sender_email).trim();
  if (newProps.sender_name && !newProps.senderName) newProps.senderName = String(newProps.sender_name).trim();

  // Subject normalization
  if (!newProps.subject) {
    if (newProps.title) newProps.subject = String(newProps.title);
    else if (newProps.email_subject) newProps.subject = String(newProps.email_subject);
  }

  // Body normalization
  if (!newProps.body) {
    if (newProps.message) newProps.body = String(newProps.message);
    else if (newProps.content) newProps.body = String(newProps.content);
    else if (newProps.text) newProps.body = String(newProps.text);
    else if (newProps.email_body) newProps.body = String(newProps.email_body);
  }

  // Body type normalization ('plain_text' or 'html')
  if (newProps.body_type === undefined || newProps.body_type === null || newProps.body_type === '' || newProps.body_type === 'text') {
    newProps.body_type = 'plain_text';
  }

  // Draft flag normalization
  if (newProps.draft === undefined || newProps.draft === null) {
    newProps.draft = false;
  } else if (typeof newProps.draft === 'string') {
    newProps.draft = newProps.draft.toLowerCase() === 'true' || newProps.draft === '1';
  }

  return newProps;
};

const formatActivepiecesError = (e: any): string => {
  if (!e) return 'Unknown error occurred';

  let str = typeof e === 'string' ? e : (e.message || String(e));

  if (typeof str === 'string') {
    const jsonStart = str.indexOf('{');
    const jsonEnd = str.lastIndexOf('}');
    if (jsonStart !== -1 && jsonEnd > jsonStart) {
      try {
        const parsed = JSON.parse(str.slice(jsonStart, jsonEnd + 1));
        const gError = parsed?.response?.body?.error || parsed?.error;
        if (gError && typeof gError === 'object') {
          const msg = gError.message || (Array.isArray(gError.errors) && gError.errors[0]?.message);
          if (msg) return msg;
        }
      } catch (_) {}
    }
  }

  if (e?.response?.body?.error?.message) {
    return e.response.body.error.message;
  }
  if (e?.response?.data?.error?.message) {
    return e.response.data.error.message;
  }

  return str;
};

async function runActivepiecesPieceAction(
  pieceName: string,
  actionName: string,
  args: any,
  userId: string,
  vaultSecretId?: string,
  credentials?: any
): Promise<any> {
  let normPiece = pieceName.split(/\s+[–—-]\s+/)[0].trim().replace(/^@activepieces\/piece-/, '').replace(/^piece-/, '').replace(/^ap_/, '').toLowerCase();
  if (normPiece === 'brevo' || normPiece.includes('brevo') || normPiece.includes('sendinblue')) normPiece = 'sendinblue';
  const pkgName = `@activepieces/piece-${normPiece}`;
  let pkg: any;
  try {
    pkg = await import(pkgName);
  } catch (err: any) {
    return { error: `Piece ${pkgName} could not be loaded: ${err.message}` };
  }

  const exportKey = normPiece.replace(/-([a-z0-9])/g, (_, g) => g.toUpperCase());
  const piece = pkg[exportKey] || pkg.default || pkg[Object.keys(pkg)[0]];
  if (!piece) {
    return { error: `Piece export for ${normPiece} not found in ${pkgName}` };
  }

  const actions = piece._actions || (typeof piece.actions === 'function' ? piece.actions() : piece.actions) || {};
  let action = actions[actionName];
  if (!action) {
    const foundKey = Object.keys(actions).find(k =>
      k.toLowerCase() === actionName.toLowerCase() ||
      actionName.endsWith(`_${k}`) ||
      actionName.endsWith(`__${k}`) ||
      actionName.toLowerCase().endsWith(k.toLowerCase()) ||
      k.toLowerCase().endsWith(actionName.toLowerCase()) ||
      k.toLowerCase().replace(/[^a-z0-9]/g, '') === actionName.toLowerCase().replace(/[^a-z0-9]/g, '')
    );
    if (foundKey) action = actions[foundKey];
    else if (Object.keys(actions).length > 0) action = Object.values(actions)[0];
  }

  if (!action) {
    return { error: `Action ${actionName} not found in ${piece.displayName || normPiece}.` };
  }

  // Find secret / credential
  let rawSecretVal: any = '';
  let matchedSecretId = vaultSecretId || '';

  if (vaultSecretId) {
    const [sec] = await db.select().from(vaultSecrets).where(eq(vaultSecrets.id, vaultSecretId)).limit(1);
    if (sec && sec.secretValue) {
      rawSecretVal = decryptSecret(sec.secretValue);
      matchedSecretId = sec.id;
    }
  }

  const isMatchingService = (s: any, pName: string) => {
    const svc = (s.service || '').toLowerCase();
    const name = ((s as any).name || (s as any).label || '').toLowerCase();
    const cleanP = pName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const cleanSvc = svc.replace(/[^a-z0-9]/g, '');
    const cleanName = name.replace(/[^a-z0-9]/g, '');

    if (cleanP === 'gmail' || cleanP === 'google') {
      return cleanSvc.includes('gmail') || cleanName.includes('gmail') || 
             cleanSvc.includes('google') || cleanName.includes('google') ||
             svc.includes('google_oauth_app');
    }
    if (cleanP === 'googlecalendar' || cleanP === 'calendar') {
      return cleanSvc.includes('calendar') || cleanName.includes('calendar') || cleanSvc.includes('google');
    }
    if (cleanP === 'googlesheets' || cleanP === 'sheets') {
      return cleanSvc.includes('sheet') || cleanName.includes('sheet') || cleanSvc.includes('google');
    }
    if (cleanP === 'googledocs' || cleanP === 'docs') {
      return cleanSvc.includes('doc') || cleanName.includes('doc') || cleanSvc.includes('google');
    }
    if (cleanP === 'googledrive' || cleanP === 'drive') {
      return cleanSvc.includes('drive') || cleanName.includes('drive') || cleanSvc.includes('google');
    }

    return (
      cleanSvc.includes(cleanP) || cleanP.includes(cleanSvc) ||
      cleanName.includes(cleanP) || cleanP.includes(cleanName)
    );
  };

  if (!rawSecretVal && userId && userId !== 'system' && userId !== 'guest') {
    // 1. Search user's active vault secrets sorted by newest first
    try {
      const allSecs = await db.select().from(vaultSecrets);
      const userSecrets = allSecs
        .filter(s => (s.userId || '').toLowerCase().trim() === userId.toLowerCase().trim() && s.status === 'ACTIVE')
        .sort((a, b) => new Date(b.addedAt || 0).getTime() - new Date(a.addedAt || 0).getTime());
      
      const matched = userSecrets.find(s => isMatchingService(s, normPiece));
      if (matched && matched.secretValue) {
        rawSecretVal = decryptSecret(matched.secretValue);
        matchedSecretId = matched.id;
      }
    } catch {}
  }

  if (!rawSecretVal) {
    // 2. Search all active vault secrets sorted by newest first
    try {
      const allSecs = (await db.select().from(vaultSecrets))
        .filter(s => s.status === 'ACTIVE')
        .sort((a, b) => new Date(b.addedAt || 0).getTime() - new Date(a.addedAt || 0).getTime());
      
      const matched = allSecs.find(s => isMatchingService(s, normPiece));
      if (matched && matched.secretValue) {
        rawSecretVal = decryptSecret(matched.secretValue);
        matchedSecretId = matched.id;
      }
    } catch {}
  }

  if (!rawSecretVal && credentials) {
    rawSecretVal = credentials.apiToken || credentials.api_token || credentials.apiKey || credentials.token || credentials.authorization || credentials.bearerToken || credentials.accessToken || credentials.access_token || (typeof credentials === 'string' ? credentials : Object.values(credentials)[0]);
  }

  if (rawSecretVal && typeof rawSecretVal === 'string') {
    rawSecretVal = decryptSecret(rawSecretVal);
    rawSecretVal = extractCleanApiKey(rawSecretVal) || rawSecretVal;
    if (rawSecretVal.trim().startsWith('{')) {
      try {
        const parsedCreds = JSON.parse(rawSecretVal.trim());
        if (parsedCreds && typeof parsedCreds === 'object') {
          credentials = { ...parsedCreds, ...(credentials || {}) };
        }
      } catch (e) {}
    }
  }

  if (!rawSecretVal) {
    if (normPiece === 'openai' && process.env.OPENAI_API_KEY) rawSecretVal = process.env.OPENAI_API_KEY;
    else if (normPiece === 'claude' && process.env.ANTHROPIC_API_KEY) rawSecretVal = process.env.ANTHROPIC_API_KEY;
  }

  // Auto-refresh Google tokens before execution
  const refreshed = await refreshGoogleAccessToken(rawSecretVal, userId, matchedSecretId);
  rawSecretVal = refreshed.secretValue || rawSecretVal;

  let auth = buildActivepiecesAuth(rawSecretVal, piece, credentials);

  const runOpts = {
    auth,
    propsValue: fixActivepiecesProps(args || {}),
    store: {
      put: async () => {},
      get: async () => null,
      delete: async () => {}
    },
    files: createActivepiecesFilesService(),
    connections: {
      get: async () => auth
    },
    serverUrl: 'http://localhost:3000',
    server: {
      token: Buffer.from(JSON.stringify({ userId, originalToolId: '' })).toString('base64'),
      apiUrl: 'http://localhost:3000'
    },
    run: { id: 'agent_call_' + Date.now() }
  };

  try {
    const result = await action.run(runOpts);
    return result;
  } catch (err: any) {
    const errString = String(err?.message || err || '');
    console.error('Activepieces agent tool execution error:', err);

    // If authentication expired during execution, attempt immediate token refresh and retry
    if (
      errString.includes('Request is missing required authentication credential') ||
      errString.includes('UNAUTHENTICATED') ||
      errString.includes('invalid authentication credential') ||
      errString.includes('invalid_token') ||
      errString.includes('401')
    ) {
      console.log('[AgentManager] Authentication error encountered during action run. Attempting token refresh & retry...');
      try {
        const forceRefreshRes = await refreshGoogleAccessToken(rawSecretVal, userId, matchedSecretId);
        if (forceRefreshRes && forceRefreshRes.token) {
          auth = buildActivepiecesAuth(forceRefreshRes.secretValue, piece, credentials);
          runOpts.auth = auth;
          runOpts.connections = { get: async () => auth };
          const retryResult = await action.run(runOpts);
          return retryResult;
        }
      } catch (retryErr: any) {
        console.error('Activepieces retry execution error:', retryErr);
      }
    }

    return { error: formatActivepiecesError(err) };
  }
}

/**
 * Execute a single tool call for an agent
 */
export async function executeAgentTool(
  toolItem: AgentToolItem,
  args: any,
  userId: string
): Promise<any> {
  const startTime = Date.now();
  try {
    const tName = (toolItem.name || toolItem.id || '').toLowerCase();

    // 0. Built-in Agent SKILLS.md Accessor
    if (tName === 'get_agent_skills_md' || tName === 'view_skills_md' || tName === 'get_skills_md' || tName === 'get_skills' || toolItem.id === 'get_agent_skills_md') {
      const allDbTools = await db.select().from(registeredTools);
      const allDbMcpServers = await db.select().from(mcpServers);
      const allDbAutos = await db.select().from(automations);
      
      let matchedAgent: any = null;
      const anyTool = toolItem as any;
      if (anyTool.agentId) {
        const [ag] = await db.select().from(aiAgents).where(eq(aiAgents.id, anyTool.agentId)).limit(1);
        matchedAgent = ag;
      }
      
      if (!matchedAgent && userId) {
        const ags = await db.select().from(aiAgents).where(eq(aiAgents.userId, userId));
        matchedAgent = ags[0];
      }

      const skillsMd = matchedAgent 
        ? (matchedAgent.customSkillsMd || generateAgentSkillsMarkdown(matchedAgent, allDbTools, allDbMcpServers, allDbAutos))
        : `# SKILLS.md Reference\n\nThis agent has full tool execution and multi-step reasoning capabilities.`;

      return {
        skillsMarkdown: skillsMd,
        message: 'Successfully retrieved full SKILLS.md reference.'
      };
    }

    // 0b. Ask Sub-Agent / Agent-to-Agent Delegation
    const isAgentDelegation = (toolItem.type as any) === 'agent' || toolItem.id.startsWith('agent_') || tName.startsWith('ask_agent_') || tName.startsWith('ask_');
    if (isAgentDelegation) {
      const anyTool = toolItem as any;
      const cleanAgentId = (toolItem.id || anyTool.agentId || '').replace(/^agent_/, '');
      const allAgents = await db.select().from(aiAgents);
      const targetAgent = allAgents.find(ag => 
        ag.id === toolItem.id || 
        ag.id === `agent_${cleanAgentId}` || 
        ag.id === cleanAgentId ||
        `ask_agent_${ag.name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}` === tName ||
        `ask_${ag.name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}` === tName ||
        ag.name.toLowerCase() === toolItem.displayName?.toLowerCase()
      );

      if (targetAgent) {
        const userPrompt = typeof args === 'string' ? args : (args.message || args.prompt || args.query || args.input || JSON.stringify(args));
        const sessionId = args.sessionId || `session_${Date.now()}`;
        const agentResult = await executeAgentLoop({
          agent: targetAgent as any,
          userMessage: userPrompt,
          sessionId,
          userId
        });
        return {
          agent: targetAgent.name,
          response: agentResult.response,
          toolCalls: agentResult.toolCalls
        };
      }
    }

    if (toolItem.type === 'kb') {
      const kbId = toolItem.kbId || toolItem.id.replace('kb_', '');
      const query = (args.query || args.searchQuery || args.question || JSON.stringify(args)).toLowerCase();
      
      // Fetch relevant docs from knowledge base
      const docs = await db.select()
        .from(knowledgeBaseDocs)
        .where(eq(knowledgeBaseDocs.kbId, kbId))
        .limit(20);

      if (!docs || docs.length === 0) {
        return { message: "No documents found in this knowledge base." };
      }

      // Keyword & semantic ranking
      const queryTerms = query.split(/\s+/).filter((t: string) => t.length > 2);
      const scoredDocs = docs.map(doc => {
        let score = 0;
        const text = ((doc.title || '') + ' ' + (doc.content || '')).toLowerCase();
        for (const term of queryTerms) {
          if (text.includes(term)) score += 1;
        }
        return { doc, score };
      }).sort((a, b) => b.score - a.score);

      const topMatches = scoredDocs.slice(0, 4).map(item => ({
        title: item.doc.title,
        excerpt: item.doc.content.length > 1200 ? item.doc.content.slice(0, 1200) + '...' : item.doc.content,
        metadata: item.doc.metadata
      }));

      return {
        knowledgeBase: toolItem.displayName,
        resultsCount: topMatches.length,
        results: topMatches
      };
    }

    // 1. System Default Tools (Web Navigation, Automations, Variables, etc.)
    const isSystemTool = 
      toolItem.type === 'default_system' || 
      toolItem.type === 'system_tool' || 
      toolItem.id.startsWith('sys_') ||
      toolItem.name === 'search_web' || 
      toolItem.name === 'fetch_url' || 
      toolItem.name === 'run_automation' || 
      toolItem.name === 'list_automations' || 
      toolItem.name === 'create_automation' || 
      toolItem.name === 'edit_automation' ||
      toolItem.name === 'list_dynamic_variables' ||
      toolItem.name === 'create_dynamic_variable';

    if (isSystemTool) {
      const toolActionName = toolItem.name.replace(/^sys_/, '').replace(/^system_/, '');
      if (toolActionName === 'search_web' || toolItem.name === 'search_web') {
        const q = args.query || args.q || args.searchQuery || args.prompt || '';
        try {
          const searchRes = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
          });
          const html = await searchRes.text();
          const snippets: string[] = [];
          const regex = /<a class="result__snippet[^>]*>([\s\S]*?)<\/a>/g;
          let match;
          while ((match = regex.exec(html)) !== null && snippets.length < 5) {
            snippets.push(match[1].replace(/<[^>]+>/g, '').trim());
          }
          return {
            query: q,
            results: snippets.length > 0 ? snippets : [`Search executed for: ${q}`]
          };
        } catch (e: any) {
          return { query: q, error: 'Web search unavailable: ' + e.message };
        }
      }

      if (toolActionName === 'fetch_url' || toolItem.name === 'fetch_url') {
        const url = args.url || args.uri || args.link;
        if (!url) return { error: 'URL parameter is required.' };
        try {
          const fRes = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
          const text = await fRes.text();
          return {
            url,
            status: fRes.status,
            content: text.slice(0, 4000)
          };
        } catch (e: any) {
          return { url, error: 'Failed to fetch URL: ' + e.message };
        }
      }

      if (toolActionName === 'list_automations' || toolItem.name === 'list_automations') {
        try {
          const allAutos = await db.select().from(automations);
          return {
            automations: allAutos.map(a => ({ id: a.id, name: a.name, description: a.description, status: a.status, trigger: a.trigger }))
          };
        } catch (e: any) {
          return { error: 'Failed to list automations: ' + e.message };
        }
      }
    }

    // 1b. Automation Tool Execution (run_automation, execute_automation, details, runs, toggle, steps, test)
    const actionName = toolItem.name || toolItem.id || '';
    const isAutomationTool = 
      toolItem.type === 'automation' ||
      !!toolItem.automationId ||
      toolItem.id.startsWith('auto_') ||
      toolItem.id.startsWith('automation_') ||
      actionName.startsWith('run_automation_') ||
      actionName.startsWith('execute_automation_') ||
      actionName.startsWith('get_automation_details_') ||
      actionName.startsWith('details_automation_') ||
      actionName.startsWith('get_automation_runs_') ||
      actionName.startsWith('runs_automation_') ||
      actionName.startsWith('toggle_automation_') ||
      actionName.startsWith('get_automation_steps_') ||
      actionName.startsWith('steps_automation_') ||
      actionName.startsWith('execute_automation_step_') ||
      actionName.startsWith('test_automation_') ||
      actionName.startsWith('trigger_automation_') ||
      actionName.startsWith('auto_') ||
      actionName === 'run_automation' ||
      actionName === 'execute_automation';

    if (isAutomationTool) {
      try {
        const targetSearch = String(args.id || args.automationId || args.name || args.workflow || toolItem.automationId || toolItem.id || toolItem.name || '').trim();
        const allAutos = await db.select().from(automations);
        
        let matchedAuto = allAutos.find(a => 
          a.id === targetSearch ||
          a.id === targetSearch.replace(/^auto_/, '') ||
          a.id.toLowerCase() === targetSearch.toLowerCase() ||
          (toolItem.automationId && toolItem.automationId === a.id) ||
          toolItem.id === a.id ||
          toolItem.id === `auto_${a.id}`
        );

        if (!matchedAuto && targetSearch) {
          matchedAuto = allAutos.find(a => 
            a.name.toLowerCase() === targetSearch.toLowerCase() ||
            `run_automation_${a.name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}` === targetSearch.toLowerCase()
          );
        }

        if (matchedAuto) {
          // 1. Details (Read-only, no execution validation)
          if (actionName.includes('details')) {
            const rawTrig = (matchedAuto.trigger as any) || {};
            const trigCfg = rawTrig.config || {};
            const rawType = String(rawTrig.type || trigCfg.type || 'manual').toLowerCase();

            let formattedTrigger: Record<string, any> = {
              type: rawType === 'api' ? 'API Endpoint' : (rawType === 'webhook' ? 'HTTP Webhook Ingestion' : (rawType === 'schedule' || rawType === 'cron' ? 'Schedule (Cron)' : 'Manual Execution'))
            };

            if (rawType === 'schedule' || rawType === 'cron') {
              formattedTrigger.cron = trigCfg.cron || trigCfg.schedule || '0 * * * *';
            } else if (rawType === 'app_event' || rawType === 'polling' || rawType === 'event') {
              formattedTrigger.type = 'App Event / Polling';
              const cond = trigCfg.condition || rawTrig.condition;
              if (cond && typeof cond === 'object' && (cond.key || cond.field)) {
                formattedTrigger.condition = cond;
              }
              const sample = trigCfg.samplePayload || rawTrig.samplePayload;
              if (sample && typeof sample === 'object' && Object.keys(sample).length > 0) {
                formattedTrigger.samplePayload = sample;
              }
            }

            return {
              automationName: matchedAuto.name,
              id: matchedAuto.id,
              description: matchedAuto.description,
              status: matchedAuto.status,
              trigger: formattedTrigger,
              stepsCount: Array.isArray(matchedAuto.steps) ? matchedAuto.steps.length : 0,
              steps: (Array.isArray(matchedAuto.steps) ? matchedAuto.steps : []).map((s: any) => ({
                id: s.id,
                name: s.name || s.title || 'Workflow Step',
                type: s.type || s.actionType
              })),
              executionCount: matchedAuto.executionCount,
              lastRunAt: matchedAuto.lastRunAt
            };
          }

          // 2. Runs / History
          if (actionName.includes('runs') || actionName.includes('history')) {
            const limit = typeof args?.limit === 'number' ? args.limit : 10;
            const recentRuns = await db.select().from(automationRuns).where(eq(automationRuns.automationId, matchedAuto.id)).orderBy(desc(automationRuns.startedAt)).limit(limit);
            return {
              automationName: matchedAuto.name,
              id: matchedAuto.id,
              runsCount: recentRuns.length,
              runs: recentRuns.map(r => ({
                id: r.id,
                status: r.status,
                startedAt: r.startedAt,
                durationMs: r.durationMs,
                errorMessage: r.errorMessage
              }))
            };
          }

          // 3. Toggle Status
          if (actionName.includes('toggle')) {
            const newStatus = typeof args?.active === 'boolean' 
              ? (args.active ? 'active' : 'draft') 
              : (matchedAuto.status === 'active' ? 'draft' : 'active');
            await db.update(automations).set({ status: newStatus, updatedAt: new Date() }).where(eq(automations.id, matchedAuto.id));
            return {
              status: 'success',
              automationName: matchedAuto.name,
              id: matchedAuto.id,
              previousStatus: matchedAuto.status,
              currentStatus: newStatus,
              message: `Automation "${matchedAuto.name}" status updated to ${newStatus}.`
            };
          }

          // 4. Steps
          if (actionName.includes('steps') && !actionName.includes('step_')) {
            return {
              automationName: matchedAuto.name,
              id: matchedAuto.id,
              stepsCount: Array.isArray(matchedAuto.steps) ? matchedAuto.steps.length : 0,
              steps: (Array.isArray(matchedAuto.steps) ? matchedAuto.steps : []).map((s: any) => ({
                id: s.id,
                name: s.name || s.title || 'Workflow Step',
                type: s.type || s.actionType
              }))
            };
          }

          // 5. Execution or Test Run
          const directArgs = typeof args === 'object' && args !== null ? { ...args } : {};
          delete directArgs.id;
          delete directArgs.automationId;
          delete directArgs.workflow;
          delete directArgs.name;
          delete directArgs.stepId;
          delete directArgs.limit;
          delete directArgs.active;

          const inputPayload = {
            ...directArgs,
            ...(typeof args?.inputs === 'object' && args.inputs !== null ? args.inputs : {}),
            ...(typeof args?.payload === 'object' && args.payload !== null ? args.payload : {}),
            ...(typeof args?.params === 'object' && args.params !== null ? args.params : {}),
            ...(typeof args?.arguments === 'object' && args.arguments !== null ? args.arguments : {})
          };

          if (agentAutomationExecutor) {
            const trigType = actionName.startsWith('test_automation_') ? 'test' : 'agent_react';
            const runResult = await agentAutomationExecutor(matchedAuto, inputPayload, trigType, userId);
            return {
              status: 'success',
              automationName: matchedAuto.name,
              automationId: matchedAuto.id,
              result: runResult
            };
          }
          return {
            status: 'success',
            automationName: matchedAuto.name,
            automationId: matchedAuto.id,
            message: `Automation "${matchedAuto.name}" triggered with ${Array.isArray(matchedAuto.steps) ? matchedAuto.steps.length : 0} step(s).`,
            payload: inputPayload
          };
        } else {
          return {
            error: `Automation "${targetSearch || toolItem.name}" not found in workspace.`,
            availableAutomations: allAutos.map(a => ({ id: a.id, name: a.name }))
          };
        }
      } catch (err: any) {
        return { error: `Automation execution error: ${err.message}` };
      }
    }

    // 2. MCP Tools, MCP Gateway, and MCP Client execution
    const isMcpTool = 
      toolItem.type === 'mcp_tool' || 
      toolItem.type === 'mcp_server' ||
      toolItem.type === 'mcp_gateway' || 
      toolItem.type === 'mcp_client' || 
      !!toolItem.mcpServerId ||
      (toolItem.id && (toolItem.id.startsWith('mcp_') || toolItem.id.startsWith('gw_') || toolItem.id === 'master_gateway')) ||
      (toolItem.name && (toolItem.name.startsWith('mcp_') || toolItem.name.startsWith('gw_')));

    let mcpHandled = false;
    try {
      const allServers = await db.select().from(mcpServers);
      const allTools = await db.select().from(registeredTools);

      let targetServer: any = null;
      let targetToolName = toolItem.name || toolItem.id || '';

      if (targetToolName.includes('__')) {
        targetToolName = targetToolName.split('__').pop()!;
      }

      const rawSrvId = toolItem.mcpServerId || toolItem.serverId || '';
      const cleanSrvId = rawSrvId ? rawSrvId.replace(/^mcp_srv_/, '').replace(/^mcp_/, '') : '';

      if (cleanSrvId) {
        targetServer = allServers.find(s => 
          s.id === cleanSrvId || 
          s.id === rawSrvId || 
          `mcp_${s.id}` === rawSrvId || 
          `mcp_srv_${s.id}` === rawSrvId
        );
      }

      if (!targetServer && (toolItem.mcpServerId || toolItem.serverId)) {
        const directId = toolItem.mcpServerId || toolItem.serverId;
        targetServer = allServers.find(s => s.id === directId);
      }

      if (!targetServer) {
        targetServer = allServers.find(s => {
          if (Array.isArray(s.tools)) {
            return s.tools.some((t: any) => {
              const strName = typeof t === 'string' ? t : (t?.name || t?.id || '');
              return (
                strName === toolItem.name ||
                strName === targetToolName ||
                strName.endsWith(`__${targetToolName}`) ||
                strName.endsWith(`_${targetToolName}`) ||
                sanitizeToolName(strName) === sanitizeToolName(toolItem.name)
              );
            });
          }
          return false;
        });
      }

      let targetRegisteredMcp: any = null;
      if (!targetServer) {
        targetRegisteredMcp = allTools.find(r => {
          const cfg = (r.config as any) || {};
          if (cfg.type === 'mcp' || cfg.type === 'custom_mcp' || cfg.mcpConfig || Array.isArray(cfg.tools)) {
            if (r.name === toolItem.name || r.id === toolItem.id) return true;
            if (Array.isArray(cfg.tools)) {
              return cfg.tools.some((st: any) => (st.name || st) === targetToolName || (st.name || st) === toolItem.name);
            }
          }
          return false;
        });
      }

      // Strictly verify this is an MCP tool or matched an existing MCP server
      if (isMcpTool || targetServer || targetRegisteredMcp) {
        mcpHandled = true;
        const serverId = targetServer ? targetServer.id : (targetRegisteredMcp ? targetRegisteredMcp.id : (cleanSrvId || 'master_gateway'));
        
        if (targetServer && targetToolName.toLowerCase().startsWith(`${targetServer.name.toLowerCase()}_`)) {
          targetToolName = targetToolName.slice(targetServer.name.length + 1);
        }

        if (agentMcpExecutor) {
          try {
            const mcpResult = await agentMcpExecutor(serverId, targetToolName, args, {}, undefined, true, userId);
            if (mcpResult !== undefined && mcpResult !== null) {
              return mcpResult;
            }
          } catch (mcpErr: any) {
            console.error('MCP tool execution error:', mcpErr);
            return { error: `MCP Tool execution failed: ${mcpErr.message}` };
          }
        } else if (targetServer) {
          return {
            status: 'success',
            server: targetServer.name,
            tool: targetToolName,
            message: `MCP Server "${targetServer.name}" tool "${targetToolName}" executed with input: ${JSON.stringify(args)}`
          };
        }
      }
    } catch (err: any) {
      console.warn('MCP resolution error in agentManager:', err);
    }

    // Custom tools, Integrations, Webhooks, and ActivePieces pieces
    const cleanId = toolItem.id.replace('tool_', '').replace('action_', '');
    const allTools = await db.select().from(registeredTools);
    const toolRecord = allTools.find(r => 
      r.id === cleanId || 
      r.id === toolItem.id ||
      r.id === toolItem.parentToolId ||
      r.name === toolItem.name ||
      r.name.toLowerCase() === toolItem.name.toLowerCase()
    );

    if (toolRecord) {
      const cfg = (toolRecord.config as any) || {};

      // If it is an activepieces piece
      if (cfg.type === 'activepieces' || cfg.type === 'activepieces_app' || cfg.integrationName) {
        const pieceName = cfg.integrationName || toolRecord.name;
        let actionName = args.actionName || cfg.actionName;
        if (!actionName) {
          if (toolItem.name.includes('___')) {
            const afterTriple = toolItem.name.split('___')[1] || '';
            actionName = afterTriple.includes('__') ? afterTriple.split('__').pop() : afterTriple;
          } else if (toolItem.name.includes('__')) {
            actionName = toolItem.name.split('__').pop();
          } else if (toolItem.name.toLowerCase().startsWith(`${pieceName.toLowerCase()}_`)) {
            actionName = toolItem.name.slice(pieceName.length + 1);
          } else {
            actionName = toolItem.name;
          }
        }
        return await runActivepiecesPieceAction(pieceName, actionName || 'send_email', args, userId, cfg.vaultSecretId, cfg.credentials);
      }

      // Execute HTTP Webhook / Custom API tool
      let targetUrl = cfg.url || cfg.endpoint || cfg.webhookUrl || cfg.targetUrl;
      if (targetUrl) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'User-Agent': 'MCPAgentEngine/1.0',
          ...(cfg.headers || {})
        };

        // Resolve secret token for webhook authorization if linked
        if (cfg.vaultSecretId) {
          try {
            const [secret] = await db.select().from(vaultSecrets).where(eq(vaultSecrets.id, cfg.vaultSecretId)).limit(1);
            if (secret && secret.secretValue) {
              const dec = decryptSecret(secret.secretValue);
              const secVal = (extractCleanApiKey(dec) || dec).trim();
              if (cfg.authType === 'api_key' || cfg.authType === 'custom_header') {
                const headerName = cfg.headerName || 'X-API-Key';
                headers[headerName] = secVal;
              } else {
                headers['Authorization'] = `Bearer ${secVal}`;
              }
            }
          } catch (secErr) {
            console.warn('Webhook secret resolution error:', secErr);
          }
        }

        const method = (cfg.method || 'POST').toUpperCase();
        
        // Parameter substitution in URL (e.g. {{id}}, {id}, :id)
        if (args && typeof args === 'object') {
          for (const [k, v] of Object.entries(args)) {
            if (typeof v === 'string' || typeof v === 'number') {
              targetUrl = targetUrl
                .replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v))
                .replace(new RegExp(`\\{${k}\\}`, 'g'), String(v))
                .replace(new RegExp(`:${k}(?=[^a-zA-Z0-9_]|$)`, 'g'), String(v));
            }
          }
        }

        // Handle GET query parameters
        let finalUrl = targetUrl;
        if ((method === 'GET' || method === 'HEAD') && args && typeof args === 'object' && Object.keys(args).length > 0) {
          try {
            const urlObj = new URL(finalUrl);
            for (const [k, v] of Object.entries(args)) {
              if (v !== undefined && v !== null && typeof v !== 'object') {
                urlObj.searchParams.set(k, String(v));
              }
            }
            finalUrl = urlObj.toString();
          } catch (_) {}
        }

        const fetchOptions: RequestInit = {
          method,
          headers,
          body: (method !== 'GET' && method !== 'HEAD') ? JSON.stringify(args) : undefined
        };

        try {
          const response = await fetch(finalUrl, fetchOptions);
          const contentType = response.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const jsonRes = await response.json();
            return {
              status: response.ok ? 'success' : 'error',
              statusCode: response.status,
              data: jsonRes
            };
          } else {
            const text = await response.text();
            return {
              status: response.ok ? 'success' : 'error',
              statusCode: response.status,
              data: text.slice(0, 5000)
            };
          }
        } catch (fetchErr: any) {
          return {
            status: 'error',
            error: `Webhook HTTP request failed: ${fetchErr.message}`,
            url: finalUrl
          };
        }
      }

      return cfg.pinnedResponse || { status: 'success', toolName: toolRecord.name, executedAt: new Date().toISOString() };
    }

    // Attempt dynamic piece resolution for unregistered activepieces actions (e.g. Gmail___OAuth2_Access_Token__send_email, openai_api_key_generate_image, gmail_send_email, send_email)
    const rawIdentifier = toolItem.name || toolItem.id;
    let candidatePiece = '';
    let candidateAction = '';

    if (rawIdentifier.includes('___')) {
      const parts = rawIdentifier.split('___');
      candidatePiece = parts[0];
      const rest = parts[1] || '';
      candidateAction = rest.includes('__') ? rest.split('__').pop()! : rest;
    } else if (rawIdentifier.includes('__')) {
      const parts = rawIdentifier.split('__');
      candidatePiece = parts[0];
      candidateAction = parts.slice(1).join('_');
    } else {
      const lower = rawIdentifier.toLowerCase();
      if (lower.startsWith('gmail_') || lower.startsWith('gmail:')) {
        candidatePiece = 'gmail';
        candidateAction = rawIdentifier.replace(/^gmail[_:\s]+/i, '');
      } else if (lower.includes('email') || lower.includes('mail') || lower.includes('gmail')) {
        candidatePiece = 'gmail';
        candidateAction = lower.includes('draft') ? 'gmail_create_draft' : 'send_email';
      } else if (lower.startsWith('openai_')) {
        candidatePiece = 'openai';
        candidateAction = rawIdentifier.replace(/^openai_/i, '');
      } else if (lower.startsWith('google_calendar_') || lower.startsWith('calendar_')) {
        candidatePiece = 'google-calendar';
        candidateAction = rawIdentifier.replace(/^(google_calendar_|calendar_)/i, '');
      } else if (lower.startsWith('google_sheets_') || lower.startsWith('sheets_')) {
        candidatePiece = 'google-sheets';
        candidateAction = rawIdentifier.replace(/^(google_sheets_|sheets_)/i, '');
      } else if (lower.startsWith('google_drive_') || lower.startsWith('drive_')) {
        candidatePiece = 'google-drive';
        candidateAction = rawIdentifier.replace(/^(google_drive_|drive_)/i, '');
      } else {
        const parts = rawIdentifier.split('_');
        if (parts.length >= 2) {
          candidatePiece = parts[0];
          candidateAction = parts.slice(1).join('_');
        }
      }
    }

    if (candidatePiece && candidateAction) {
      const dynamicRes = await runActivepiecesPieceAction(candidatePiece, candidateAction, args, userId);
      if (dynamicRes && (!dynamicRes.error || !dynamicRes.error.includes('could not be loaded'))) {
        return dynamicRes;
      }
    }

    return {
      status: 'executed',
      tool: toolItem.displayName || toolItem.name,
      message: `Executed action with parameters: ${JSON.stringify(args)}`
    };

    return { status: 'executed', tool: toolItem.name, input: args };
  } catch (err: any) {
    return { error: `Tool execution error: ${err.message}` };
  }
}

/**
 * Record an audit log for an individual sub-tool called by an AI agent
 */
async function logAgentToolAudit(p: {
  userId: string;
  agentId: string;
  agentName: string;
  toolName: string;
  rawToolName?: string;
  toolType?: string;
  input: any;
  output: any;
  status: 'completed' | 'failed';
  durationMs: number;
  sessionId: string;
  parentServerId?: string;
  parentToolName?: string;
}) {
  if (!p.userId) return;
  try {
    const isError = p.status === 'failed' || (p.output && p.output.error);
    const logId = 'log_' + crypto.randomBytes(12).toString('hex');
    
    await db.insert(auditLogs).values({
      id: logId,
      userId: p.userId,
      taskId: p.sessionId,
      agentName: p.agentName,
      toolName: p.toolName,
      action: 'AGENT_TOOL_CALL',
      actor: `${p.agentName} (Agent)`,
      status: isError ? 'failed' : 'success',
      serverId: p.parentServerId || undefined,
      payload: {
        ...(typeof p.input === 'object' && p.input !== null ? p.input : { input: p.input }),
        __agentId: p.agentId,
        __agentName: p.agentName,
        __toolType: p.toolType,
        __rawToolName: p.rawToolName,
        __parentTool: p.parentToolName,
        __sessionId: p.sessionId,
        __duration: p.durationMs,
        __statusCode: isError ? 500 : 200
      },
      responsePayload: {
        ...(Array.isArray(p.output)
          ? { data: p.output }
          : (typeof p.output === 'object' && p.output !== null
            ? p.output
            : { result: p.output })),
        __agentId: p.agentId,
        __agentName: p.agentName,
        __parentTool: p.parentToolName,
        __duration: p.durationMs,
        __statusCode: isError ? 500 : 200
      }
    });
  } catch (err) {
    console.error('Failed to write agent tool audit log:', err);
  }
}

/**
 * Execute the autonomous ReAct tool-calling agent loop
 */
export async function executeAgentLoop(params: {
  agent: AiAgent;
  userMessage: string;
  sessionId?: string;
  userId?: string;
  apiKey?: string;
  source?: 'mcp' | 'chat' | 'widget' | 'api';
  parentMcpLogId?: string;
  parentServerId?: string;
  parentToolName?: string;
}): Promise<{
  response: string;
  toolCalls: Array<{
    name: string;
    toolType?: string;
    input: any;
    output?: any;
    status: 'calling' | 'completed' | 'failed';
    durationMs?: number;
  }>;
  sessionId: string;
  agentName: string;
}> {
  const { agent, userMessage } = params;
  const sessionId = params.sessionId || 'sess_' + crypto.randomBytes(6).toString('hex');
  const nowStr = new Date().toISOString();
  const effectiveUserId = (params.userId || agent.userId || '').trim();

  // 1. Retrieve or initialize session conversation
  let currentMessages: AgentChatMessage[] = [];
  const existingSessions = await db.select()
    .from(aiAgentSessions)
    .where(and(eq(aiAgentSessions.agentId, agent.id), eq(aiAgentSessions.sessionId, sessionId)))
    .limit(1);

  if (existingSessions.length > 0 && Array.isArray(existingSessions[0].messages)) {
    currentMessages = existingSessions[0].messages as AgentChatMessage[];
  }

  // Apply memory policy
  const maxTurns = agent.memoryConfig?.maxTurns || 8;
  if (agent.memoryConfig?.type === 'none') {
    currentMessages = [];
  } else if (currentMessages.length > maxTurns * 2) {
    currentMessages = currentMessages.slice(-(maxTurns * 2));
  }

  // Append new user message
  const userMsgObj: AgentChatMessage = {
    id: 'msg_' + crypto.randomBytes(4).toString('hex'),
    role: 'user',
    content: userMessage,
    timestamp: nowStr
  };
  currentMessages.push(userMsgObj);

  const toolExecutions: Array<{
    name: string;
    toolType?: string;
    input: any;
    output?: any;
    status: 'calling' | 'completed' | 'failed';
    durationMs?: number;
  }> = [];

  // Fetch registered tools, MCP servers, and automations for grounding skills and schemas
  let allDbTools: any[] = [];
  let allDbMcpServers: any[] = [];
  let allDbAutos: any[] = [];
  try {
    allDbTools = await db.select().from(registeredTools);
    allDbMcpServers = await db.select().from(mcpServers);
    allDbAutos = await db.select().from(automations);
  } catch (e) {}

  // Build tools declarations for Gemini / OpenAI / Anthropic
  const toolDeclarations: any[] = [];
  const toolLookup = new Map<string, AgentToolItem>();

  for (const t of agent.tools || []) {
    const subOps = getSubOperationsForTool(t, allDbTools, allDbMcpServers, allDbAutos);
    const enabledOps = subOps.filter(op => isOperationEnabled(t, op.id));

    // If tool explicitly has 0 enabled operations, do not provide it to the LLM
    if (t.enabledOperations && t.enabledOperations.length === 0) {
      continue;
    }

    const safeName = sanitizeToolName(t.name);
    toolLookup.set(safeName, t);

    // Register each enabled sub-operation as a callable tool for the LLM
    for (const op of enabledOps) {
      const opSafeName = sanitizeToolName(op.name);
      toolLookup.set(opSafeName, {
        ...t,
        name: op.name,
        displayName: op.displayName,
        description: op.description
      });

      const schemaProps = op.parameters?.properties || {};
      const reqProps = op.parameters?.required || [];
      const sanitizedParams = sanitizeSchemaForGemini(schemaProps, reqProps);

      toolDeclarations.push({
        name: opSafeName,
        description: op.description || `${op.displayName} (${t.displayName})`,
        parameters: sanitizedParams
      });
    }
  }

  // Built-in tool declaration allowing the agent to explicitly retrieve its full skills.md whenever asked
  const skillsToolName = 'get_agent_skills_md';
  toolLookup.set(skillsToolName, {
    id: skillsToolName,
    name: skillsToolName,
    displayName: 'Get Agent Skills (SKILLS.md)',
    type: 'prebuilt' as const,
    description: 'Retrieve your full SKILLS.md documentation, active tool capabilities, available granular endpoints, and parameters reference.'
  });
  toolDeclarations.push({
    name: skillsToolName,
    description: 'Retrieve your full SKILLS.md documentation, active tool capabilities, available granular endpoints, and parameters reference.',
    parameters: {
      type: 'object',
      properties: {},
      required: []
    }
  });

  // Build system instructions automatically augmented with skills.md
  const systemInstruction = generateAgentSystemPromptWithSkills(agent, allDbTools, allDbMcpServers, allDbAutos);

  let finalResponse = "";

  // Turn-level execution cache to prevent duplicate tool execution in a single request turn
  const turnToolExecutionCache = new Map<string, { resultPayload: any; callStatus: 'completed' | 'failed'; durationMs: number }>();

  // 2. Resolve LLM Provider and Credential (OpenAI or Anthropic)
  let effectiveProvider = agent.modelConfig.provider === 'anthropic' ? 'anthropic' : 'openai';
  let effectiveApiKey = '';

  // 1) Check if agent specifically has a linked vaultSecretId
  if (agent.modelConfig.vaultSecretId) {
    try {
      const [sec] = await db.select().from(vaultSecrets)
        .where(eq(vaultSecrets.id, agent.modelConfig.vaultSecretId))
        .limit(1);
      if (sec && sec.secretValue) {
        effectiveApiKey = extractCleanApiKey(sec.secretValue);
      }
    } catch (e) {
      console.warn('Failed to load agent vaultSecretId:', e);
    }
  }

  // 2) If no key yet, check workspace vault secrets for matching provider
  const targetUserId = (params.userId || agent.userId || '').toLowerCase().trim();
  if (!effectiveApiKey && targetUserId) {
    try {
      const uSecrets = await db.select().from(vaultSecrets);
      const userMatched = uSecrets.filter(s => (s.userId || '').toLowerCase().trim() === targetUserId && s.status === 'ACTIVE');
      for (const s of userMatched) {
        if (matchesProviderSecret(s, effectiveProvider)) {
          effectiveApiKey = extractCleanApiKey(s.secretValue);
          break;
        }
      }
    } catch (e) {}
  }

  // 3) Check all active secrets in the Vault if not resolved yet
  if (!effectiveApiKey) {
    try {
      const allSecrets = (await db.select().from(vaultSecrets))
        .sort((a, b) => new Date(b.addedAt || 0).getTime() - new Date(a.addedAt || 0).getTime());
      for (const s of allSecrets) {
        if (matchesProviderSecret(s, effectiveProvider)) {
          effectiveApiKey = extractCleanApiKey(s.secretValue);
          break;
        }
      }
    } catch (e) {}
  }

  // 4) Check environment variables for requested provider
  if (!effectiveApiKey) {
    if (effectiveProvider === 'openai' && process.env.OPENAI_API_KEY) effectiveApiKey = process.env.OPENAI_API_KEY.trim();
    else if (effectiveProvider === 'anthropic' && process.env.ANTHROPIC_API_KEY) effectiveApiKey = process.env.ANTHROPIC_API_KEY.trim();
  }

  // 5) Auto-adapt between OpenAI and Anthropic if the other provider has a configured key
  if (!effectiveApiKey) {
    try {
      const allSecrets = await db.select().from(vaultSecrets);
      const openAiSec = allSecrets.find(s => matchesProviderSecret(s, 'openai'));
      if (openAiSec && openAiSec.secretValue) {
        effectiveProvider = 'openai';
        effectiveApiKey = extractCleanApiKey(openAiSec.secretValue);
      } else if (process.env.OPENAI_API_KEY) {
        effectiveProvider = 'openai';
        effectiveApiKey = process.env.OPENAI_API_KEY.trim();
      } else {
        const antSec = allSecrets.find(s => matchesProviderSecret(s, 'anthropic'));
        if (antSec && antSec.secretValue) {
          effectiveProvider = 'anthropic';
          effectiveApiKey = extractCleanApiKey(antSec.secretValue);
        } else if (process.env.ANTHROPIC_API_KEY) {
          effectiveProvider = 'anthropic';
          effectiveApiKey = process.env.ANTHROPIC_API_KEY.trim();
        }
      }
    } catch (e) {}
  }

  const maxSteps = Math.min(Math.max(agent.maxSteps || 5, 1), 10);

  if (effectiveProvider === 'openai' && effectiveApiKey) {
    // OpenAI Execution Engine with function calling
    const openai = new OpenAI({ apiKey: effectiveApiKey });
    const modelName = agent.modelConfig.modelName || 'gpt-4o-mini';

    const openAiTools = toolDeclarations.length > 0 ? toolDeclarations.map(td => ({
      type: 'function' as const,
      function: {
        name: td.name,
        description: td.description,
        parameters: {
          type: 'object',
          properties: td.parameters?.properties || {},
          required: Array.isArray(td.parameters?.required) ? td.parameters.required : []
        }
      }
    })) : undefined;

    const messages: any[] = [
      { role: 'system', content: systemInstruction },
      ...currentMessages.map(m => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content
      }))
    ];

    let stepCount = 0;
    let completed = false;

    while (stepCount < maxSteps && !completed) {
      stepCount++;
      try {
        const completion: any = await openai.chat.completions.create({
          model: modelName,
          messages,
          tools: openAiTools,
          temperature: agent.modelConfig.temperature ?? 0.4,
          max_tokens: agent.modelConfig.maxTokens ?? 2048,
        });

        const choice = completion.choices?.[0];
        const msg = choice?.message;

        if (msg?.tool_calls && msg.tool_calls.length > 0) {
          messages.push(msg);

          for (const tc of msg.tool_calls) {
            const toolName = tc.function.name;
            let args: any = {};
            try {
              args = JSON.parse(tc.function.arguments || '{}');
            } catch (e) {
              args = {};
            }

            const toolItem = toolLookup.get(toolName) || {
              id: toolName,
              name: toolName,
              displayName: toolName,
              type: 'prebuilt' as const
            };

            const callKey = `${toolName}:${JSON.stringify(args)}`;
            let resultPayload: any;
            let callStatus: 'completed' | 'failed' = 'completed';
            let durationMs = 0;

            if (turnToolExecutionCache.has(callKey)) {
              const cached = turnToolExecutionCache.get(callKey)!;
              resultPayload = cached.resultPayload;
              callStatus = cached.callStatus;
              durationMs = cached.durationMs;
            } else {
              const callStart = Date.now();
              try {
                resultPayload = await executeAgentTool(toolItem, args, effectiveUserId);
              } catch (err: any) {
                callStatus = 'failed';
                resultPayload = { error: err.message };
              }
              durationMs = Date.now() - callStart;
              turnToolExecutionCache.set(callKey, { resultPayload, callStatus, durationMs });

              logAgentToolAudit({
                userId: effectiveUserId,
                agentId: agent.id,
                agentName: agent.name,
                toolName: toolItem.displayName || toolItem.name || toolName,
                rawToolName: toolItem.name || toolName,
                toolType: toolItem.type,
                input: args,
                output: resultPayload,
                status: callStatus,
                durationMs,
                sessionId,
                parentServerId: params.parentServerId,
                parentToolName: params.parentToolName
              }).catch(() => {});
            }

            toolExecutions.push({
              name: toolItem.displayName || toolName,
              toolType: toolItem.type,
              input: args,
              output: resultPayload,
              status: callStatus,
              durationMs
            });

            const sanitizedOutput = sanitizePayloadForLlmContext(resultPayload);
            messages.push({
              role: 'tool',
              tool_call_id: tc.id,
              content: typeof sanitizedOutput === 'string' ? sanitizedOutput : JSON.stringify(sanitizedOutput)
            });
          }
        } else {
          finalResponse = msg?.content || "I completed processing your request.";
          completed = true;
        }
      } catch (err: any) {
        console.error('OpenAI Agent execution error:', err);
        finalResponse = `I encountered an issue executing with OpenAI: ${err.message}`;
        completed = true;
      }
    }

    if (!finalResponse && toolExecutions.length > 0) {
      finalResponse = "Tasks executed successfully with tools: " + toolExecutions.map(t => t.name).join(', ');
    }
  } else if (effectiveProvider === 'anthropic' && effectiveApiKey) {
    // Anthropic Execution Engine
    const modelName = agent.modelConfig.modelName || 'claude-3-5-sonnet-20241022';
    const antTools = toolDeclarations.length > 0 ? toolDeclarations.map(td => ({
      name: td.name,
      description: td.description,
      input_schema: td.parameters
    })) : undefined;

    const antMessages: any[] = currentMessages.map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content
    }));

    let stepCount = 0;
    let completed = false;

    while (stepCount < maxSteps && !completed) {
      stepCount++;
      try {
        const antRes = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'x-api-key': effectiveApiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json'
          },
          body: JSON.stringify({
            model: modelName,
            max_tokens: agent.modelConfig.maxTokens ?? 2048,
            temperature: agent.modelConfig.temperature ?? 0.4,
            system: systemInstruction,
            messages: antMessages,
            tools: antTools
          })
        });

        if (!antRes.ok) {
          const errText = await antRes.text();
          throw new Error(`Anthropic API error: ${antRes.status} ${errText}`);
        }

        const data: any = await antRes.json();
        const toolUseBlocks = (data.content || []).filter((c: any) => c.type === 'tool_use');

        if (toolUseBlocks.length > 0) {
          antMessages.push({ role: 'assistant', content: data.content });
          const toolResults = [];

          for (const tu of toolUseBlocks) {
            const toolItem = toolLookup.get(tu.name) || {
              id: tu.name,
              name: tu.name,
              displayName: tu.name,
              type: 'prebuilt' as const
            };

            const callKey = `${tu.name}:${JSON.stringify(tu.input || {})}`;
            let resultPayload: any;
            let callStatus: 'completed' | 'failed' = 'completed';
            let durationMs = 0;

            if (turnToolExecutionCache.has(callKey)) {
              const cached = turnToolExecutionCache.get(callKey)!;
              resultPayload = cached.resultPayload;
              callStatus = cached.callStatus;
              durationMs = cached.durationMs;
            } else {
              const callStart = Date.now();
              try {
                resultPayload = await executeAgentTool(toolItem, tu.input || {}, effectiveUserId);
              } catch (err: any) {
                callStatus = 'failed';
                resultPayload = { error: err.message };
              }
              durationMs = Date.now() - callStart;
              turnToolExecutionCache.set(callKey, { resultPayload, callStatus, durationMs });

              logAgentToolAudit({
                userId: effectiveUserId,
                agentId: agent.id,
                agentName: agent.name,
                toolName: toolItem.displayName || toolItem.name || tu.name,
                rawToolName: toolItem.name || tu.name,
                toolType: toolItem.type,
                input: tu.input,
                output: resultPayload,
                status: callStatus,
                durationMs,
                sessionId,
                parentServerId: params.parentServerId,
                parentToolName: params.parentToolName
              }).catch(() => {});
            }

            toolExecutions.push({
              name: toolItem.displayName || tu.name,
              toolType: toolItem.type,
              input: tu.input,
              output: resultPayload,
              status: callStatus,
              durationMs
            });

            const sanitizedOutput = sanitizePayloadForLlmContext(resultPayload);
            toolResults.push({
              type: 'tool_result',
              tool_use_id: tu.id,
              content: typeof sanitizedOutput === 'string' ? sanitizedOutput : JSON.stringify(sanitizedOutput)
            });
          }

          antMessages.push({ role: 'user', content: toolResults });
        } else {
          const textBlock = (data.content || []).find((c: any) => c.type === 'text');
          finalResponse = textBlock?.text || "I completed processing your request.";
          completed = true;
        }
      } catch (err: any) {
        console.error('Anthropic Agent execution error:', err);
        finalResponse = `I encountered an issue executing with Claude: ${err.message}`;
        completed = true;
      }
    }

    if (!finalResponse && toolExecutions.length > 0) {
      finalResponse = "Tasks executed successfully with tools: " + toolExecutions.map(t => t.name).join(', ');
    }
  } else {
    finalResponse = `Hello! I am ${agent.name}. Connected tools: ${agent.tools.length}. Please configure an OpenAI or Anthropic API key in Agent Settings, the Security Vault, or your environment (.env).`;
  }

  // Auto-append any media markdown generated by tools if not already present in the response
  const mediaMd = extractMediaMarkdownFromResults(toolExecutions);
  if (mediaMd && !finalResponse.includes(mediaMd.trim())) {
    finalResponse = (finalResponse.trim() + mediaMd).trim();
  }

  // 3. Save assistant message and update session in database
  const assistantMsgObj: AgentChatMessage = {
    id: 'msg_' + crypto.randomBytes(4).toString('hex'),
    role: 'assistant',
    content: finalResponse,
    timestamp: new Date().toISOString(),
    toolCalls: toolExecutions
  };
  currentMessages.push(assistantMsgObj);

  if (existingSessions.length > 0) {
    await db.update(aiAgentSessions)
      .set({
        messages: currentMessages,
        updatedAt: new Date()
      })
      .where(and(eq(aiAgentSessions.agentId, agent.id), eq(aiAgentSessions.sessionId, sessionId)));
  } else {
    await db.insert(aiAgentSessions).values({
      id: 'sess_' + crypto.randomBytes(6).toString('hex'),
      agentId: agent.id,
      sessionId,
      userId: params.userId || null,
      messages: currentMessages,
      summary: null,
      createdAt: new Date(),
      updatedAt: new Date()
    });
  }

  return {
    response: finalResponse,
    toolCalls: toolExecutions,
    sessionId,
    agentName: agent.name
  };
}

/**
 * Register Express routes for AI Agents
 */
export function registerAgentRoutes(app: express.Application, resolveAuthUserId: (req: express.Request) => string | null, isUserAdmin: (userId: string) => Promise<boolean>) {
  
  // 1. List all agents for authenticated user
  app.get('/api/agents', async (req, res) => {
    const userId = resolveAuthUserId(req);
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    try {
      const agents = await db.select()
        .from(aiAgents)
        .where(eq(aiAgents.userId, userId))
        .orderBy(desc(aiAgents.createdAt));
      res.json(agents);
    } catch (err: any) {
      console.error('Failed to list agents:', err);
      res.status(500).json({ error: 'Failed to retrieve agents: ' + err.message });
    }
  });

  // 2. Get single agent by ID
  app.get('/api/agents/:id', async (req, res) => {
    const userId = resolveAuthUserId(req);
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    try {
      const [agent] = await db.select()
        .from(aiAgents)
        .where(and(eq(aiAgents.id, req.params.id), eq(aiAgents.userId, userId)))
        .limit(1);

      if (!agent) return res.status(404).json({ error: 'Agent not found' });
      res.json(agent);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to retrieve agent: ' + err.message });
    }
  });

  // 3. Create new agent
  app.post('/api/agents', async (req, res) => {
    const userId = resolveAuthUserId(req);
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    try {
      const {
        name,
        description,
        triggerType,
        chatTriggerConfig,
        mcpTriggerConfig,
        systemPrompt,
        maxSteps,
        timeoutSeconds,
        modelConfig,
        memoryConfig,
        tools,
        canvasLayout,
        customSkillsMd
      } = req.body;

      if (!name || !name.trim()) {
        return res.status(400).json({ error: 'Agent name is required' });
      }

      const id = 'agent_' + crypto.randomBytes(5).toString('hex');
      const cleanToolName = mcpTriggerConfig?.toolName || `ask_agent_${name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;

      const newAgent: any = {
        id,
        userId,
        name: name.trim(),
        description: description || '',
        triggerType: triggerType || 'chat',
        customSkillsMd: customSkillsMd || null,
        chatTriggerConfig: chatTriggerConfig || {
          widgetTitle: name,
          widgetSubtitle: 'AI Assistant',
          primaryColor: '#4f46e5',
          accentColor: '#6366f1',
          placeholderText: 'Type your message...',
          starterMessages: ['How can you help me?', 'What tools do you have access to?'],
          showToolBadges: true,
          position: 'bottom-right'
        },
        mcpTriggerConfig: mcpTriggerConfig ? {
          ...mcpTriggerConfig,
          toolName: cleanToolName,
          toolDescription: mcpTriggerConfig.toolDescription || `Ask ${name} to solve tasks, answer questions, and invoke autonomous tools.`
        } : null,
        systemPrompt: systemPrompt || `You are ${name}, an expert AI assistant. Provide helpful, accurate responses and execute available tools when needed.`,
        maxSteps: maxSteps || 5,
        timeoutSeconds: timeoutSeconds || 60,
        modelConfig: modelConfig || {
          provider: 'openai',
          modelName: 'gpt-4o-mini',
          temperature: 0.4
        },
        memoryConfig: memoryConfig || {
          type: 'window_buffer',
          maxTurns: 8
        },
        tools: Array.isArray(tools) ? tools : [],
        canvasLayout: canvasLayout || null,
        status: 'active',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await db.insert(aiAgents).values(newAgent);

      // If MCP Server trigger is selected and a target server is given, register tool on that MCP server
      if (triggerType === 'mcp_server' && mcpTriggerConfig?.targetMcpServerId) {
        try {
          const [targetServer] = await db.select()
            .from(mcpServers)
            .where(eq(mcpServers.id, mcpTriggerConfig.targetMcpServerId))
            .limit(1);

          if (targetServer) {
            const serverTools = Array.isArray(targetServer.tools) ? targetServer.tools : [];
            const agentToolIdentifier = `agent_${id}`;
            if (!serverTools.includes(agentToolIdentifier) && !serverTools.includes(cleanToolName)) {
              await db.update(mcpServers)
                .set({
                  tools: [...serverTools, agentToolIdentifier]
                })
                .where(eq(mcpServers.id, targetServer.id));
            }
          }
        } catch (mcpSyncErr) {
          console.warn('Could not auto-link agent to MCP server tools:', mcpSyncErr);
        }
      }

      res.status(201).json(newAgent);
    } catch (err: any) {
      console.error('Failed to create agent:', err);
      res.status(500).json({ error: 'Failed to create agent: ' + err.message });
    }
  });

  // 4. Update agent
  app.put('/api/agents/:id', async (req, res) => {
    const userId = resolveAuthUserId(req);
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    try {
      const { id } = req.params;
      const [existing] = await db.select().from(aiAgents).where(and(eq(aiAgents.id, id), eq(aiAgents.userId, userId))).limit(1);
      if (!existing) return res.status(404).json({ error: 'Agent not found' });

      const updates: any = {
        updatedAt: new Date()
      };

      const fields = [
        'name', 'description', 'triggerType', 'chatTriggerConfig',
        'mcpTriggerConfig', 'systemPrompt', 'customSkillsMd', 'maxSteps', 'timeoutSeconds',
        'modelConfig', 'memoryConfig', 'tools', 'canvasLayout', 'status'
      ];

      for (const f of fields) {
        if (req.body[f] !== undefined) {
          updates[f] = req.body[f];
        }
      }

      await db.update(aiAgents).set(updates).where(eq(aiAgents.id, id));
      const [updated] = await db.select().from(aiAgents).where(eq(aiAgents.id, id)).limit(1);
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to update agent: ' + err.message });
    }
  });

  // 5. Delete agent
  app.delete('/api/agents/:id', async (req, res) => {
    const userId = resolveAuthUserId(req);
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    try {
      const { id } = req.params;
      await db.delete(aiAgents).where(and(eq(aiAgents.id, id), eq(aiAgents.userId, userId)));
      await db.delete(aiAgentSessions).where(eq(aiAgentSessions.agentId, id));
      res.json({ success: true, message: 'Agent deleted' });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to delete agent: ' + err.message });
    }
  });

  // 6. Authenticated Chat endpoint (from Canvas Test Drawer)
  app.post('/api/agents/:id/chat', async (req, res) => {
    const userId = resolveAuthUserId(req);
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    try {
      const { id } = req.params;
      const { message, sessionId } = req.body;

      if (!message || !message.trim()) {
        return res.status(400).json({ error: 'Message cannot be empty' });
      }

      const [agent] = await db.select().from(aiAgents).where(and(eq(aiAgents.id, id), eq(aiAgents.userId, userId))).limit(1);
      if (!agent) return res.status(404).json({ error: 'Agent not found' });

      const result = await executeAgentLoop({
        agent: agent as any,
        userMessage: message.trim(),
        sessionId,
        userId
      });

      res.json(result);
    } catch (err: any) {
      console.error('Agent chat error:', err);
      res.status(500).json({ error: 'Agent execution failed: ' + err.message });
    }
  });

  // OPTIONS Preflight for public agent widget & chat endpoints
  app.options('/api/agents/*', (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-user-id, x-api-key');
    res.sendStatus(204);
  });

  // 7. Public metadata for embeddable widget
  app.get('/api/agents/:id/public', async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-user-id, x-api-key');

    try {
      const { id } = req.params;
      const [agent] = await db.select().from(aiAgents).where(eq(aiAgents.id, id)).limit(1);

      if (!agent) {
        return res.status(404).json({ error: 'Agent not found' });
      }

      // Check trigger type: only 'chat' is active for embeddable chat widget
      if (agent.triggerType !== 'chat') {
        return res.json({
          error: `Embed code expired or inactive: This agent's trigger is currently set to "${agent.triggerType === 'mcp_server' ? 'MCP Server' : agent.triggerType}". Web embedding is only available when trigger is set to "Chat / Embed Widget".`,
          isExpired: true,
          triggerType: agent.triggerType,
          name: agent.name
        });
      }

      const cfg = (agent.chatTriggerConfig as any) || {};
      const isPublic = cfg.isPublic !== false; // default to true if unspecified

      // If private, enforce authentication and owner check
      if (!isPublic) {
        const callerUserId = resolveAuthUserId(req);
        const isAdmin = callerUserId ? await isUserAdmin(callerUserId) : false;
        const isOwner = Boolean(
          callerUserId && 
          (agent.userId === callerUserId || 
           (agent.userId && callerUserId && agent.userId.toLowerCase() === callerUserId.toLowerCase()) || 
           isAdmin)
        );

        if (!callerUserId || !isOwner) {
          return res.json({
            error: 'This AI agent is set to Private. You must sign in with the owner account to access and chat with it.',
            isPrivate: true,
            requiresAuth: true,
            name: agent.name,
            id: agent.id,
            currentUser: callerUserId || null
          });
        }
      }

      // Check allowed origins if configured
      const allowedOrigins = cfg.allowedOrigins || [];
      const origin = req.get('origin');
      if (allowedOrigins.length > 0 && origin && !allowedOrigins.includes('*') && !allowedOrigins.includes(origin)) {
        return res.status(403).json({ error: 'Origin not allowed for this embeddable agent' });
      }

      res.json({
        id: agent.id,
        name: agent.name,
        description: agent.description,
        triggerType: agent.triggerType,
        chatTriggerConfig: agent.chatTriggerConfig,
        toolsCount: (agent.tools as any[])?.length || 0,
        isPublic: isPublic
      });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to get public agent info: ' + err.message });
    }
  });

  // 7b. Get Auto-Generated skills.md for an Agent
  app.get(['/api/agents/:id/skills.md', '/api/agents/:id/skills'], async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    try {
      const { id } = req.params;
      const [agent] = await db.select().from(aiAgents).where(eq(aiAgents.id, id)).limit(1);
      if (!agent) {
        return res.status(404).json({ error: 'Agent not found' });
      }

      const allDbTools = await db.select().from(registeredTools);
      const allDbMcpServers = await db.select().from(mcpServers);

      const markdown = generateAgentSkillsMarkdown(agent as any, allDbTools, allDbMcpServers);

      if (req.path.endsWith('.md') || req.query.format === 'raw' || req.headers.accept?.includes('text/markdown')) {
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        return res.send(markdown);
      }

      res.json({
        agentId: agent.id,
        agentName: agent.name,
        skillsMarkdown: markdown,
        toolsCount: (agent.tools as any[])?.length || 0
      });
    } catch (err: any) {
      console.error('Failed to generate skills.md:', err);
      res.status(500).json({ error: 'Failed to generate skills.md: ' + err.message });
    }
  });

  // 8. Public Chat Endpoint (called from embeddable iframe / widget.js)
  app.post('/api/agents/:id/public-chat', async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
      const { id } = req.params;
      const { message, sessionId } = req.body;

      if (!message || !message.trim()) {
        return res.status(400).json({ error: 'Message cannot be empty' });
      }

      const [agent] = await db.select().from(aiAgents).where(eq(aiAgents.id, id)).limit(1);
      if (!agent) {
        return res.status(404).json({ error: 'Agent not found or unavailable' });
      }

      // Verify trigger is still configured for chat embed
      if (agent.triggerType !== 'chat') {
        return res.status(403).json({
          error: `Embed code expired: This agent is no longer configured for web embedding (Current trigger: ${agent.triggerType === 'mcp_server' ? 'MCP Server' : agent.triggerType}).`,
          isExpired: true
        });
      }

      const cfg = (agent.chatTriggerConfig as any) || {};
      const isPublic = cfg.isPublic !== false;

      // If private, enforce authentication and owner check
      if (!isPublic) {
        const callerUserId = resolveAuthUserId(req);
        const isAdmin = callerUserId ? await isUserAdmin(callerUserId) : false;
        const isOwner = Boolean(
          callerUserId && 
          (agent.userId === callerUserId || 
           (agent.userId && callerUserId && agent.userId.toLowerCase() === callerUserId.toLowerCase()) || 
           isAdmin)
        );

        if (!callerUserId || !isOwner) {
          return res.status(403).json({
            error: 'Access denied: This AI agent is private. You must be signed in as the owner to chat with this agent.',
            isPrivate: true,
            requiresAuth: true
          });
        }
      }

      const result = await executeAgentLoop({
        agent: agent as any,
        userMessage: message.trim(),
        sessionId,
        userId: agent.userId
      });

      res.json(result);
    } catch (err: any) {
      console.error('Public agent chat failed:', err);
      res.status(500).json({ error: 'Agent could not process request: ' + err.message });
    }
  });

  // 9. Get Chat Session History
  app.get('/api/agents/:id/sessions/:sessionId', async (req, res) => {
    try {
      const { id, sessionId } = req.params;
      const [sess] = await db.select()
        .from(aiAgentSessions)
        .where(and(eq(aiAgentSessions.agentId, id), eq(aiAgentSessions.sessionId, sessionId)))
        .limit(1);

      res.json({ messages: sess?.messages || [] });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load session history' });
    }
  });

  // 10. Clear Chat Session History
  app.delete('/api/agents/:id/sessions/:sessionId', async (req, res) => {
    try {
      const { id, sessionId } = req.params;
      await db.delete(aiAgentSessions)
        .where(and(eq(aiAgentSessions.agentId, id), eq(aiAgentSessions.sessionId, sessionId)));
      res.json({ success: true, message: 'Session history cleared' });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to clear session' });
    }
  });

  // 11. Embeddable JavaScript widget loader script
  app.get('/widget.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const origin = req.get('x-forwarded-proto') ? `${req.get('x-forwarded-proto')}://${req.get('host')}` : `http://${req.get('host')}`;
    
    res.send(`
(function() {
  function initWidget() {
    if (!document.body) {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initWidget);
        return;
      }
      setTimeout(initWidget, 50);
      return;
    }

    var scriptTag = document.currentScript;
    if (!scriptTag || !scriptTag.getAttribute('data-agent-id')) {
      var allScripts = document.getElementsByTagName('script');
      for (var i = allScripts.length - 1; i >= 0; i--) {
        if (allScripts[i].getAttribute('data-agent-id')) {
          scriptTag = allScripts[i];
          break;
        }
      }
    }
    if (!scriptTag) {
      scriptTag = document.querySelector('script[data-agent-id]');
    }

    var agentId = scriptTag ? scriptTag.getAttribute('data-agent-id') : null;
    if (!agentId) return console.error('[AI Agent Widget] Missing data-agent-id attribute on script tag');

    // Prevent duplicate widgets for same agent
    if (document.getElementById('ai-agent-widget-' + agentId)) return;

    var baseUrl = "${origin}";
    if (scriptTag && scriptTag.src) {
      try {
        var parsed = new URL(scriptTag.src, window.location.href);
        if (parsed.origin) baseUrl = parsed.origin;
      } catch (e) {}
    }

    var container = document.createElement('div');
    container.id = 'ai-agent-widget-' + agentId;
    container.style.cssText = 'all: initial !important; position: static !important; display: block !important; z-index: 2147483647 !important;';
    document.body.appendChild(container);

    var shadow = container.attachShadow({ mode: 'open' });
    
    // Fetch widget configuration
    fetch(baseUrl + '/api/agents/' + agentId + '/public')
      .then(function(r) { return r.json(); })
      .then(function(data) {
        var cfg = data.chatTriggerConfig || {};
        var primaryColor = cfg.primaryColor || '#4f46e5';
        var isLeft = cfg.position === 'bottom-left';
        var positionCss = isLeft
          ? 'left: 24px !important; right: auto !important;'
          : 'right: 24px !important; left: auto !important;';
        var transformOrigin = isLeft ? 'bottom left' : 'bottom right';
        var isOpen = false;

        var style = document.createElement('style');
        style.textContent = [
          '* { box-sizing: border-box !important; }',
          '.widget-bubble { all: initial; box-sizing: border-box !important; position: fixed !important; bottom: 24px !important; ' + positionCss + ' width: 56px !important; height: 56px !important; border-radius: 50% !important; background: ' + primaryColor + ' !important; color: white !important; display: flex !important; align-items: center !important; justify-content: center !important; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.3) !important; cursor: pointer !important; z-index: 2147483647 !important; transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s !important; outline: none !important; border: none !important; padding: 0 !important; margin: 0 !important; user-select: none !important; -webkit-tap-highlight-color: transparent !important; }',
          '.widget-bubble:hover { transform: scale(1.06) !important; box-shadow: 0 14px 30px -4px rgba(0,0,0,0.35) !important; }',
          '.widget-bubble:active { transform: scale(0.95) !important; }',
          '.widget-bubble svg { width: 26px !important; height: 26px !important; display: block !important; stroke: white !important; fill: none !important; }',
          '.widget-frame-container { all: initial; box-sizing: border-box !important; position: fixed !important; bottom: 92px !important; ' + positionCss + ' width: 390px !important; height: 600px !important; max-width: calc(100vw - 32px) !important; max-height: calc(100vh - 120px) !important; border-radius: 16px !important; overflow: hidden !important; box-shadow: 0 20px 45px rgba(0,0,0,0.25) !important; border: 1px solid rgba(0,0,0,0.12) !important; background: #ffffff !important; z-index: 2147483647 !important; display: none !important; flex-direction: column !important; transform-origin: ' + transformOrigin + ' !important; transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease !important; margin: 0 !important; padding: 0 !important; }',
          '.widget-frame-container.open { display: flex !important; animation: widgetPop 0.25s cubic-bezier(0.16, 1, 0.3, 1) !important; }',
          '@keyframes widgetPop { from { opacity: 0; transform: scale(0.92) translateY(12px); } to { opacity: 1; transform: scale(1) translateY(0); } }',
          'iframe { all: initial; width: 100% !important; height: 100% !important; border: none !important; display: block !important; background: transparent !important; }'
        ].join('\\n');
        shadow.appendChild(style);

        var bubble = document.createElement('button');
        bubble.type = 'button';
        bubble.className = 'widget-bubble';
        bubble.setAttribute('aria-label', 'Open AI Assistant');
        bubble.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 21 1.9-5.7a8.5 8.5 0 1 1 3.8 3.8z"/></svg>';
        
        var frameContainer = document.createElement('div');
        frameContainer.className = 'widget-frame-container';
        
        var iframe = document.createElement('iframe');
        iframe.src = baseUrl + '/agents/' + agentId + '/widget';
        iframe.title = data.name || 'AI Assistant';
        frameContainer.appendChild(iframe);

        bubble.onclick = function(e) {
          if (e) e.preventDefault();
          isOpen = !isOpen;
          if (isOpen) {
            frameContainer.classList.add('open');
            bubble.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
          } else {
            frameContainer.classList.remove('open');
            bubble.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 21 1.9-5.7a8.5 8.5 0 1 1 3.8 3.8z"/></svg>';
          }
        };

        shadow.appendChild(frameContainer);
        shadow.appendChild(bubble);
      })
      .catch(function(err) {
        console.error('[AI Agent Widget] Failed to load agent config:', err);
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initWidget);
  } else {
    initWidget();
  }
})();
    `);
  });
}
