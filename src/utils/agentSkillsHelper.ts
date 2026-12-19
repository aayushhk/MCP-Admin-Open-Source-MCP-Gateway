import type { AgentToolItem, AgentToolSubOperation } from '../types.ts';
import { categorizeToolsList, extractToolParams } from './schemaHelper.ts';
import { SYSTEM_MCP_TOOLS, type SystemMcpToolDef } from './systemMcpTools.ts';

function extractAutoInputSchemaFromRecord(auto: any): { properties: Record<string, any>; required: string[] } {
  const properties: Record<string, any> = {};
  const required: string[] = [];
  if (!auto) return { properties, required };

  const addVar = (key: string, desc: string, isReq = true) => {
    if (!key || typeof key !== 'string') return;
    let clean = key.trim().replace(/^(?:context\.)?(?:trigger|input|inputs|payload|webhook|params|human|ask|prompt|vars|var|variable)(?:\.output|\.payload|\.body)?\./i, '');
    
    // Normalize nested object paths like body.cityName or payload.cityName
    if (clean.includes('.')) {
      const parts = clean.split('.');
      if (['body', 'payload', 'data', 'json', 'query', 'params'].includes(parts[0].toLowerCase())) {
        clean = parts.slice(1).join('.');
      } else {
        clean = parts[parts.length - 1];
      }
    }

    if (
      !clean ||
      clean.startsWith('env.') ||
      clean.startsWith('steps.') ||
      clean.startsWith('step_') ||
      clean.startsWith('secrets.') ||
      clean.startsWith('config.') ||
      clean === 'type' ||
      clean === 'id' ||
      clean === 'timestamp' ||
      clean === 'status'
    ) return;

    if (!properties[clean]) {
      properties[clean] = {
        type: 'string',
        description: desc || `Required input parameter for automation workflow: ${clean}`
      };
      if (isReq && !required.includes(clean)) {
        required.push(clean);
      }
    }
  };

  // 1. Explicit auto.variables (array or object)
  if (Array.isArray(auto.variables)) {
    for (const v of auto.variables) {
      if (typeof v === 'string') {
        addVar(v, `Automation input variable ${v}`, true);
      } else if (v && typeof v === 'object') {
        const vName = v.name || v.key || v.id || v.variableName;
        if (vName) {
          const vDesc = v.description || v.prompt || v.label || `Input variable ${vName}`;
          addVar(vName, vDesc, v.required !== false);
        }
      }
    }
  } else if (auto.variables && typeof auto.variables === 'object') {
    for (const [vName, vDef] of Object.entries<any>(auto.variables)) {
      if (typeof vDef === 'object' && vDef !== null) {
        addVar(vName, vDef.description || vDef.prompt || `Input variable ${vName}`, vDef.required !== false);
      } else {
        addVar(vName, `Input variable ${vName}`, true);
      }
    }
  }

  // 2. Variable lists from config or root
  const rawVarLists = [auto.requiredVariables, auto.inputs, auto.requiredInputs, auto.config?.variables, auto.config?.inputs];
  for (const list of rawVarLists) {
    if (Array.isArray(list)) {
      for (const item of list) {
        if (typeof item === 'string') {
          addVar(item, `Automation required parameter ${item}`, true);
        } else if (item && typeof item === 'object') {
          const name = item.name || item.key || item.id;
          if (name) addVar(name, item.description || `Required parameter ${name}`, item.required !== false);
        }
      }
    }
  }

  // 3. Trigger config inputSchema / properties / inputs / required
  const trigCfg = auto.trigger?.config || auto.trigger || {};
  const trigSchema = trigCfg.inputSchema || trigCfg.schema || trigCfg.properties || auto.inputSchema || auto.inputs || auto.config?.inputs;
  if (trigSchema && typeof trigSchema === 'object' && !Array.isArray(trigSchema)) {
    const props = trigSchema.properties || (typeof trigSchema === 'object' && !trigSchema.type ? trigSchema : {});
    const reqList = Array.isArray(trigSchema.required) ? trigSchema.required : [];
    for (const [k, v] of Object.entries<any>(props)) {
      if (typeof v === 'object' && v !== null) {
        properties[k] = {
          type: v.type || 'string',
          description: v.description || `Input parameter: ${k}`,
          ...(v.default !== undefined ? { default: v.default } : {}),
          ...(v.enum ? { enum: v.enum } : {})
        };
        if ((v.required || reqList.includes(k)) && !required.includes(k)) {
          required.push(k);
        }
      } else {
        properties[k] = { type: typeof v === 'string' ? v : 'string', description: `Input parameter: ${k}` };
        if (!required.includes(k)) required.push(k);
      }
    }
  }

  // 4. Scan full automation record for mustache template tags {{var}}
  const autoText = JSON.stringify(auto);
  const mustacheMatches = [...autoText.matchAll(/\{\{\s*([a-zA-Z0-9_$.-]+)\s*\}\}/g)];
  for (const m of mustacheMatches) {
    if (m[1]) {
      const raw = m[1].trim();
      const parts = raw.split('.');
      const prefix = parts[0]?.toLowerCase();

      // Skip step output references like steps.step1.output
      if (['steps', 'step', 'env', 'secrets', 'config'].includes(prefix)) continue;

      if (['input', 'inputs', 'trigger', 'payload', 'webhook', 'params', 'human', 'ask', 'prompt', 'vars', 'var', 'variable'].includes(prefix) || parts.length === 1) {
        const varName = parts.length > 1 ? parts.slice(1).join('.') : raw;
        addVar(varName, `Automation input variable {{${raw}}}`, true);
      }
    }
  }

  // 5. Scan step paramModes ("human", "dynamic", "prompt", "ai")
  const steps = Array.isArray(auto.steps) ? auto.steps : [];
  for (const step of steps) {
    const paramModes = step.paramModes || step.modes || step.config?.paramModes || {};
    const paramPrompts = step.paramPrompts || step.prompts || step.humanPrompts || step.config?.paramPrompts || {};
    for (const [pKey, pMode] of Object.entries<string>(paramModes)) {
      if (['human', 'prompt', 'dynamic', 'ai'].includes(pMode)) {
        const userPrompt = paramPrompts[pKey] || `Input value for ${pKey} in step "${step.name || step.id}"`;
        addVar(pKey, userPrompt, true);
      }
    }
  }

  return { properties, required };
}

