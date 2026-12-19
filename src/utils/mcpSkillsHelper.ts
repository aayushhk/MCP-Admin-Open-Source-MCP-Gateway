import { SYSTEM_MCP_TOOLS } from './systemMcpTools.ts';
import { categorizeToolsList } from './schemaHelper.ts';

export function generateMcpSkillsMarkdown(
  server: any,
  availableTools: any[] = [],
  availableKBs: any[] = [],
  availableAgents: any[] = [],
  availableAutomations: any[] = []
): string {
  const serverName = server?.name || 'MCP Gateway Server';
  const serverId = server?.id || 'mcp-server';
  const desc = server?.description || server?.skillDescription || 'Enterprise Model Context Protocol Gateway';
  const selectedTools = (server?.tools || []) as string[];
  const isMaster = Boolean(server?.config?.isMasterServer || server?.isMasterServer || server?.id === 'master');
  const enabledSystemTools = (server?.config?.enabledSystemTools || (isMaster ? SYSTEM_MCP_TOOLS.map(t => t.name) : [])) as string[];

  let md = `# SKILLS.md — ${serverName}\n\n`;
  md += `> **Protocol Gateway:** \`${serverId}\`  \n`;
  md += `> **Standard:** Model Context Protocol (MCP) v2024-11-05  \n`;
  md += `> **Status:** ${server?.config?.isDeployed ? 'Live Active Server' : 'Draft Gateway'}  \n\n`;
  md += `## Server Overview\n\n${desc}\n\n`;

  md += `## Active Capabilities & Tools Catalog\n\n`;

  let toolIndex = 1;

  // 1. Master System Tools
  if (isMaster && enabledSystemTools.length > 0) {
    md += `### Suite ${toolIndex++}: System & Governance Master Tools\n\n`;
    md += `Core system governance, dynamic variables, and human-in-the-loop task review endpoints.\n\n`;

    enabledSystemTools.forEach((sysToolName, sIdx) => {
      const toolDef = SYSTEM_MCP_TOOLS.find(t => t.name === sysToolName);
      if (toolDef) {
        md += `#### ${toolDef.label} (\`${toolDef.name}\`)\n`;
        md += `${toolDef.description}\n\n`;
        if (toolDef.inputSchema?.properties && Object.keys(toolDef.inputSchema.properties).length > 0) {
          md += `**Input Schema:**\n`;
          const req = toolDef.inputSchema.required || [];
          Object.entries(toolDef.inputSchema.properties).forEach(([pName, pDef]: [string, any]) => {
            const isReq = req.includes(pName) ? '**Required**' : '*Optional*';
            md += `- \`${pName}\` (\`${pDef.type || 'string'}\`, ${isReq}): ${pDef.description || 'Parameter value'}\n`;
          });
          md += `\n`;
        }
      }
    });
  }

  // 2. Attached Integrations & Custom Tools
  const toolMap = new Map<string, any>();
  availableTools.forEach(t => {
    if (t.id) toolMap.set(t.id, t);
    if (t.name) toolMap.set(t.name, t);
  });

  const selectedToolDefs = selectedTools.map(id => toolMap.get(id) || { id, name: id }).filter(Boolean);

  if (selectedToolDefs.length > 0) {
    md += `### Suite ${toolIndex++}: Connected Integration Endpoints\n\n`;
    selectedToolDefs.forEach(tool => {
      const toolName = tool.displayName || tool.name || tool.id;
      md += `#### \`${tool.name || tool.id}\` — ${toolName}\n`;
      md += `${tool.description || 'Custom endpoint tool action'}\n\n`;
      const schema = tool.schema?.inputSchema || tool.schema || tool.parameters;
      if (schema?.properties && Object.keys(schema.properties).length > 0) {
        md += `**Parameters:**\n`;
        const req = schema.required || [];
        Object.entries(schema.properties).forEach(([pName, pDef]: [string, any]) => {
          const isReq = req.includes(pName) ? '**Required**' : '*Optional*';
          md += `- \`${pName}\` (\`${pDef.type || 'string'}\`, ${isReq}): ${pDef.description || 'Value'}\n`;
        });
        md += `\n`;
      }
    });
  }

  // 3. Automations
  const autoTools = selectedTools.filter(id => id.startsWith('auto_') || id.startsWith('automation_'));
  if (autoTools.length > 0 || (availableAutomations && availableAutomations.length > 0)) {
    const attachedAutos = availableAutomations.filter(a => selectedTools.includes(`auto_${a.id}`) || selectedTools.includes(a.id));
    if (attachedAutos.length > 0) {
      md += `### Suite ${toolIndex++}: Deterministic Automations & Pipelines\n\n`;
      attachedAutos.forEach(auto => {
        md += `#### Automation: ${auto.name} (\`run_automation_${auto.id}\`)\n`;
        md += `${auto.description || `Pipeline with ${auto.steps?.length || 0} configured actions`}\n\n`;
      });
    }
  }

  md += `## Integration & Calling Conventions\n\n`;
  md += `To execute any of these tools from an LLM client or agent:\n\n`;
  md += `\`\`\`json\n`;
  md += `{\n  "jsonrpc": "2.0",\n  "method": "tools/call",\n  "params": {\n    "name": "<tool_name>",\n    "arguments": { ... }\n  },\n  "id": 1\n}\n`;
  md += `\`\`\`\n`;

  return md;
}
