/**
 * Helper utilities for Model Context Protocol (MCP) tool normalization,
 * server.json parsing, transport detection, and form field mapping.
 */

export interface NormalizedMcpConfig {
  transportType: 'sse' | 'http' | 'stdio';
  url?: string;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  headers?: Record<string, string>;
}

export interface McpServerEntry {
  key: string;
  name: string;
  transportType: 'sse' | 'http' | 'stdio';
  command?: string;
  args?: string[];
  url?: string;
  env: Record<string, string>;
  headers: Record<string, string>;
  config: NormalizedMcpConfig;
  rawConfig: any;
  isDisallowed?: boolean;
  disallowedReason?: string;
}

export interface McpFormFields {
  title: string;
  transportType: 'sse' | 'http' | 'stdio';
  url: string;
  identifier: string;
  envVars: { name: string; value: string; description?: string }[];
}

/**
 * Checks whether an MCP server configuration attempts to use local command execution
 * (e.g. npx, npm, git, uvx, python, docker) or local stdio, which are disabled for security.
 */
export function checkDisallowedMcpServer(srv: { command?: string; transportType?: string; url?: string; rawConfig?: any }): { disallowed: boolean; reason?: string } {
  const cmd = (srv.command || srv.rawConfig?.command || '').toLowerCase().trim();
  const transport = (srv.transportType || srv.rawConfig?.transportType || srv.rawConfig?.type || '').toLowerCase().trim();
  const url = (srv.url || srv.rawConfig?.url || '').trim();

  if (cmd) {
    if (cmd.includes('npx') || cmd === 'npx') {
      return { disallowed: true, reason: 'Command "npx" is disabled. Local command/package execution is disabled for security. Only remote servers (HTTP/SSE) are allowed.' };
    }
    if (cmd.includes('npm') || cmd === 'npm') {
      return { disallowed: true, reason: 'Command "npm" is disabled. Local package execution is disabled for security. Only remote servers (HTTP/SSE) are allowed.' };
    }
    if (cmd.includes('git') || cmd === 'git') {
      return { disallowed: true, reason: 'Command "git" is disabled. Local repository execution is disabled for security. Only remote servers (HTTP/SSE) are allowed.' };
    }
    if (cmd.includes('uvx') || cmd === 'uvx' || cmd.includes('uv') || cmd.includes('pip') || cmd.includes('python')) {
      return { disallowed: true, reason: 'Command "uvx / python" is disabled. Local command execution is disabled for security. Only remote servers (HTTP/SSE) are allowed.' };
    }
    return { disallowed: true, reason: `Command execution ("${cmd}") is disabled for security. Only remote servers (HTTP/SSE) with an endpoint URL are allowed.` };
  }

  if (transport === 'stdio') {
    return { disallowed: true, reason: 'Local stdio transport is disabled for security. Only remote servers (HTTP/SSE) with an endpoint URL are allowed.' };
  }

  if (!url) {
    return { disallowed: true, reason: 'Missing remote server URL. Only remote servers (HTTP/SSE) with an endpoint URL are allowed.' };
  }

  return { disallowed: false };
}

export const MCP_PRESETS = [
  {
    name: 'Remote MCP Server',
    description: 'Remote HTTP/SSE endpoint with headers authorization',
    json: JSON.stringify({
      "mcpServers": {
        "remote-server": {
          "type": "<http/sse>",
          "url": "<URL>",
          "headers": {
            "Authorization": "Basic <YOUR_AUTH_CREDENTIAL>"
          }
        }
      }
    }, null, 2)
  }
];

/**
 * Normalizes any MCP input (credentials, server.json string/object, config)
 * into a standard NormalizedMcpConfig.
 */