/**
 * Extract all sub-operations for an attached tool using real catalog schemas
 */
export function getSubOperationsForTool(
  tool: AgentToolItem,
  allRegisteredTools: any[] = [],
  allMcpServers: any[] = [],
  allAutos: any[] = []
): AgentToolSubOperation[] {
  const isAutomation = tool.type === 'automation' || tool.automationId || (tool.name && (tool.name.startsWith('run_automation_') || tool.name.startsWith('auto_')));

  // 1. Check if tool has explicit custom subOperations attached directly (unless it's an automation with empty schema)
  if (tool.subOperations && Array.isArray(tool.subOperations) && tool.subOperations.length > 0) {
    const firstOp = tool.subOperations[0];
    const hasProps = firstOp?.parameters?.properties && Object.keys(firstOp.parameters.properties).length > 0;
    if (!isAutomation || hasProps) {
      return tool.subOperations;
    }
  }

  // 2. Default System Tools (matched from official systemMcpTools catalog)
  if (tool.type === 'default_system' || tool.type === 'system_tool' || tool.id.startsWith('sys_') || tool.id.startsWith('system_')) {
    const sysId = tool.id.replace(/^sys_/, '').replace(/^system_/, '');
    const matchedSysTool = SYSTEM_MCP_TOOLS.find(st => st.name === tool.name || st.name === sysId);
    if (matchedSysTool) {
      return [
        {
          id: matchedSysTool.name,
          name: matchedSysTool.name,
          displayName: matchedSysTool.label || matchedSysTool.name,
          description: matchedSysTool.description,
          parameters: matchedSysTool.inputSchema || { type: 'object', properties: {} },
          samplePayload: matchedSysTool.samplePayload
        }
      ];
    }
  }

  // Check if tool name directly matches a system tool
  const matchedDirectSys = SYSTEM_MCP_TOOLS.find(st => st.name === tool.name);
  if (matchedDirectSys) {
    return [
      {
        id: matchedDirectSys.name,
        name: matchedDirectSys.name,
        displayName: matchedDirectSys.label || matchedDirectSys.name,
        description: matchedDirectSys.description,
        parameters: matchedDirectSys.inputSchema || { type: 'object', properties: {} },
        samplePayload: matchedDirectSys.samplePayload
      }
    ];
  }

  // 3. Knowledge Base (RAG)
  if (tool.type === 'kb' || tool.kbId || (tool.name && tool.name.startsWith('query_kb_'))) {
    const kbTitle = tool.displayName || tool.name || 'Knowledge Base';
    return [
      {
        id: tool.name || 'query_kb',
        name: tool.name || 'query_kb',
        displayName: `Search ${kbTitle}`,
        description: `Performs semantic search across indexed documents in "${kbTitle}" to return relevant context passages.`,
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: `Semantic search query or question to look up in ${kbTitle}` }
          },
          required: ['query']
        },
        samplePayload: { query: 'summary of project requirements' }
      }
    ];
  }

  // 3b. Attached Automation Workflow
  if (tool.type === 'automation' || tool.automationId || (tool.name && (tool.name.startsWith('run_automation_') || tool.name.startsWith('auto_')))) {
    const autoTitle = tool.displayName || tool.name || 'Automation Workflow';
    const cleanAutoId = (tool.automationId || tool.id || '').replace(/^auto_/, '').split('__')[0];
    const matchedAuto = (allAutos || []).find((a: any) => 
      a.id === cleanAutoId || 
      a.id === tool.id || 
      a.name.toLowerCase() === autoTitle.toLowerCase() ||
      a.name.toLowerCase().replace(/[^a-z0-9_]/g, '_') === cleanAutoId
    );

    const cleanName = (matchedAuto?.name || autoTitle).toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 40);
    const schema = extractAutoInputSchemaFromRecord(matchedAuto || tool);
    const reqKeys = schema.required;
    const reqDesc = reqKeys.length > 0 ? ` [REQUIRED PARAMETERS: ${reqKeys.join(', ')}. MANDATORY PROTOCOL: BEFORE EXECUTING THIS AUTOMATION, YOU MUST ASK THE HUMAN USER TO PROVIDE AND CONFIRM THESE REQUIRED VALUES IN CHAT IF NOT ALREADY PROVIDED. NEVER EXECUTE WITH MISSING VALUES!]` : '';

    return [
      {
        id: `run_automation_${cleanName}`,
        name: `run_automation_${cleanName}`,
        displayName: `Execute ${matchedAuto?.name || autoTitle}`,
        description: `Executes the multi-step deterministic automation pipeline "${matchedAuto?.name || autoTitle}". Evaluates step bindings and runs the workflow.${reqDesc} ${matchedAuto?.description || tool.description || ''}`,
        parameters: {
          type: 'object',
          properties: schema.properties,
          required: schema.required
        },
        samplePayload: { inputs: {} }
      },
      {
        id: `get_automation_details_${cleanName}`,
        name: `get_automation_details_${cleanName}`,
        displayName: `Get Details (${matchedAuto?.name || autoTitle})`,
        description: `Retrieve full step definitions, trigger schema, and parameter bindings for "${matchedAuto?.name || autoTitle}".`,
        parameters: { type: 'object', properties: {}, required: [] }
      },
      {
        id: `get_automation_runs_${cleanName}`,
        name: `get_automation_runs_${cleanName}`,
        displayName: `Get Run History (${matchedAuto?.name || autoTitle})`,
        description: `Retrieve execution logs and run history for "${matchedAuto?.name || autoTitle}".`,
        parameters: {
          type: 'object',
          properties: {
            limit: { type: 'number', description: 'Maximum number of runs to return (default: 10)' }
          },
          required: []
        }
      },
      {
        id: `toggle_automation_${cleanName}`,
        name: `toggle_automation_${cleanName}`,
        displayName: `Toggle Active State (${matchedAuto?.name || autoTitle})`,
        description: `Toggle active or draft status for "${matchedAuto?.name || autoTitle}".`,
        parameters: {
          type: 'object',
          properties: {
            active: { type: 'boolean', description: 'Desired active state' }
          },
          required: []
        }
      },
      {
        id: `get_automation_steps_${cleanName}`,
        name: `get_automation_steps_${cleanName}`,
        displayName: `Get Steps (${matchedAuto?.name || autoTitle})`,
        description: `Get individual configured steps for "${matchedAuto?.name || autoTitle}".`,
        parameters: { type: 'object', properties: {}, required: [] }
      },
      {
        id: `execute_automation_step_${cleanName}`,
        name: `execute_automation_step_${cleanName}`,
        displayName: `Execute Single Step (${matchedAuto?.name || autoTitle})`,
        description: `Execute a single isolated step from "${matchedAuto?.name || autoTitle}".`,
        parameters: {
          type: 'object',
          properties: {
            stepId: { type: 'string', description: 'Step ID' },
            inputs: { type: 'object', description: 'Inputs for this step' }
          },
          required: ['stepId']
        }
      },
      {
        id: `test_automation_run_${cleanName}`,
        name: `test_automation_run_${cleanName}`,
        displayName: `Test Run (${matchedAuto?.name || autoTitle})`,
        description: `Run a dry-run test execution/simulation for automation "${matchedAuto?.name || autoTitle}" to verify step bindings and outputs.`,
        parameters: {
          type: 'object',
          properties: {
            payload: { type: 'object', description: 'Test event payload or mock data' }
          },
          required: []
        }
      }
    ];
  }

  // 4. Match against real active tools and categorized integrations from the database
  if (allRegisteredTools && allRegisteredTools.length > 0) {
    const categorized = categorizeToolsList(allRegisteredTools, allMcpServers);

    // 4a. Check if this is an Integration suite (e.g. Google Docs, OpenAI, Slack, GitHub, etc.)
    const toolKey = (tool.config?.integrationName || tool.name || '').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const matchedIntegration = categorized.integrations[toolKey] || Object.values(categorized.integrations).find(ig => 
      ig.name.toLowerCase() === toolKey || 
      ig.displayName.toLowerCase() === (tool.displayName || '').toLowerCase() ||
      ig.id === tool.id ||
      `integration_${ig.name}` === tool.id
    );

    if (matchedIntegration && matchedIntegration.tools && matchedIntegration.tools.length > 0) {
      return matchedIntegration.tools.map((t: any) => ({
        id: t.name,
        name: t.name,
        displayName: t.displayName || t.name,
        description: t.description || `Action ${t.name} from ${matchedIntegration.displayName}`,
        parameters: t.schema?.inputSchema || t.schema || { type: 'object', properties: {} },
        samplePayload: {}
      }));
    }

    // 4b. Check if this is an MCP Client or MCP Server group
    const matchedMcp = categorized.mcpClients[tool.id] || categorized.mcpServers[tool.id] || Object.values({ ...categorized.mcpClients, ...categorized.mcpServers }).find(m => 
      m.name === tool.name || 
      m.displayName === tool.displayName ||
      m.id === tool.id.replace('mcp_', '')
    );
    if (matchedMcp && matchedMcp.tools && matchedMcp.tools.length > 0) {
      return matchedMcp.tools.map((t: any) => ({
        id: t.name,
        name: t.name,
        displayName: t.displayName || t.name,
        description: t.description || `MCP action ${t.name}`,
        parameters: t.schema?.inputSchema || t.schema || { type: 'object', properties: {} },
        samplePayload: {}
      }));
    }

    // 4c. Check if this is an individual registered tool (Webhook or single Action)
    const matchedSingle = allRegisteredTools.find(r => 
      r.name === tool.name || 
      r.id === tool.id || 
      `tool_${r.id}` === tool.id ||
      `action_${r.name}` === tool.id
    );
    if (matchedSingle) {
      const inputSchema = matchedSingle.schema?.inputSchema || matchedSingle.schema || matchedSingle.toolSchema || { type: 'object', properties: {} };
      return [
        {
          id: matchedSingle.name || tool.name,
          name: matchedSingle.name || tool.name,
          displayName: matchedSingle.displayName || matchedSingle.name || tool.displayName,
          description: matchedSingle.description || tool.description || `Executes ${matchedSingle.name}`,
          parameters: inputSchema,
          samplePayload: {}
        }
      ];
    }
  }

  // 5. MCP Server Suite directly
  if (tool.type === 'mcp_tool' || tool.mcpServerId) {
    const srvId = tool.mcpServerId || tool.id.replace('mcp_srv_', '').replace('mcp_', '');
    const matchSrv = allMcpServers.find(s => s.id === srvId || s.name === tool.name);
    
    if (matchSrv) {
      const serverTools = Array.isArray(matchSrv.tools) ? matchSrv.tools : [];
      const srvCfg = (matchSrv.config as any) || {};
      const enabledSystemTools = Array.isArray(srvCfg.enabledSystemTools) ? srvCfg.enabledSystemTools : [];
      const subOps: AgentToolSubOperation[] = [];

      // 5a. System tools configured on this MCP server
      for (const sysName of enabledSystemTools) {
        const sysTool = SYSTEM_MCP_TOOLS.find(st => st.name === sysName);
        if (sysTool && !subOps.some(o => o.id === sysTool.name)) {
          subOps.push({
            id: sysTool.name,
            name: sysTool.name,
            displayName: sysTool.label || sysTool.name,
            description: sysTool.description,
            parameters: sysTool.inputSchema || { type: 'object', properties: {} },
            samplePayload: sysTool.samplePayload
          });
        }
      }

      // 5b. Selected tools assigned to this MCP server
      for (const item of serverTools) {
        if (!item) continue;
        if (typeof item === 'object' && item.name) {
          if (!subOps.some(o => o.id === item.name)) {
            subOps.push({
              id: item.name,
              name: item.name,
              displayName: item.displayName || item.name.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
              description: item.description || `Tool action ${item.name} from MCP Server ${matchSrv.name}`,
              parameters: item.inputSchema || item.schema || { type: 'object', properties: {} }
            });
          }
          continue;
        }

        const tId = String(item);
        // Check system tools
        const sysTool = SYSTEM_MCP_TOOLS.find(st => st.name === tId);
        if (sysTool && !subOps.some(o => o.id === sysTool.name)) {
          subOps.push({
            id: sysTool.name,
            name: sysTool.name,
            displayName: sysTool.label || sysTool.name,
            description: sysTool.description,
            parameters: sysTool.inputSchema || { type: 'object', properties: {} },
            samplePayload: sysTool.samplePayload
          });
          continue;
        }

        // Check registered tools
        const baseToolId = tId.includes('__') ? tId.split('__')[0] : tId;
        const targetActionName = tId.includes('__') ? tId.substring(tId.indexOf('__') + 2) : null;

        const regTool = allRegisteredTools.find(r => 
          r.id === tId || 
          r.name === tId || 
          r.id === baseToolId || 
          r.name === baseToolId || 
          r.config?.originalToolId === tId || 
          r.config?.originalToolId === baseToolId
        );
        if (regTool) {
          const cfg = (regTool.config as any) || {};
          const enabledActions = Array.isArray(cfg.enabledTools) ? cfg.enabledTools : [];
          if (targetActionName) {
            // Strictly only add the specific requested action
            const actName = `${regTool.name}__${targetActionName}`;
            if (!subOps.some(o => o.id === actName)) {
              subOps.push({
                id: actName,
                name: actName,
                displayName: `${regTool.displayName || regTool.name} - ${targetActionName.replace(/_/g, ' ')}`,
                description: `Action ${targetActionName} on ${regTool.name}`,
                parameters: regTool.schema?.inputSchema || regTool.schema || { type: 'object', properties: {} }
              });
            }
          } else if (enabledActions.length > 0) {
            for (const act of enabledActions) {
              const actName = `${regTool.name}__${act}`;
              if (!subOps.some(o => o.id === actName)) {
                subOps.push({
                  id: actName,
                  name: actName,
                  displayName: `${regTool.name} - ${act.replace(/_/g, ' ')}`,
                  description: `Action ${act} on ${regTool.name}`,
                  parameters: regTool.schema?.inputSchema || regTool.schema || { type: 'object', properties: {} }
                });
              }
            }
          } else {
            if (!subOps.some(o => o.id === regTool.name)) {
              subOps.push({
                id: regTool.name,
                name: regTool.name,
                displayName: regTool.displayName || regTool.name,
                description: regTool.description || `Tool ${regTool.name}`,
                parameters: regTool.schema?.inputSchema || regTool.schema || { type: 'object', properties: {} }
              });
            }
          }
          continue;
        }

        // Check KB
        if (tId.startsWith('kb_') || tId.startsWith('query_kb_')) {
          const actName = tId.startsWith('query_') ? tId : `query_${tId}`;
          if (!subOps.some(o => o.id === actName)) {
            subOps.push({
              id: actName,
              name: actName,
              displayName: `Knowledge Base (${tId})`,
              description: `Semantic RAG search for knowledge base ${tId}`,
              parameters: {
                type: 'object',
                properties: { query: { type: 'string', description: 'Search query' } },
                required: ['query']
              }
            });
          }
        }
      }

      if (subOps.length > 0) {
        return subOps;
      }
    }
  }

  // 6. Generic Fallback: Single clean tool
  return [
    {
      id: tool.name || tool.id,
      name: tool.name || tool.id,
      displayName: tool.displayName || tool.name,
      description: tool.description || `Tool action for ${tool.displayName}`,
      parameters: {
        type: 'object',
        properties: {
          input: { type: 'string', description: 'Input parameter or JSON payload' }
        },
        required: ['input']
      }
    }
  ];
}

