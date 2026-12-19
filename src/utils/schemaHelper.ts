import { INTEGRATIONS_REGISTRY } from '../data/integrationsRegistry.ts';

export interface ToolParamField {
  name: string;
  label: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object' | 'enum';
  description: string;
  required: boolean;
  enumOptions?: string[];
  defaultValue?: any;
  placeholder?: string;
}

export interface CategorizedTools {
  webhooks: any[];
  integrations: Record<string, {
    id: string;
    name: string;
    displayName: string;
    description: string;
    integrationName: string;
    icon?: string;
    tools: any[];
  }>;
  mcpClients: Record<string, {
    id: string;
    name: string;
    displayName: string;
    description: string;
    serverId: string;
    tools: any[];
  }>;
  mcpServers: Record<string, {
    id: string;
    name: string;
    displayName: string;
    description: string;
    serverId: string;
    tools: any[];
  }>;
  knowledgeBases: any[];
}

/**
 * Extracts structured, typed parameter fields from any tool schema
 * Handles Webhook tools, ActivePieces Integrations, MCP Client subtools, and KB queries.
 */
export function extractToolParams(tool: any): ToolParamField[] {
  if (!tool) return [];

  const fieldsMap = new Map<string, ToolParamField>();
  const schema = tool.schema || tool.toolSchema || tool.inputSchema || tool || {};
  const config = tool.config || {};

  const isWebhook = config.type === 'custom_webhook' || 
                    config.type === 'webhook' || 
                    schema.type === 'webhook' || 
                    !!schema.api_schema || 
                    !!tool.api_schema ||
                    !!tool.toolSchema?.api_schema;

  // Helper to extract strictly {{var}} placeholders from any string
  const extractPlaceholders = (text: any, defaultDescPrefix: string = 'Variable') => {
    if (typeof text !== 'string') return;
    const matches = [...text.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)].map(m => m[1]?.trim()).filter(Boolean);
    for (const ph of matches) {
      if (ph && !fieldsMap.has(ph)) {
        fieldsMap.set(ph, {
          name: ph,
          label: ph,
          type: 'string',
          description: `${defaultDescPrefix} '{{${ph}}}'`,
          required: true,
          placeholder: `Value for {{${ph}}}`
        });
      }
    }
  };

  // 1. Check MCP tool or ActivePieces inputSchema (Standard JSON Schema)
  // ONLY for non-webhook tools! For webhook tools, static schema properties must not appear.
  if (!isWebhook) {
    const inputSchema = tool.inputSchema || schema.inputSchema || (schema.type === 'object' && schema.properties ? schema : null);
    if (inputSchema && inputSchema.properties && typeof inputSchema.properties === 'object') {
      const requiredList = Array.isArray(inputSchema.required) ? inputSchema.required : [];
      
      for (const [key, prop] of Object.entries<any>(inputSchema.properties)) {
        if (!key) continue;
        
        let type: ToolParamField['type'] = 'string';
        const rawType = (prop.type || 'string').toLowerCase();
        let enumOptions: string[] | undefined = undefined;

        if (Array.isArray(prop.enum) && prop.enum.length > 0) {
          type = 'enum';
          enumOptions = prop.enum.map((e: any) => String(e));
        } else if (rawType === 'number' || rawType === 'integer') {
          type = 'number';
        } else if (rawType === 'boolean') {
          type = 'boolean';
        } else if (rawType === 'array') {
          type = 'array';
        } else if (rawType === 'object') {
          type = 'object';
        }

        fieldsMap.set(key, {
          name: key,
          label: prop.displayName || prop.title || key,
          type,
          description: prop.description || `Parameter '${key}'`,
          required: requiredList.includes(key) || prop.required === true,
          enumOptions,
          defaultValue: prop.default !== undefined ? prop.default : undefined,
          placeholder: prop.placeholder || (type === 'object' ? '{\n  "key": "value"\n}' : type === 'array' ? '["item1", "item2"]' : `Enter ${key}...`)
        });
      }
    }
  }

  // 2. Check ActivePieces action props definition
  if (schema.props && typeof schema.props === 'object') {
    for (const [key, prop] of Object.entries<any>(schema.props)) {
      if (!key || fieldsMap.has(key)) continue;

      let type: ToolParamField['type'] = 'string';
      const rawType = (prop.type || 'string').toUpperCase();
      let enumOptions: string[] | undefined = undefined;

      if (prop.options && Array.isArray(prop.options.options)) {
        type = 'enum';
        enumOptions = prop.options.options.map((o: any) => typeof o === 'object' ? String(o.value) : String(o));
      } else if (rawType === 'NUMBER') {
        type = 'number';
      } else if (rawType === 'BOOLEAN' || rawType === 'CHECKBOX') {
        type = 'boolean';
      } else if (rawType === 'ARRAY' || rawType === 'MULTI_SELECT_DROPDOWN') {
        type = 'array';
      } else if (rawType === 'OBJECT' || rawType === 'DYNAMIC') {
        type = 'object';
      }

      fieldsMap.set(key, {
        name: key,
        label: prop.displayName || key,
        type,
        description: prop.description || prop.displayName || `ActivePieces parameter '${key}'`,
        required: prop.required === true,
        enumOptions,
        defaultValue: prop.defaultValue,
        placeholder: prop.placeholder || `Enter ${prop.displayName || key}...`
      });
    }
  }

  // 3. Check Dynamic Variables Placeholders (configured in ToolBuilder)
  const dynPlaceholders = schema.dynamic_variables?.dynamic_variable_placeholders 
    || tool.schema?.dynamic_variables?.dynamic_variable_placeholders
    || tool.toolSchema?.dynamic_variables?.dynamic_variable_placeholders
    || schema.dynamic_variable_placeholders;

  if (dynPlaceholders && typeof dynPlaceholders === 'object') {
    for (const [key, v] of Object.entries<any>(dynPlaceholders)) {
      if (!key) continue;
      const anyV = v || {};
      const existing = fieldsMap.get(key);
      let type: ToolParamField['type'] = 'string';
      const rawType = (anyV.type || 'string').toLowerCase();
      let enumOptions: string[] | undefined = undefined;

      if (rawType === 'enum' || (Array.isArray(anyV.options) && anyV.options.length > 0) || (Array.isArray(anyV.enum) && anyV.enum.length > 0)) {
        type = 'enum';
        const rawList = Array.isArray(anyV.options) ? anyV.options : Array.isArray(anyV.enum) ? anyV.enum : [];
        enumOptions = rawList.map((item: any) => String(item));
      } else if (rawType === 'number' || rawType === 'int' || rawType === 'integer') {
        type = 'number';
      } else if (rawType === 'boolean' || rawType === 'bool') {
        type = 'boolean';
      } else if (rawType === 'array') {
        type = 'array';
      } else if (rawType === 'object') {
        type = 'object';
      }

      if (existing) {
        if (anyV.description) existing.description = anyV.description;
        if (anyV.label) existing.label = anyV.label;
        if (anyV.value !== undefined && (existing.defaultValue === undefined || existing.defaultValue === '')) {
          existing.defaultValue = anyV.value;
        }
        existing.type = type;
        if (enumOptions && enumOptions.length > 0) existing.enumOptions = enumOptions;
      } else {
        fieldsMap.set(key, {
          name: key,
          label: anyV.label || key,
          type,
          description: anyV.description || `Dynamic variable '${key}'`,
          required: true,
          defaultValue: anyV.value,
          enumOptions,
          placeholder: `Enter ${key}...`
        });
      }
    }
  }

  // 4. Check Webhook API Schema - ONLY dynamic variables (placeholders or explicit arguments)
  const apiSchema = schema.api_schema || tool.schema?.api_schema || tool.toolSchema?.api_schema || tool.api_schema;
  if (apiSchema) {
    // URL path placeholders like /api/users/{userId} or {{pokemonName}}
    if (apiSchema.url && typeof apiSchema.url === 'string') {
      extractPlaceholders(apiSchema.url, 'URL path substitution variable');
    }

    // Check Auth for placeholders
    if (apiSchema.auth && typeof apiSchema.auth === 'object') {
      extractPlaceholders(apiSchema.auth.token, 'Auth token variable');
      extractPlaceholders(apiSchema.auth.key, 'Auth key variable');
      extractPlaceholders(apiSchema.auth.value, 'Auth value variable');
      extractPlaceholders(apiSchema.auth.username, 'Auth username variable');
      extractPlaceholders(apiSchema.auth.password, 'Auth password variable');
    }

    const processParamList = (list: any[], defaultDescPrefix: string) => {
      if (!Array.isArray(list)) return;
      for (const p of list) {
        if (!p) continue;
        
        // Extract placeholders in key, name, value, constant_value
        extractPlaceholders(p.key, `${defaultDescPrefix} variable`);
        extractPlaceholders(p.name, `${defaultDescPrefix} variable`);
        extractPlaceholders(p.value, `${defaultDescPrefix} variable`);
        extractPlaceholders(p.constant_value, `${defaultDescPrefix} variable`);

        // ONLY add if explicitly configured as an argument / dynamic variable
        const isArg = p.valueType === 'argument' || p.value_type === 'dynamic_variable' || p.value_type === 'llm_prompt';
        if (isArg) {
          const rawName = p.dynamic_variable || (p.value && p.value.includes('{{') ? p.value.replace(/^\{\{\s*|\s*\}\}$/g, '').trim() : (p.name || p.key));
          const name = typeof rawName === 'string' ? rawName.replace(/^\{\{\s*|\s*\}\}$/g, '').trim() : '';
          if (name && !fieldsMap.has(name)) {
            let type: ToolParamField['type'] = (p.type || 'string').toLowerCase() as any;
            if (type !== 'string' && type !== 'number' && type !== 'boolean' && type !== 'array' && type !== 'object') {
              type = 'string';
            }
            fieldsMap.set(name, {
              name,
              label: p.label || name,
              type,
              description: p.description || `${defaultDescPrefix} dynamic variable '${name}'`,
              required: p.required === true || isArg,
              defaultValue: p.value || p.defaultValue,
              placeholder: `Enter ${name}...`
            });
          }
        }
      }
    };

    processParamList(apiSchema.query_params_schema, 'Query');
    processParamList(apiSchema.path_params_schema, 'URL Path');
    processParamList(apiSchema.request_headers, 'Header');

    // Body placeholders (raw JSON, text, GraphQL, form data)
    if (apiSchema.raw_body && typeof apiSchema.raw_body === 'string') {
      extractPlaceholders(apiSchema.raw_body, 'Request body variable');
    }
    if (apiSchema.graphql_query && typeof apiSchema.graphql_query === 'string') {
      extractPlaceholders(apiSchema.graphql_query, 'GraphQL query variable');
    }
    if (apiSchema.graphql_variables) {
      extractPlaceholders(typeof apiSchema.graphql_variables === 'string' ? apiSchema.graphql_variables : JSON.stringify(apiSchema.graphql_variables), 'GraphQL variable');
    }
    if (Array.isArray(apiSchema.urlencoded_data)) {
      processParamList(apiSchema.urlencoded_data, 'Form variable');
    }
    if (Array.isArray(apiSchema.form_data)) {
      processParamList(apiSchema.form_data, 'Form variable');
    }

    if (apiSchema.request_body_schema) {
      if (typeof apiSchema.request_body_schema === 'string') {
        extractPlaceholders(apiSchema.request_body_schema, 'Request body variable');
      } else if (Array.isArray(apiSchema.request_body_schema)) {
        processParamList(apiSchema.request_body_schema, 'Request body');
      } else if (apiSchema.request_body_schema.properties) {
        if (Array.isArray(apiSchema.request_body_schema.properties)) {
          processParamList(apiSchema.request_body_schema.properties, 'Request body');
        } else if (typeof apiSchema.request_body_schema.properties === 'object') {
          for (const [k, v] of Object.entries<any>(apiSchema.request_body_schema.properties)) {
            const anyV = v || {};
            extractPlaceholders(anyV.value, 'Request body variable');
            extractPlaceholders(anyV.constant_value, 'Request body variable');
            if (anyV.valueType === 'argument' || anyV.value_type === 'dynamic_variable') {
              const name = anyV.dynamic_variable || k;
              if (!fieldsMap.has(name)) {
                fieldsMap.set(name, {
                  name,
                  label: anyV.label || name,
                  type: (anyV.type || 'string').toLowerCase() as any,
                  description: anyV.description || `Body dynamic variable '${name}'`,
                  required: anyV.required === true,
                  defaultValue: anyV.value || anyV.defaultValue,
                  placeholder: `Enter ${name}...`
                });
              }
            }
          }
        }
      }
    }
  }

  // Enrich dynamic variables in fieldsMap with descriptions or types from schema.properties if available
  if (isWebhook && schema.properties && typeof schema.properties === 'object') {
    for (const [key, prop] of Object.entries<any>(schema.properties)) {
      const existing = fieldsMap.get(key);
      if (existing) {
        if (prop.description && (!existing.description || existing.description.includes('variable'))) {
          existing.description = prop.description;
        }
        if (prop.type && existing.type === 'string') {
          existing.type = prop.type;
        }
      }
    }
  }

  // 4. Knowledge Base Query Tool fallback
  if (tool.name && tool.name.startsWith('query_kb_') && fieldsMap.size === 0) {
    fieldsMap.set('query', {
      name: 'query',
      label: 'Search Query',
      type: 'string',
      description: 'Semantic text query to search and retrieve relevant context documents from this knowledge base',
      required: true,
      placeholder: 'e.g. Find return policy for overseas orders...'
    });
  }

  // Sort fields: required first, then alphabetical
  return Array.from(fieldsMap.values()).sort((a, b) => {
    if (a.required && !b.required) return -1;
    if (!a.required && b.required) return 1;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Organizes a flat list of tools into Webhook Tools, Integrations (with individual actions),
 * MCP Clients (with individual tools), and Knowledge Bases.
 */
export function categorizeToolsList(rawTools: any[], rawServers: any[] = []): CategorizedTools {
  const categorized: CategorizedTools = {
    webhooks: [],
    integrations: {},
    mcpClients: {},
    mcpServers: {},
    knowledgeBases: []
  };

  const toolsArray = Array.isArray(rawTools) ? rawTools : [];
  const rawServersArray = Array.isArray(rawServers) ? rawServers : [];

  // Build a set of packaged tools/parents/knowledge bases
  const packagedToolNamesOrIds = new Set<string>();
  for (const server of rawServersArray) {
    if (server && Array.isArray(server.tools)) {
      for (const t of server.tools) {
        if (t) packagedToolNamesOrIds.add(t);
      }
    }
  }

  for (const tool of toolsArray) {
    if (!tool || !tool.name) continue;

    const toolName = tool.name;
    const config = tool.config || {};
    const schema = tool.schema || tool.toolSchema || {};
    const toolId = tool.id;
    const parentId = config.originalToolId;

    // 1. Knowledge Base
    const isKb = toolName.startsWith('query_kb_') || config.type === 'knowledge-base' || config.type === 'kb';
    if (isKb) {
      categorized.knowledgeBases.push({
        ...tool,
        category: 'kb',
        displayName: tool.displayName || toolName.replace(/^query_kb_/, 'KB: ').replace(/_/g, ' ')
      });
      continue;
    }

    // 2. MCP Client or MCP Subtool (Remote MCP servers like Firecrawl)
    const isMcp = config.type === 'mcp_subtool' || config.type === 'mcp' || toolName.startsWith('mcp_') || (tool.serverId && tool.serverId !== 'master');
    if (isMcp) {
      const serverKey = (config.originalToolId ? `mcp_${config.originalToolId}` : null) || 
                        (config.type === 'mcp' ? `mcp_${tool.id}` : null) || 
                        tool.serverId || 
                        'mcp_server';
      const serverDisplayName = tool.serverName || config.serverName || (config.type === 'mcp' ? tool.name : formatMcpServerName(toolName.split('__')[0]));

      if (!categorized.mcpClients[serverKey]) {
        categorized.mcpClients[serverKey] = {
          id: serverKey,
          name: serverKey,
          displayName: serverDisplayName,
          description: tool.description || 'Connected MCP Client Tools',
          serverId: tool.serverId || 'master',
          tools: []
        };
      }

      if (config.type === 'mcp') {
        // Only register the server/client container header, don't add parent tool as executable sub-tool
        continue;
      }

      const actionName = toolName.includes('__') ? toolName.split('__')[1] : toolName;
      // Only add if not already in the group to avoid duplicate sub-tools
      if (!categorized.mcpClients[serverKey].tools.some(t => t.name === toolName || t.id === tool.id)) {
        categorized.mcpClients[serverKey].tools.push({
          ...tool,
          category: 'mcp',
          actionName,
          displayName: tool.displayName || actionName.replace(/_/g, ' '),
          parentServer: serverKey
        });
      }
      continue;
    }

    // 3. ActivePieces / OAuth Integrations & Subtools
    const isCustomWebhook =
      tool.type === 'custom_tool' ||
      tool.type === 'webhook' ||
      config.type === 'custom_tool' ||
      config.type === 'webhook' ||
      config.type === 'custom_api' ||
      Boolean(config.url) ||
      Boolean(config.webhookUrl) ||
      Boolean(tool.url) ||
      Boolean(tool.webhookUrl);

    const isIntegration = 
      !isCustomWebhook && (
        config.type === 'integration' ||
        config.type === 'activepieces' ||
        config.type === 'activepieces_app' ||
        config.type === 'activepieces_subtool' ||
        Boolean(config.integrationName) ||
        (toolName.includes('__') && !isMcp && !isKb)
      );

    if (isIntegration) {
      const rawIntegrationName = config.integrationName || (toolName.includes('__') ? toolName.split('__')[0] : tool.name) || 'integration';
      const integrationKey = normalizeIntegrationKey(rawIntegrationName);
      const actionName = config.actionName || (toolName.includes('__') ? toolName.split('__').slice(1).join('__') : toolName);
      const displayName = tool.displayName || (actionName !== rawIntegrationName ? actionName.replace(/_/g, ' ') : formatIntegrationName(rawIntegrationName));

      if (!categorized.integrations[integrationKey]) {
        categorized.integrations[integrationKey] = {
          id: tool.parentToolId || config.originalToolId || tool.id || integrationKey,
          name: integrationKey,
          displayName: formatIntegrationName(integrationKey),
          description: tool.description || `Integration pack for ${formatIntegrationName(integrationKey)}`,
          integrationName: integrationKey,
          tools: [
            {
              id: `pack_${integrationKey}`,
              name: integrationKey,
              displayName: `All ${formatIntegrationName(integrationKey)} Actions (${integrationKey})`,
              description: `Govern or execute all ${formatIntegrationName(integrationKey)} actions`,
              category: 'integration',
              actionName: integrationKey,
              parentIntegration: integrationKey,
              isPackOption: true
            }
          ]
        };
      } else {
        if (!categorized.integrations[integrationKey].tools.some(t => t.name === integrationKey)) {
          categorized.integrations[integrationKey].tools.unshift({
            id: `pack_${integrationKey}`,
            name: integrationKey,
            displayName: `All ${formatIntegrationName(integrationKey)} Actions (${integrationKey})`,
            description: `Govern or execute all ${formatIntegrationName(integrationKey)} actions`,
            category: 'integration',
            actionName: integrationKey,
            parentIntegration: integrationKey,
            isPackOption: true
          });
        }
      }

      // If it's a parent container without an explicit action, don't add as a sub-action item
      const isParentContainer = (config.type === 'activepieces_app' || config.type === 'integration') && !toolName.includes('__') && !config.actionName;

      if (!isParentContainer) {
        if (!categorized.integrations[integrationKey].tools.some(t => t.name === toolName || t.id === tool.id)) {
          categorized.integrations[integrationKey].tools.push({
            ...tool,
            category: 'integration',
            actionName,
            displayName,
            parentIntegration: integrationKey
          });
        }
      }
      continue;
    }

    // 4. Default: ONLY Webhook / REST Custom Tools reach here
    categorized.webhooks.push({
      ...tool,
      category: 'webhook',
      displayName: tool.displayName || tool.name.replace(/_/g, ' ')
    });
  }

  // Also integrate servers from rawServersArray (custom MCP servers)
  for (const server of rawServersArray) {
    if (!server || !server.id) continue;
    
    // Initialize the server group in mcpServers
    if (!categorized.mcpServers[server.id]) {
      categorized.mcpServers[server.id] = {
        id: server.id,
        name: server.name || server.id,
        displayName: server.name || `MCP Server (${server.id})`,
        description: server.skillDescription || server.description || 'Custom MCP Server',
        serverId: server.id,
        tools: [
          {
            id: `bundle_${server.id}`,
            name: server.id,
            displayName: `All ${server.name || server.id} Tools (${server.id})`,
            description: `Govern or execute all tools bundled in MCP server ${server.name || server.id}`,
            category: 'mcp_server_tool',
            actionName: server.id,
            parentServer: server.id,
            isServerOption: true
          }
        ]
      };
    }

    const serverGroup = categorized.mcpServers[server.id];
    const serverTools = Array.isArray(server.tools) ? server.tools : [];

    // Find all tools from toolsArray that belong to this server
    for (const t of toolsArray) {
      if (!t || !t.name) continue;
      
      const toolId = t.id;
      const parentId = t.config?.originalToolId;
      const toolName = t.name;

      const isPackaged = 
        (toolId && serverTools.includes(toolId)) ||
        (parentId && serverTools.includes(parentId)) ||
        (toolName && serverTools.includes(toolName)) ||
        (toolName.startsWith('query_kb_') && serverTools.includes(toolName.replace('query_kb_', ''))) ||
        (toolName.startsWith('query_') && serverTools.includes(toolName.replace('query_', '')));

      if (isPackaged) {
        // Skip parent tools as they are just containers
        if (t.config?.type === 'activepieces_app' || t.config?.type === 'mcp') {
          continue;
        }

        // Avoid duplicate tools in the server list
        if (!serverGroup.tools.some(existing => existing.name === t.name)) {
          const actionName = t.name.includes('__') ? t.name.split('__')[1] : t.name;
          serverGroup.tools.push({
            ...t,
            category: 'mcp_server_tool',
            actionName,
            displayName: t.displayName || actionName.replace(/_/g, ' '),
            parentServer: server.id
          });
        }
      }
    }
  }

  return categorized;
}

function normalizeIntegrationKey(raw: string): string {
  if (!raw) return 'integration';
  let key = raw.toLowerCase().trim();
  key = key.replace(/^(mcp_|int_tool_|int_|curated-|piece-|app_)/i, '');
  if (key.includes(' - oauth2') || key.includes(' - api key') || key.includes(' oauth2')) {
    key = key.split(' - ')[0].replace(/ oauth2/gi, '');
  }
  if (key.includes('__')) key = key.split('__')[0];
  key = key.replace(/_/g, '-').replace(/\s+/g, '-');
  return key;
}

function formatIntegrationName(str: string): string {
  if (!str) return 'Integration';
  let clean = normalizeIntegrationKey(str);
  return clean
    .split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function formatMcpServerName(str: string): string {
  if (!str) return 'MCP Client';
  return str
    .replace(/^mcp_/, '')
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export interface GroupedIntegration {
  key: string;
  displayName: string;
  iconType: string;
  integrationName: string;
  tools: any[];
}

export function getIntegrationKeyAndName(tool: any): { key: string; displayName: string } | null {
  if (!tool) return null;
  const config = tool.config || {};
  const schema = tool.schema || tool.toolSchema || {};
  const name = tool.name || tool.id || '';
  const displayName = tool.displayName || '';
  const id = tool.id || '';

  // 1. Explicitly exclude non-integration entity types (MCP Servers, MCP Clients, Webhooks, Automations, KBs)
  const isMcpOrNonIntegration =
    tool.type === 'mcp_server' ||
    tool.type === 'mcp_gateway' ||
    tool.type === 'mcp_client' ||
    tool.type === 'mcp_tool' ||
    tool.type === 'custom_tool' ||
    tool.type === 'webhook' ||
    tool.type === 'custom_api' ||
    tool.type === 'automation' ||
    tool.type === 'kb' ||
    config.type === 'custom_webhook' ||
    config.type === 'webhook' ||
    config.type === 'custom_tool' ||
    config.type === 'mcp' ||
    config.type === 'custom_mcp' ||
    Boolean(tool.mcpServerId) ||
    Boolean(tool.serverId) ||
    Boolean(tool.automationId) ||
    Boolean(config.url) ||
    Boolean(config.webhookUrl) ||
    Boolean(tool.url) ||
    Boolean(tool.webhookUrl) ||
    id.startsWith('mcp_server_') ||
    id.startsWith('mcp_client_') ||
    id.startsWith('mcp_') ||
    id.startsWith('gw_') ||
    id.startsWith('auto_') ||
    id.startsWith('kb_');

  const isExplicitIntegration =
    tool.type === 'integration' ||
    tool.type === 'activepieces_app' ||
    tool.type === 'activepieces_subtool' ||
    tool.type === 'activepieces' ||
    tool.type === 'oauth' ||
    config.type === 'integration' ||
    config.type === 'activepieces_app' ||
    config.type === 'activepieces_subtool' ||
    config.type === 'activepieces' ||
    config.type === 'oauth' ||
    config.isIntegration === true ||
    Boolean(config.integrationName) ||
    Boolean(tool.integrationName) ||
    Boolean(config.pieceName) ||
    Boolean(tool.pieceName);

  if (isMcpOrNonIntegration && !isExplicitIntegration) {
    return null;
  }

  // Candidate raw names in priority order
  const candidates: string[] = [
    config.integrationName,
    tool.integrationName,
    tool.integrationDisplayName,
    config.pieceName,
    tool.pieceName,
    config.piecePackageName,
    config.appName,
    tool.appName,
    schema.pieceName,
    schema.appName,
    displayName,
    name,
    id
  ].filter((s): s is string => typeof s === 'string' && s.trim().length > 0);

  for (const raw of candidates) {
    let clean = raw
      .replace(/@activepieces\/piece-/gi, '')
      .replace(/^piece-/gi, '')
      .replace(/^(integration_|action_|mcp_|int_tool_|int_|curated-|app_)/gi, '')
      .split(/\s+[–—-]\s+/)[0]
      .split(' - ')[0]
      .trim();

    if (clean.includes('__')) clean = clean.split('__')[0];

    // Skip generic IDs / generated tool names like "tool_e6c3889a" or "Tool E6c3889a"
    if (/^tool[_-\s]/i.test(clean) || clean.toLowerCase() === 'tool' || clean.toLowerCase() === 'integration') {
      continue;
    }

    const normSearchKey = clean.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!normSearchKey || normSearchKey.length < 2) continue;

    // Dynamic registry lookup against INTEGRATIONS_REGISTRY
    const matchedIntegration =
      INTEGRATIONS_REGISTRY.find(i => {
        const regId = i.id.toLowerCase().replace(/[^a-z0-9]/g, '');
        const regType = i.type.toLowerCase().replace(/[^a-z0-9]/g, '');
        const regName = i.name.toLowerCase().replace(/[^a-z0-9]/g, '');
        return normSearchKey === regId || normSearchKey === regType || normSearchKey === regName;
      }) ||
      INTEGRATIONS_REGISTRY.find(i => {
        const regId = i.id.toLowerCase().replace(/[^a-z0-9]/g, '');
        const regType = i.type.toLowerCase().replace(/[^a-z0-9]/g, '');
        const regName = i.name.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (regId === 'http' || normSearchKey.length < 4) return false;
        return (
          regId.startsWith(normSearchKey) ||
          regType.startsWith(normSearchKey) ||
          regName.startsWith(normSearchKey) ||
          normSearchKey.startsWith(regId) ||
          normSearchKey.startsWith(regName)
        );
      });

    if (matchedIntegration) {
      return {
        key: matchedIntegration.type || matchedIntegration.id,
        displayName: matchedIntegration.name
      };
    }
  }

  // Fallback: If explicitly marked as integration, create clean Title Case name
  if (isExplicitIntegration) {
    for (const raw of candidates) {
      let clean = raw
        .replace(/@activepieces\/piece-/gi, '')
        .replace(/^piece-/gi, '')
        .replace(/^(integration_|action_|mcp_|int_tool_|int_|curated-|app_)/gi, '')
        .split(/\s+[–—-]\s+/)[0]
        .split(' - ')[0]
        .trim();

      if (clean.includes('__')) clean = clean.split('__')[0];

      if (/^tool[_-\s]/i.test(clean) || clean.toLowerCase() === 'tool' || clean.toLowerCase() === 'integration') {
        continue;
      }

      const cleanKey = clean.toLowerCase().replace(/_/g, '-').replace(/\s+/g, '-');
      const formattedName = cleanKey
        .split('-')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');

      return { key: cleanKey, displayName: formattedName };
    }
  }

  return null;
}

export function groupToolsByIntegration(tools: any[]): GroupedIntegration[] {
  const groupsMap = new Map<string, GroupedIntegration>();

  for (const tool of tools) {
    if (!tool) continue;
    const meta =
      getIntegrationKeyAndName(tool.rawTool || tool) ||
      getIntegrationKeyAndName(tool) ||
      { key: tool.integrationName || 'integration', displayName: tool.integrationDisplayName || tool.displayName || tool.name || 'Integration' };
    const groupKey = meta.key;

    if (!groupsMap.has(groupKey)) {
      groupsMap.set(groupKey, {
        key: groupKey,
        displayName: meta.displayName,
        iconType: 'integration',
        integrationName: meta.key,
        tools: []
      });
    }

    groupsMap.get(groupKey)!.tools.push(tool);
  }

  return Array.from(groupsMap.values());
}