export function normalizeMcpConfig(input: any, serverKey?: string): NormalizedMcpConfig {
  if (!input) {
    return { transportType: 'sse', url: '', headers: {} };
  }

  // If already parsed or object
  let data = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      // If it's a URL string
      if (input.startsWith('http://') || input.startsWith('https://') || input.includes('localhost') || input.includes('.run.app')) {
        return {
          transportType: 'sse',
          url: cleanUrl(input),
          headers: {}
        };
      }
      return { transportType: 'sse', url: '', headers: {} };
    }
  }

  // Check if mcpConfig is nested inside config
  if (data.mcpConfig) {
    return normalizeMcpConfig(data.mcpConfig, serverKey);
  }

  // Case 1: Standard Claude / Cursor format { "mcpServers": { "name": { ... } } }
  if (data.mcpServers && typeof data.mcpServers === 'object') {
    const serverKeys = Object.keys(data.mcpServers);
    if (serverKeys.length > 0) {
      const chosenKey = (serverKey && data.mcpServers[serverKey]) ? serverKey : serverKeys[0];
      const chosenServer = data.mcpServers[chosenKey];
      return normalizeMcpConfig(chosenServer);
    }
  }

  // Case 2: MCP Spec packages format { "packages": [ { ... } ] }
  if (Array.isArray(data.packages) && data.packages.length > 0) {
    let pkg = data.packages[0] || {};
    if (serverKey) {
      const match = data.packages.find((p: any) => p.identifier === serverKey || p.name === serverKey);
      if (match) pkg = match;
    }
    const transportType = pkg.transport?.type || (pkg.transport?.url ? 'sse' : 'stdio');
    
    if (transportType === 'sse' || transportType === 'http' || pkg.transport?.url) {
      return {
        transportType: (transportType === 'http' ? 'http' : 'sse'),
        url: cleanUrl(pkg.transport?.url || ''),
        headers: pkg.transport?.headers || {}
      };
    }

    // Stdio package
    const env: Record<string, string> = {};
    if (Array.isArray(pkg.environmentVariables)) {
      for (const ev of pkg.environmentVariables) {
        const name = typeof ev === 'string' ? ev : ev?.name;
        const val = typeof ev === 'string' ? '' : (ev?.value || '');
        if (name) env[name] = val;
      }
    }
    return {
      transportType: 'stdio',
      command: 'npx',
      args: ['-y', pkg.identifier || ''],
      env
    };
  }

  // Case 3: URL provided directly (e.g. from Custom MCP Client tool)
  if (data.url) {
    const rawType = (
      data.transportType ||
      data.transport?.type ||
      data.transport ||
      (data.type !== 'mcp' && data.type !== 'custom_mcp' ? data.type : undefined)
    );
    let transportType: 'sse' | 'http' = 'sse';
    if (rawType === 'http' || rawType === 'streamable_http' || rawType === 'streamableHttp') {
      transportType = 'http';
    } else if (rawType === 'sse') {
      transportType = 'sse';
    } else if (cleanUrl(data.url).includes('/mcp') && !cleanUrl(data.url).includes('/sse')) {
      transportType = 'http';
    }

    const headers: Record<string, string> = { ...(data.headers || {}) };
    const token = data.bearerToken || data.token || data.apiKey;
    if (token && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${token.trim()}`;
    }
    return {
      transportType,
      url: cleanUrl(data.url),
      headers
    };
  }

  // Case 4: Stdio command
  if (data.command) {
    return {
      transportType: 'stdio',
      command: data.command,
      args: Array.isArray(data.args) ? data.args : [],
      env: data.env || {}
    };
  }

  // Fallback default
  return {
    transportType: data.transportType || 'sse',
    url: cleanUrl(data.url || ''),
    headers: data.headers || {}
  };
}

/**
 * Extracts all server definitions from any server.json input (supports multi-server mcpServers block).
 */
export function parseAllMcpServers(input: any): McpServerEntry[] {
  if (!input) return [];
  let data = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      return [];
    }
  }

  const entries: McpServerEntry[] = [];

  // Format A: { "mcpServers": { "srv1": {...}, "srv2": {...} } }
  if (data.mcpServers && typeof data.mcpServers === 'object') {
    for (const [key, srvRaw] of Object.entries(data.mcpServers)) {
      if (!srvRaw || typeof srvRaw !== 'object') continue;
      const srv = srvRaw as any;
      const norm = normalizeMcpConfig(srv);
      const disCheck = checkDisallowedMcpServer(srv);
      entries.push({
        key,
        name: srv.name || srv.title || key,
        transportType: norm.transportType,
        command: norm.command,
        args: norm.args,
        url: norm.url,
        env: norm.env || {},
        headers: norm.headers || {},
        config: norm,
        rawConfig: srv,
        isDisallowed: disCheck.disallowed,
        disallowedReason: disCheck.reason
      });
    }
    return entries;
  }

  // Format B: { "packages": [ {...}, {...} ] }
  if (Array.isArray(data.packages) && data.packages.length > 0) {
    data.packages.forEach((pkg: any, idx: number) => {
      const norm = normalizeMcpConfig({ packages: [pkg] });
      const disCheck = checkDisallowedMcpServer(pkg);
      const key = pkg.identifier || pkg.name || `package_${idx + 1}`;
      entries.push({
        key,
        name: pkg.name || pkg.title || key,
        transportType: norm.transportType,
        command: norm.command,
        args: norm.args,
        url: norm.url,
        env: norm.env || {},
        headers: norm.headers || {},
        config: norm,
        rawConfig: pkg,
        isDisallowed: disCheck.disallowed,
        disallowedReason: disCheck.reason
      });
    });
    return entries;
  }

  // Format C: Single server (e.g. command or url directly)
  if (data.command || data.url || data.transportType || data.type === 'mcp') {
    const norm = normalizeMcpConfig(data);
    const disCheck = checkDisallowedMcpServer(data);
    const key = data.name || data.title || (data.command ? data.command : 'mcp-server');
    entries.push({
      key,
      name: data.name || data.title || key,
      transportType: norm.transportType,
      command: norm.command,
      args: norm.args,
      url: norm.url,
      env: norm.env || {},
      headers: norm.headers || {},
      config: norm,
      rawConfig: data,
      isDisallowed: disCheck.disallowed,
      disallowedReason: disCheck.reason
    });
  }

  return entries;
}

/**
 * Extracts human-friendly form fields from any server.json string or object.
 */
export function extractMcpFormFields(serverJsonInput: string | any, fallbackName = 'MCP Client Tool'): McpFormFields {
  try {
    const data = typeof serverJsonInput === 'string' ? JSON.parse(serverJsonInput) : serverJsonInput;
    if (!data || typeof data !== 'object') {
      return defaultFormFields(fallbackName);
    }

    let title = data.title || data.name || '';
    let transportType: 'sse' | 'http' | 'stdio' = 'sse';
    let url = '';
    let identifier = '';
    const envVars: { name: string; value: string; description?: string }[] = [];

    // Format A: mcpServers
    if (data.mcpServers && typeof data.mcpServers === 'object') {
      const serverKeys = Object.keys(data.mcpServers);
      if (serverKeys.length > 0) {
        const key = serverKeys[0];
        const srv = data.mcpServers[key];
        if (!title) title = key;

        if (srv.url) {
          const srvRawType = srv.transportType || srv.transport?.type || srv.transport || (srv.type !== 'mcp' && srv.type !== 'custom_mcp' ? srv.type : undefined);
          transportType = (srvRawType === 'http' || srvRawType === 'streamable_http' || (srv.url.includes('/mcp') && !srv.url.includes('/sse'))) ? 'http' : 'sse';
          url = srv.url;
        } else if (srv.command) {
          transportType = 'stdio';
          identifier = (srv.args && srv.args.length > 0) ? srv.args[srv.args.length - 1] : srv.command;
        }

        if (srv.env && typeof srv.env === 'object') {
          for (const [k, v] of Object.entries(srv.env)) {
            envVars.push({ name: k, value: String(v || '') });
          }
        }
      }
    }

    // Format B: packages
    if (Array.isArray(data.packages) && data.packages.length > 0) {
      const pkg = data.packages[0];
      if (pkg.transport?.url) {
        url = pkg.transport.url;
        transportType = pkg.transport.type === 'http' ? 'http' : 'sse';
      } else if (pkg.transport?.type) {
        transportType = pkg.transport.type;
      }

      if (pkg.identifier) {
        identifier = pkg.identifier;
      }

      if (Array.isArray(pkg.environmentVariables)) {
        for (const ev of pkg.environmentVariables) {
          if (typeof ev === 'string') {
            envVars.push({ name: ev, value: '' });
          } else if (ev && typeof ev === 'object') {
            envVars.push({
              name: ev.name || '',
              value: ev.value || '',
              description: ev.description || ''
            });
          }
        }
      }
    }

    // Format C: Direct root keys
    if (data.url) {
      url = data.url;
      const rawType = data.transportType || data.transport?.type || data.transport || (data.type !== 'mcp' && data.type !== 'custom_mcp' ? data.type : undefined);
      transportType = (rawType === 'http' || rawType === 'streamable_http' || (data.url.includes('/mcp') && !data.url.includes('/sse'))) ? 'http' : 'sse';
    }
    if (data.command && !identifier) {
      identifier = (data.args && data.args.length > 0) ? data.args[data.args.length - 1] : data.command;
      transportType = 'stdio';
    }

    return {
      title: title || fallbackName,
      transportType,
      url,
      identifier,
      envVars
    };
  } catch {
    return defaultFormFields(fallbackName);
  }
}

/**
 * Builds a comprehensive server.json representation that is compatible with:
 * 1. Model Context Protocol specification ($schema, packages)
 * 2. Claude Desktop / Cursor / Windsurf (mcpServers block)
 */
export function buildMcpServerJson(title: string, config: NormalizedMcpConfig): Record<string, any> {
  const safeName = (title || 'mcp-server').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  const serverTitle = title || 'MCP Server';
  const transportType = config.transportType || (config.url ? 'sse' : 'stdio');

  if (transportType === 'sse' || transportType === 'http') {
    const url = cleanUrl(config.url || '');
    return {
      "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
      "name": safeName,
      "title": serverTitle,
      "description": `${serverTitle} remote MCP integration`,
      "version": "1.0.0",
      "packages": [
        {
          "identifier": safeName,
          "registryType": "custom",
          "transport": {
            "type": transportType,
            "url": url,
            ...(config.headers && Object.keys(config.headers).length > 0 ? { headers: config.headers } : {})
          },
          "environmentVariables": [],
          "version": "1.0.0"
        }
      ],
      "mcpServers": {
        [safeName]: {
          "type": transportType,
          "url": url,
          "transport": transportType,
          ...(config.headers && Object.keys(config.headers).length > 0 ? { headers: config.headers } : {})
        }
      }
    };
  }

  // Stdio transport
  const envObj = config.env || {};
  const envVars = Object.entries(envObj).map(([k, v]) => ({
    name: k,
    value: String(v || ''),
    description: `Environment variable for ${k}`
  }));

  const args = config.args || (config.command ? [] : ['-y', safeName]);
  const identifier = args.length > 0 ? args[args.length - 1] : safeName;

  return {
    "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
    "name": safeName,
    "title": serverTitle,
    "description": `${serverTitle} stdio MCP integration`,
    "version": "1.0.0",
    "packages": [
      {
        "identifier": identifier,
        "registryType": "npm",
        "transport": {
          "type": "stdio"
        },
        "environmentVariables": envVars,
        "version": "1.0.0"
      }
    ],
    "mcpServers": {
      [safeName]: {
        "command": config.command || 'npx',
        "args": args,
        "env": envObj
      }
    }
  };
}

/**
 * Ensures a URL starts with http:// or https://
 */
export function cleanUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  // Localhost defaults to http, external to https
  if (trimmed.startsWith('localhost') || trimmed.startsWith('127.0.0.1')) {
    return `http://${trimmed}`;
  }
  return `https://${trimmed}`;
}