/**
 * Checks if a specific sub-operation is enabled on a tool
 */
export function isOperationEnabled(
  tool: AgentToolItem,
  opId: string
): boolean {
  if (!tool) return true;

  // If no enabledOperations list is set (or empty), everything is enabled by default
  const enabled = tool.enabledOperations;
  if (!enabled || !Array.isArray(enabled) || enabled.length === 0) {
    return true;
  }

  // Exact match
  if (enabled.includes(opId)) {
    return true;
  }

  const lowerOpId = opId.toLowerCase();

  // 1. Automations mapping: 'execute', 'details', 'runs', 'toggle', 'steps', 'test'
  const isAuto = tool.type === 'automation' || tool.automationId || lowerOpId.includes('automation') || lowerOpId.startsWith('auto_');
  if (isAuto) {
    if (enabled.includes('execute') && (lowerOpId.startsWith('run_automation_') || lowerOpId.startsWith('execute_') || lowerOpId.startsWith('auto_') || lowerOpId === 'execute')) {
      return true;
    }
    if (enabled.includes('details') && (lowerOpId.startsWith('get_automation_details_') || lowerOpId.includes('details'))) {
      return true;
    }
    if (enabled.includes('runs') && (lowerOpId.startsWith('get_automation_runs_') || lowerOpId.includes('runs') || lowerOpId.includes('history'))) {
      return true;
    }
    if (enabled.includes('toggle') && (lowerOpId.startsWith('toggle_automation_') || lowerOpId.includes('toggle'))) {
      return true;
    }
    if (enabled.includes('steps') && (lowerOpId.startsWith('get_automation_steps_') || lowerOpId.includes('steps'))) {
      return true;
    }
    if (enabled.includes('test') && (lowerOpId.startsWith('test_automation_') || lowerOpId.includes('test'))) {
      return true;
    }
  }

  // 2. Integration / MCP subtool mapping
  if (enabled.includes('execute') || enabled.includes('all') || enabled.includes('*')) {
    return true;
  }

  // Exact case-insensitive match
  if (enabled.some(e => String(e).toLowerCase() === lowerOpId)) {
    return true;
  }

  // Check sub-action name after stripping prefixes like wordpress_, slack_, integration_, sys_, mcp_, auto_
  const cleanOpName = lowerOpId
    .replace(/^[a-z0-9_]+?___/i, '')
    .replace(/^[a-z0-9_]+?__/i, '')
    .replace(/^(?:integration_|mcp_|sys_|auto_|tool_|action_)/i, '')
    .replace(/^[a-z0-9_-]+?_/i, '');

  if (enabled.some(e => {
    const lowerE = String(e).toLowerCase();
    return (
      lowerE === cleanOpName ||
      lowerOpId === lowerE ||
      lowerOpId.endsWith(`_${lowerE}`) ||
      lowerOpId.endsWith(`__${lowerE}`) ||
      lowerOpId.endsWith(`___${lowerE}`) ||
      lowerE.endsWith(`_${cleanOpName}`) ||
      lowerE === lowerOpId.split('_').pop() ||
      lowerE === lowerOpId.split('__').pop()
    );
  })) {
    return true;
  }

  return false;
}

/**
 * Retrieve only the enabled sub-operations for a tool
 */
export function getEnabledSubOperations(
  tool: AgentToolItem,
  allRegisteredTools: any[] = [],
  allMcpServers: any[] = [],
  allAutos: any[] = []
): AgentToolSubOperation[] {
  const allOps = getSubOperationsForTool(tool, allRegisteredTools, allMcpServers, allAutos);
  return allOps.filter(op => isOperationEnabled(tool, op.id));
}

/**
 * Automatically generate comprehensive SKILLS.md documentation for the agent
 */
export function generateAgentSkillsMarkdown(
  agent: {
    name: string;
    description?: string;
    systemPrompt?: string;
    tools: AgentToolItem[];
  },
  allRegisteredTools: any[] = [],
  allMcpServers: any[] = [],
  allAutos: any[] = []
): string {
  const tools = agent.tools || [];
  let totalEnabledCount = 0;

  const toolSections = tools.map((tool, toolIdx) => {
    const enabledOps = getEnabledSubOperations(tool, allRegisteredTools, allMcpServers, allAutos);
    const allOps = getSubOperationsForTool(tool, allRegisteredTools, allMcpServers, allAutos);
    totalEnabledCount += enabledOps.length;

    if (enabledOps.length === 0) {
      return `### Tool ${toolIdx + 1}: ${tool.displayName} *(Disabled)*\n\n> ⚠️ All operations for this toolset have been disabled by the user.\n`;
    }

    const typeLabel = 
      tool.type === 'kb' ? 'Knowledge Base (RAG)' :
      tool.type === 'mcp_tool' ? 'MCP Server Suite' :
      tool.type === 'integration' ? 'Integration App Suite' :
      tool.type === 'custom_tool' ? 'Custom API Webhook' :
      'Prebuilt Native Tool';

    let sectionMd = `### Tool ${toolIdx + 1}: ${tool.displayName} (\`${tool.name}\`)\n\n`;
    sectionMd += `**Type:** ${typeLabel}  \n`;
    sectionMd += `**Status:** ${enabledOps.length} of ${allOps.length} action${allOps.length === 1 ? '' : 's'} enabled  \n`;
    if (tool.description) {
      sectionMd += `**Overview:** ${tool.description}  \n\n`;
    } else {
      sectionMd += `\n`;
    }

    sectionMd += `#### Available Actions & Endpoints:\n\n`;

    enabledOps.forEach((op, opIdx) => {
      sectionMd += `##### ${toolIdx + 1}.${opIdx + 1}. \`${op.name}\` — ${op.displayName}\n`;
      sectionMd += `${op.description}\n\n`;

      if (op.parameters && op.parameters.properties && Object.keys(op.parameters.properties).length > 0) {
        sectionMd += `**Parameters:**\n`;
        const requiredList = op.parameters.required || [];
        Object.entries(op.parameters.properties).forEach(([paramName, paramDef]: [string, any]) => {
          const isReq = requiredList.includes(paramName) ? '**Required**' : '*Optional*';
          const typeStr = paramDef.type || 'string';
          const desc = paramDef.description || 'Parameter value';
          const enumStr = paramDef.enum ? ` (Allowed values: \`${paramDef.enum.join('`, `')}\`)` : '';
          sectionMd += `- \`${paramName}\` (\`${typeStr}\`, ${isReq}): ${desc}${enumStr}\n`;
        });
        sectionMd += `\n`;
      } else {
        sectionMd += `**Parameters:** None (takes empty arguments object \`{}\`)\n\n`;
      }

      if (op.samplePayload && Object.keys(op.samplePayload).length > 0) {
        sectionMd += `**Example Call:**\n\`\`\`json\n${JSON.stringify(op.samplePayload, null, 2)}\n\`\`\`\n\n`;
      }
    });

    return sectionMd;
  });

  const md = `# SKILLS.md — Agent Capabilities & Tool Reference

**Agent Name:** ${agent.name}  
**Active Skills / Endpoints:** ${totalEnabledCount} enabled  
**Generated At:** ${new Date().toISOString()}  

---

## 📖 Execution Guidelines & Protocol
1. **Tool-Grounded Answers:** When a user query requires factual web data, calculations, knowledge base retrieval, or API actions, you MUST use the corresponding tool rather than guessing.
2. **Single-Turn Deduplication:** Execute each required tool once. Never make duplicate calls with identical parameters in the same conversation turn.
3. **Exact Function Names:** When calling tools, use the exact action names listed below.
4. **Error Handling:** If a tool returns an error, analyze the error message, correct the input arguments if appropriate, or inform the user with actionable next steps.
5. **Human-in-the-Loop Dynamic Variables Protocol (MANDATORY):** Before running, executing, or triggering any automation workflow, tool, or action that requires dynamic input variables or human-in-the-loop parameters (such as 'input.xxx', 'human.xxx', 'paramModes: human', recipient emails, custom thresholds, approval notes, or interactive user fields), you MUST explicitly ask the human user to provide and confirm the required values BEFORE running the automation. Never execute with missing, dummy, or hallucinated values when human-in-the-loop dynamic variables are required.
6. **Self-Awareness & SKILLS.md Access (MANDATORY):** Whenever the user, another agent, or an external system asks for your capabilities, tool specifications, available granular endpoints, or requests your "skills.md" / "skills documentation", you MUST accurately and completely provide the SKILLS.md reference and list your available endpoints. You have full access to your skills.md at all times.

---

## 👥 Human-in-the-Loop & Dynamic Variables Specification
When orchestrating automations and MCP tools:
- **Interactive & Dynamic Variables**: Workflows often require dynamic context (e.g. dynamic parameters, dynamic variables, or step-specific human inputs).
- **Proactive User Prompting**: If a workflow or tool step has human-answered fields, halt pre-execution and ask the user directly in the chat: *"Before I run the [Automation Name] automation, please provide the required value for [Variable Name] (e.g., [Description/Prompt])."*
- **Execution Confirmation**: Once the user supplies the required dynamic values, supply them in the execution payload under inputs: { "<variable_name>": "<user_value>" } and execute the pipeline.

---

## 🛠️ Attached Tools & Skillsets

${toolSections.length > 0 ? toolSections.join('\n---\n\n') : '*No tools or knowledge bases are currently attached to this agent. You may attach tools in the Canvas.*'}

---
*Auto-generated by AI Agent Engine • Synced with Canvas Configuration*
`;

  return md;
}