export interface DetectedMcpAuth {
  authType: 'api_key' | 'bearer' | 'basic' | 'custom_header' | 'oauth2' | 'none';
  endpointUrl: string;
  credentialName: string;
  values: {
    apiKeyName?: string;
    apiKeyValue?: string;
    bearerToken?: string;
    basicUsername?: string;
    basicPassword?: string;
    customHeaderName?: string;
    customHeaderValue?: string;
    oauth2Endpoint?: string;
    oauth2ClientId?: string;
    oauth2Scopes?: string;
    oauth2AuthServer?: string;
    oauth2Token?: string;
  };
  detectedReason?: string;
}

/**
 * Inspects any MCP server definition or server.json content to auto-detect
 * what authentication type, headers/keys, and values are configured.
 */
export function autoDetectMcpCredentials(serverEntry: McpServerEntry | any, rawJsonInput?: any): DetectedMcpAuth {
  let endpointUrl = '';
  let serverName = '';

  if (serverEntry) {
    endpointUrl = serverEntry.url || 
      serverEntry.config?.url || 
      serverEntry.rawConfig?.url || 
      serverEntry.rawConfig?.transport?.url || 
      '';
    serverName = serverEntry.name || serverEntry.title || serverEntry.key || '';
  }

  // Fallback extraction from rawJsonInput if endpointUrl is still empty
  if (!endpointUrl && rawJsonInput) {
    try {
      const data = typeof rawJsonInput === 'string' ? JSON.parse(rawJsonInput) : rawJsonInput;
      if (data && typeof data === 'object') {
        if (data.url) {
          endpointUrl = data.url;
        } else if (data.mcpServers && typeof data.mcpServers === 'object') {
          const firstKey = Object.keys(data.mcpServers)[0];
          const srv = data.mcpServers[firstKey];
          if (srv?.url) endpointUrl = srv.url;
          if (!serverName && firstKey) serverName = firstKey;
        } else if (Array.isArray(data.packages) && data.packages[0]?.transport?.url) {
          endpointUrl = data.packages[0].transport.url;
          if (!serverName) serverName = data.packages[0].identifier || data.packages[0].name || '';
        }
      }
    } catch {}
  }

  endpointUrl = cleanUrl(endpointUrl);
  if (!serverName) serverName = 'MCP Server';
  const credentialName = `${serverName} account`;

  // Collect all headers
  const rawHeaders: Record<string, string> = {
    ...(serverEntry?.headers || {}),
    ...(serverEntry?.rawConfig?.headers || {}),
    ...(serverEntry?.rawConfig?.transport?.headers || {}),
    ...(serverEntry?.config?.headers || {})
  };

  // Collect all env vars
  const rawEnv: Record<string, string> = {
    ...(serverEntry?.env || {}),
    ...(serverEntry?.rawConfig?.env || {}),
    ...(serverEntry?.config?.env || {})
  };

  if (Array.isArray(serverEntry?.rawConfig?.environmentVariables)) {
    for (const ev of serverEntry.rawConfig.environmentVariables) {
      if (ev && typeof ev === 'object' && ev.name) {
        rawEnv[ev.name] = String(ev.value || '');
      }
    }
  }

  const rawConfig = serverEntry?.rawConfig || {};
  const oauthBlock = rawConfig.oauth || rawConfig.oauth2 || rawConfig.auth || rawConfig.transport?.oauth;

  // 1. Explicit OAuth detection
  if (oauthBlock || rawConfig.authType === 'oauth2' || rawConfig.auth?.type === 'oauth2' || rawConfig.auth?.type === 'oauth') {
    const ob = typeof oauthBlock === 'object' ? oauthBlock : {};
    return {
      authType: 'oauth2',
      endpointUrl,
      credentialName,
      values: {
        oauth2Endpoint: cleanUrl(ob.endpoint || ob.url || endpointUrl),
        oauth2ClientId: ob.clientId || ob.client_id || '',
        oauth2Scopes: ob.scopes || ob.scope || '',
        oauth2AuthServer: ob.authServer || ob.authorization_server || '',
        oauth2Token: ob.token || ob.access_token || '',
        bearerToken: ob.token || ob.access_token || ''
      },
      detectedReason: 'OAuth 2.1 configuration detected in server configuration'
    };
  }

  // 2. Check Headers
  const headerKeys = Object.keys(rawHeaders);
  
  // Authorization header check
  const authHeaderKey = headerKeys.find(k => k.toLowerCase() === 'authorization' || k.toLowerCase() === 'auth');
  if (authHeaderKey && rawHeaders[authHeaderKey]) {
    const authVal = String(rawHeaders[authHeaderKey]).trim();
    if (authVal.toLowerCase().startsWith('bearer ')) {
      return {
        authType: 'bearer',
        endpointUrl,
        credentialName,
        values: {
          bearerToken: authVal.substring(7).trim(),
          oauth2Endpoint: endpointUrl
        },
        detectedReason: 'Bearer token found in Authorization header'
      };
    } else if (authVal.toLowerCase().startsWith('basic ')) {
      const basicPart = authVal.substring(6).trim();
      let u = '';
      let p = '';
      try {
        const decoded = typeof atob === 'function' ? atob(basicPart) : Buffer.from(basicPart, 'base64').toString('utf-8');
        const colonIdx = decoded.indexOf(':');
        if (colonIdx !== -1) {
          u = decoded.substring(0, colonIdx);
          p = decoded.substring(colonIdx + 1);
        } else {
          u = decoded;
        }
      } catch {
        p = basicPart;
      }
      return {
        authType: 'basic',
        endpointUrl,
        credentialName,
        values: {
          basicUsername: u,
          basicPassword: p,
          oauth2Endpoint: endpointUrl
        },
        detectedReason: 'Basic auth credentials found in Authorization header'
      };
    } else if (authVal.toLowerCase().startsWith('apikey ') || authVal.toLowerCase().startsWith('key ')) {
      return {
        authType: 'api_key',
        endpointUrl,
        credentialName,
        values: {
          apiKeyName: authHeaderKey,
          apiKeyValue: authVal,
          oauth2Endpoint: endpointUrl
        },
        detectedReason: 'API key found in Authorization header'
      };
    } else if (authVal.length > 15) {
      return {
        authType: 'bearer',
        endpointUrl,
        credentialName,
        values: {
          bearerToken: authVal,
          oauth2Endpoint: endpointUrl
        },
        detectedReason: 'Token found in Authorization header'
      };
    }
  }

  // API Key header check
  const apiKeyHeader = headerKeys.find(k => {
    const l = k.toLowerCase();
    return l === 'x-api-key' || l === 'api-key' || l === 'apikey' || l === 'x-apikey' || l === 'api_key' || l === 'x-token' || l === 'x-auth-token';
  });
  if (apiKeyHeader && rawHeaders[apiKeyHeader]) {
    return {
      authType: 'api_key',
      endpointUrl,
      credentialName,
      values: {
        apiKeyName: apiKeyHeader,
        apiKeyValue: String(rawHeaders[apiKeyHeader]).trim(),
        oauth2Endpoint: endpointUrl
      },
      detectedReason: `API Key found in '${apiKeyHeader}' header`
    };
  }

  // Custom header check (any non-standard header)
  const ignoredStandardHeaders = new Set(['content-type', 'accept', 'user-agent', 'host', 'connection', 'cache-control', 'accept-encoding']);
  const customHeader = headerKeys.find(k => !ignoredStandardHeaders.has(k.toLowerCase()) && rawHeaders[k]);
  if (customHeader) {
    return {
      authType: 'custom_header',
      endpointUrl,
      credentialName,
      values: {
        customHeaderName: customHeader,
        customHeaderValue: String(rawHeaders[customHeader]).trim(),
        oauth2Endpoint: endpointUrl
      },
      detectedReason: `Custom header '${customHeader}' detected`
    };
  }

  // 3. Check Environment Variables
  const envKeys = Object.keys(rawEnv);
  
  // API key in env
  const apiKeyEnv = envKeys.find(k => {
    const l = k.toUpperCase();
    return l.includes('API_KEY') || l.includes('APIKEY') || l.endsWith('_KEY');
  });
  if (apiKeyEnv && rawEnv[apiKeyEnv]) {
    return {
      authType: 'api_key',
      endpointUrl,
      credentialName,
      values: {
        apiKeyName: 'X-API-Key',
        apiKeyValue: String(rawEnv[apiKeyEnv]).trim(),
        oauth2Endpoint: endpointUrl
      },
      detectedReason: `API Key detected from env variable '${apiKeyEnv}'`
    };
  }

  // Bearer / Token in env
  const tokenEnv = envKeys.find(k => {
    const l = k.toUpperCase();
    return l.includes('TOKEN') || l.includes('BEARER') || l.includes('AUTH_KEY');
  });
  if (tokenEnv && rawEnv[tokenEnv]) {
    return {
      authType: 'bearer',
      endpointUrl,
      credentialName,
      values: {
        bearerToken: String(rawEnv[tokenEnv]).trim(),
        oauth2Endpoint: endpointUrl
      },
      detectedReason: `Token detected from env variable '${tokenEnv}'`
    };
  }

  // Basic auth in env
  const userEnv = envKeys.find(k => k.toUpperCase().includes('USER'));
  const passEnv = envKeys.find(k => k.toUpperCase().includes('PASS'));
  if (userEnv && passEnv && rawEnv[userEnv] && rawEnv[passEnv]) {
    return {
      authType: 'basic',
      endpointUrl,
      credentialName,
      values: {
        basicUsername: String(rawEnv[userEnv]).trim(),
        basicPassword: String(rawEnv[passEnv]).trim(),
        oauth2Endpoint: endpointUrl
      },
      detectedReason: `Basic Auth detected from environment variables`
    };
  }

  // 4. Default: No Auth or URL OAuth ready
  return {
    authType: 'none',
    endpointUrl,
    credentialName,
    values: {
      oauth2Endpoint: endpointUrl
    },
    detectedReason: endpointUrl ? 'Remote MCP Server' : undefined
  };
}

function defaultFormFields(title: string): McpFormFields {
  return {
    title,
    transportType: 'sse',
    url: '',
    identifier: '',
    envVars: []
  };
}