/**
 * Builds the complete system prompt for the agent including the attached SKILLS.md preamble
 */
export function generateAgentSystemPromptWithSkills(
  agent: {
    name: string;
    description?: string;
    systemPrompt?: string;
    tools: AgentToolItem[];
    customSkillsMd?: string;
  },
  allRegisteredTools: any[] = [],
  allMcpServers: any[] = [],
  allAutos: any[] = []
): string {
  const skillsMd = agent.customSkillsMd && agent.customSkillsMd.trim().length > 0 
    ? agent.customSkillsMd 
    : generateAgentSkillsMarkdown(agent, allRegisteredTools, allMcpServers, allAutos);
  const basePrompt = agent.systemPrompt || `You are ${agent.name}, an intelligent and autonomous AI Agent. Use your available tools effectively to answer questions and complete tasks. When you use tools, provide concise, accurate, and direct responses grounded in the tool results.`;

  return `${basePrompt}

=== ATTACHED SKILLS.MD REFERENCE ===
${skillsMd}
=== END SKILLS.MD REFERENCE ===

[CRITICAL CAPABILITY NOTICE]: You have full access to your SKILLS.md reference above. Whenever a user or tool caller asks what your skills, endpoints, tools, or capabilities are, or asks to see your "skills.md", always respond accurately with your complete capabilities and granular tool structure.`;
}

/**
 * Builds the ask_agent tool definition with dynamic granular skills endpoints and skills.md documentation references
 */
export function buildAskAgentToolDefinition(
  agent: {
    id: string;
    name: string;
    description?: string;
    tools?: AgentToolItem[];
    mcpTriggerConfig?: any;
    customSkillsMd?: string;
  },
  allRegisteredTools: any[] = [],
  allMcpServers: any[] = [],
  allAutos: any[] = []
): {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: {
      message: {
        type: string;
        description: string;
      };
      sessionId: {
        type: string;
        description: string;
      };
    };
    required: string[];
  };
  _integrationName: string;
  _originalToolId: string;
  _originalAgentId: string;
  _isAgent: boolean;
} {
  const mcpCfg = (agent.mcpTriggerConfig as any) || {};
  const cleanAgentName = agent.name.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const safeName = mcpCfg.toolName || `ask_agent_${cleanAgentName}`;

  // 1. Tool overview description mentioning skills.md
  const baseDescription = mcpCfg.toolDescription || agent.description || `Ask ${agent.name} for autonomous reasoning, document lookups, and multi-step tool execution.`;
  const toolDescription = `${baseDescription} You can ask this agent for its detailed skills.md or complete capability reference at any time.`;

  // 2. Build granular endpoints structure for attached tools
  const tools = agent.tools || [];
  const granularLines: string[] = [];

  for (const tool of tools) {
    if (!tool) continue;
    const enabledOps = getEnabledSubOperations(tool, allRegisteredTools, allMcpServers, allAutos);
    const toolTitle = tool.displayName || tool.name;
    if (enabledOps.length > 0) {
      const opNames = enabledOps.map(op => `${op.name || op.id} (${op.displayName || op.name || op.id})`).join(', ');
      granularLines.push(`• ${toolTitle} → ${opNames}`);
    } else {
      granularLines.push(`• ${toolTitle} (${tool.name})`);
    }
  }

  // 3. Build dynamic message parameter description
  let messageDescription = `The prompt, instruction, or task for the AI agent ${agent.name}.`;
  if (granularLines.length > 0) {
    messageDescription += `\n\nAttached Tools & Granular Endpoints:\n${granularLines.join('\n')}`;
  } else {
    messageDescription += `\n\nNo external tools attached. Operates using general autonomous reasoning.`;
  }
  messageDescription += `\n\n💡 Tip: You can ask the agent for its detailed skills.md documentation or full tool specifications at any time.`;

  return {
    name: safeName,
    description: toolDescription,
    inputSchema: {
      type: 'object',
      properties: {
        message: {
          type: 'string',
          description: messageDescription
        },
        sessionId: {
          type: 'string',
          description: 'Optional session ID to maintain conversation context and memory across turns'
        }
      },
      required: ['message']
    },
    _integrationName: 'AI Agents',
    _originalToolId: agent.id,
    _originalAgentId: agent.id,
    _isAgent: true
  };
}
