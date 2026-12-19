import React, { useState, useMemo, useEffect } from 'react';
import { 
  X, Search, Wrench, Globe, Database, Cpu, Bot, Zap,
  Check, Plus, CheckSquare, Square, Layers, Server, Code2, 
  AlertCircle, ChevronDown, ChevronRight, CheckCircle2, Sliders, 
  ExternalLink, Network, Sparkles, Filter, ChevronUp, Radio,
  Play, RefreshCw, Key, Shield
} from 'lucide-react';
import { getTypeIcon, getIntegrationIcon } from '../../utils/icons';
import { SYSTEM_MCP_TOOLS, SystemMcpToolDef } from '../../utils/systemMcpTools';

interface McpToolPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableTools: any[];
  availableKBs: any[];
  availableAgents: any[];
  availableAutomations?: any[];
  selectedTools: string[];
  selectedSystemTools?: string[];
  isMasterServer?: boolean;
  initialTab?: 'integrations' | 'mcp' | 'webhook' | 'agents' | 'kb' | 'web_search' | 'automations';
  onToggleTool: (toolId: string) => void;
  onToggleSystemTool?: (toolName: string) => void;
  onSelectAllTools: (toolIds: string[]) => void;
  onDeselectAllTools: (toolIds: string[]) => void;
}

interface ToolGroup {
  id: string;
  name: string;
  displayName: string;
  description?: string;
  type: 'integration' | 'mcp_client' | 'webhook' | 'agent' | 'kb' | 'web_search' | 'automation';
  iconName?: string;
  tools: any[];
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

function formatActionTitle(rawName: string): string {
  if (!rawName) return 'Custom Action';
  let name = rawName;
  if (name.includes('__')) {
    name = name.split('__').slice(1).join(' ');
  }
  return name
    .replace(/^wp_/, 'WordPress ')
    .replace(/^gh_/, 'GitHub ')
    .replace(/^slack_/, 'Slack ')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

function formatGroupName(raw: string): string {
  if (!raw) return 'Integration';
  let clean = normalizeIntegrationKey(raw);
  return clean
    .replace(/^mcp_/i, '')
    .replace(/^MCP_Client_Tool/i, 'MCP Client')
    .replace(/^int_tool_/i, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

export function McpToolPickerModal({
  isOpen,
  onClose,
  availableTools = [],
  availableKBs = [],
  availableAgents = [],
  availableAutomations: initialAutomations = [],
  selectedTools = [],
  selectedSystemTools = [],
  isMasterServer = false,
  initialTab = 'integrations',
  onToggleTool,
  onToggleSystemTool,
  onSelectAllTools,
  onDeselectAllTools
}: McpToolPickerModalProps) {
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'integrations' | 'mcp' | 'webhook' | 'agents' | 'kb' | 'web_search' | 'automations'>(initialTab || 'integrations');
  const [loadedAutomations, setLoadedAutomations] = useState<any[]>(initialAutomations || []);
  
  // Track expanded groups (true = expanded)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  // Reset or initialize state
  useEffect(() => {
    if (isOpen) {
      setSearch('');
      if (initialTab) {
        setActiveTab(initialTab);
      }
      // Fetch automations if not supplied
      if (!initialAutomations || initialAutomations.length === 0) {
        const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
        fetch('/api/automations', { headers: { Authorization: `Bearer ${token}` } })
          .then(r => r.ok ? r.json() : [])
          .then(d => setLoadedAutomations(Array.isArray(d) ? d : []))
          .catch(() => {});
      }
    }
  }, [isOpen, initialTab]);

  // Two specific web search tools
  const webSearchTools = useMemo(() => {
    return [
      {
        name: 'search_web',
        label: 'Multi-Provider Web Search',
        category: 'web_search',
        categoryLabel: 'Web Navigation',
        description: 'Search the live internet across multiple search engines (DuckDuckGo, Bing, SearXNG). Returns clean organic web results with titles, snippets, and source URLs.',
        inputSchema: {
          type: 'object',
          properties: {
            q: { type: 'string', description: 'The search query to look up on the internet.' },
            limit: { type: 'integer', description: 'Maximum number of results to return (default: 10).' }
          },
          required: ['q']
        }
      },
      {
        name: 'fetch_url',
        label: 'Fetch and Extract URL',
        category: 'web_search',
        categoryLabel: 'Web Navigation',
        description: 'Fetches any public URL resource (HTML pages, PDFs, JSON endpoints, raw text) and returns clean, normalized markdown or structured content.',
        inputSchema: {
          type: 'object',
          properties: {
            url: { type: 'string', description: 'The full HTTP/HTTPS URL of the web page or document to fetch.' },
            format: { type: 'string', enum: ['markdown', 'text', 'html', 'json', 'raw', 'metadata'], description: 'Target format of extracted content.' }
          },
          required: ['url']
        }
      }
    ];
  }, []);

  // Group all tools and capabilities cleanly
  const categorizedData = useMemo(() => {
    const rawTools = availableTools || [];
    const rawAgents = availableAgents || [];
    const rawKbs = availableKBs || [];
    const rawAutomations = (loadedAutomations && loadedAutomations.length > 0) ? loadedAutomations : (initialAutomations || []);

    const integrationsMap: Record<string, ToolGroup> = {};
    const mcpClientsMap: Record<string, ToolGroup> = {};
    const standaloneWebhooks: any[] = [];
    const kbTools: any[] = [];

    // Helper to register an integration group
    const getOrCreateIntegrationGroup = (groupId: string, defaultName: string, description?: string): ToolGroup => {
      if (!integrationsMap[groupId]) {
        integrationsMap[groupId] = {
          id: groupId,
          name: defaultName,
          displayName: formatGroupName(defaultName),
          description: description || `Connected actions and endpoints for ${formatGroupName(defaultName)}`,
          type: 'integration',
          iconName: defaultName,
          tools: []
        };
      }
      return integrationsMap[groupId];
    };

    // Helper to register an MCP client group
    const getOrCreateMcpGroup = (groupId: string, defaultName: string, description?: string): ToolGroup => {
      if (!mcpClientsMap[groupId]) {
        mcpClientsMap[groupId] = {
          id: groupId,
          name: defaultName,
          displayName: formatGroupName(defaultName),
          description: description || `Remote MCP protocol endpoints for ${formatGroupName(defaultName)}`,
          type: 'mcp_client',
          iconName: defaultName,
          tools: []
        };
      }
      return mcpClientsMap[groupId];
    };

    // Process all tools
    for (const tool of rawTools) {
      if (!tool) continue;
      const toolId = tool.id || tool.name;
      const config = tool.config || {};
      const toolName = tool.name || '';

      // 1. Knowledge Base tool
      if (toolName.startsWith('query_kb_') || config.type === 'kb' || config.type === 'knowledge-base') {
        kbTools.push(tool);
        continue;
      }

      // 2. Skip legacy system tools (we present the 2 Web Search tools separately)
      if (tool.isSystem || config.isSystem || tool.type === 'system' || config.type === 'system') {
        continue;
      }

      // 3. MCP Client / Subtool
      const isMcpSubtool = config.type === 'mcp_subtool';
      const isMcpParent = config.type === 'mcp' || config.type === 'custom_mcp' || !!config.mcpConfig;
      const isMcpName = toolName.startsWith('mcp_') || toolName.startsWith('MCP_Client_') || (tool.serverId && tool.serverId !== 'master');

      if (isMcpSubtool || isMcpParent || isMcpName) {
        const parentId = config.originalToolId || tool.serverId || (toolName.includes('__') ? toolName.split('__')[0] : toolId);
        const groupName = config.serverName || (toolName.includes('__') ? toolName.split('__')[0] : tool.displayName || toolName);
        const group = getOrCreateMcpGroup(`mcp_${parentId}`, groupName, tool.description);
        
        if (config.type !== 'mcp') {
          group.tools.push({
            ...tool,
            subActionName: toolName.includes('__') ? toolName.split('__').slice(1).join('__') : toolName,
            formattedTitle: tool.displayName || formatActionTitle(toolName)
          });
        }
        continue;
      }

      // 4. ActivePieces / OAuth Integrations - UNIFIED & NORMALIZED
      const isIntegrationSubtool = config.type === 'activepieces_subtool';
      const isIntegrationParent = config.type === 'activepieces_app' || config.type === 'activepieces' || config.type === 'integration';
      const hasIntegrationName = Boolean(config.integrationName);
      const isDunderIntegration = toolName.includes('__');

      if (isIntegrationSubtool || isIntegrationParent || hasIntegrationName || isDunderIntegration) {
        const rawIntName = config.integrationName || (toolName.includes('__') ? toolName.split('__')[0] : toolName);
        const cleanKey = normalizeIntegrationKey(rawIntName);
        const group = getOrCreateIntegrationGroup(`int_${cleanKey}`, cleanKey, tool.description);

        // Don't add parent auth wrapper if specific action subtools exist or if it's just a connection marker
        const isBareParentAuth = (isIntegrationParent || toolName.toLowerCase().includes('oauth2 access token')) && !toolName.includes('__') && !config.actionName;
        if (!isBareParentAuth) {
          if (!group.tools.some(t => (t.id && t.id === tool.id) || (t.name && t.name === tool.name))) {
            group.tools.push({
              ...tool,
              subActionName: config.actionName || (toolName.includes('__') ? toolName.split('__').slice(1).join('__') : toolName),
              formattedTitle: tool.displayName || formatActionTitle(toolName)
            });
          }
        }
        continue;
      }

      // 5. Standalone Webhook / Custom API tool
      standaloneWebhooks.push({
        ...tool,
        formattedTitle: tool.displayName || tool.name || 'Custom Webhook'
      });
    }

    // Process Agents
    const formattedAgents = rawAgents.map(a => ({
      ...a,
      isAgentWrapper: true,
      formattedTitle: a.name || 'Autonomous Agent',
      id: a.id || a.name
    }));

    // Process Knowledge Bases (raw + tool wrapped)
    const formattedKBs = [
      ...rawKbs.map(k => ({
        ...k,
        isKbWrapper: true,
        formattedTitle: k.name || k.title || 'Knowledge Base',
        id: k.id || `kb_${k.name}`
      })),
      ...kbTools.map(k => ({
        ...k,
        isKbWrapper: true,
        formattedTitle: k.displayName || k.name?.replace(/^query_kb_/, 'KB: ') || 'Knowledge Base',
        id: k.id || k.name
      }))
    ];

    const seenKbIds = new Set<string>();
    const uniqueKBs = formattedKBs.filter(k => {
      const id = k.id;
      if (seenKbIds.has(id)) return false;
      seenKbIds.add(id);
      return true;
    });

    // Process Automations as attachable objects
    const formattedAutomations = rawAutomations.map(auto => {
      const cleanName = (auto.name || 'workflow').toLowerCase().replace(/[^a-z0-9_]/g, '_');
      return {
        id: auto.id,
        name: auto.name,
        description: auto.description || `Automated workflow with ${auto.steps?.length || 0} steps`,
        status: auto.status || 'active',
        stepCount: auto.steps?.length || 0,
        tools: [
          {
            id: `auto_${auto.id}__run`,
            toolName: `run_automation_${cleanName}`,
            name: `run_automation_${cleanName}`,
            displayName: `Run ${auto.name}`,
            description: `Execute workflow "${auto.name}" with dynamic input payload`,
            operation: 'run',
            automationId: auto.id
          },
          {
            id: `auto_${auto.id}__status`,
            toolName: `get_automation_status_${cleanName}`,
            name: `get_automation_status_${cleanName}`,
            displayName: `Get Status & Logs: ${auto.name}`,
            description: `Retrieve latest execution logs and status of "${auto.name}"`,
            operation: 'status',
            automationId: auto.id
          }
        ]
      };
    });

    const integrationGroups = Object.values(integrationsMap);
    const mcpClientGroups = Object.values(mcpClientsMap);

    return {
      integrations: integrationGroups,
      mcpClients: mcpClientGroups,
      webhooks: standaloneWebhooks,
      agents: formattedAgents,
      kbs: uniqueKBs,
      automations: formattedAutomations,
      webSearch: webSearchTools,
      
      totalToolCount: 
        integrationGroups.reduce((acc, g) => acc + g.tools.length, 0) +
        mcpClientGroups.reduce((acc, g) => acc + g.tools.length, 0) +
        standaloneWebhooks.length +
        formattedAgents.length +
        uniqueKBs.length +
        formattedAutomations.reduce((acc, a) => acc + a.tools.length, 0) +
        webSearchTools.length
    };
  }, [availableTools, availableAgents, availableKBs, loadedAutomations, initialAutomations, webSearchTools]);

  // Expand all groups automatically if user searches
  useEffect(() => {
    if (search.trim()) {
      const allGroupIds: Record<string, boolean> = {};
      categorizedData.integrations.forEach(g => { allGroupIds[g.id] = true; });
      categorizedData.mcpClients.forEach(g => { allGroupIds[g.id] = true; });
      categorizedData.automations.forEach(a => { allGroupIds[`auto_${a.id}`] = true; });
      setExpandedGroups(allGroupIds);
    }
  }, [search, categorizedData]);

  // Filtered views based on activeTab and search
  const filteredView = useMemo(() => {
    const q = search.toLowerCase().trim();

    const matches = (item: any) => {
      if (!q) return true;
      const name = (item.name || item.displayName || item.formattedTitle || item.title || '').toLowerCase();
      const desc = (item.description || '').toLowerCase();
      const subAction = (item.subActionName || '').toLowerCase();
      const id = (item.id || '').toLowerCase();
      return name.includes(q) || desc.includes(q) || subAction.includes(q) || id.includes(q);
    };

    const filterGroup = (group: ToolGroup): ToolGroup | null => {
      const groupMatches = matches({ name: group.name, displayName: group.displayName, description: group.description });
      const matchingTools = group.tools.filter(t => matches(t) || groupMatches);
      if (matchingTools.length === 0 && !groupMatches) return null;
      return {
        ...group,
        tools: matchingTools.length > 0 ? matchingTools : group.tools
      };
    };

    const integrations = categorizedData.integrations.map(filterGroup).filter(Boolean) as ToolGroup[];
    const mcpClients = categorizedData.mcpClients.map(filterGroup).filter(Boolean) as ToolGroup[];
    const webhooks = categorizedData.webhooks.filter(matches);
    const agents = categorizedData.agents.filter(matches);
    const kbs = categorizedData.kbs.filter(matches);
    const automations = categorizedData.automations.filter(a => matches(a) || a.tools.some((t: any) => matches(t)));
    const webSearch = categorizedData.webSearch.filter(t => !q || t.name.includes(q) || t.label.toLowerCase().includes(q) || t.description.toLowerCase().includes(q));

    // Visible tool IDs for select-all calculation
    const visibleToolIds: string[] = [];
    if (activeTab === 'integrations') {
      integrations.forEach(g => g.tools.forEach(t => visibleToolIds.push(t.id || t.name)));
    }
    if (activeTab === 'mcp') {
      mcpClients.forEach(g => g.tools.forEach(t => visibleToolIds.push(t.id || t.name)));
    }
    if (activeTab === 'webhook') {
      webhooks.forEach(t => visibleToolIds.push(t.id || t.name));
    }
    if (activeTab === 'agents') {
      agents.forEach(t => visibleToolIds.push(t.id || t.name));
    }
    if (activeTab === 'kb') {
      kbs.forEach(t => visibleToolIds.push(t.id || t.name));
    }
    if (activeTab === 'automations') {
      automations.forEach(a => a.tools.forEach((t: any) => visibleToolIds.push(t.id)));
    }
    if (activeTab === 'web_search') {
      webSearch.forEach(t => visibleToolIds.push(t.name));
    }

    const hasAnyContent = (
      integrations.length > 0 ||
      mcpClients.length > 0 ||
      webhooks.length > 0 ||
      agents.length > 0 ||
      kbs.length > 0 ||
      automations.length > 0 ||
      webSearch.length > 0
    );

    return {
      integrations,
      mcpClients,
      webhooks,
      agents,
      kbs,
      automations,
      webSearch,
      visibleToolIds,
      hasAnyContent
    };
  }, [search, activeTab, categorizedData]);

  if (!isOpen) return null;

  const totalSelectedCount = selectedTools.length;

  const toggleGroupExpansion = (groupId: string) => {
    setExpandedGroups(prev => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  const expandAllGroups = () => {
    const next: Record<string, boolean> = {};
    categorizedData.integrations.forEach(g => { next[g.id] = true; });
    categorizedData.mcpClients.forEach(g => { next[g.id] = true; });
    categorizedData.automations.forEach(a => { next[`auto_${a.id}`] = true; });
    setExpandedGroups(next);
  };

  const collapseAllGroups = () => {
    setExpandedGroups({});
  };

  const handleAttachEntireGroup = (group: ToolGroup) => {
    const groupToolIds = group.tools.map(t => t.id || t.name);
    onSelectAllTools(groupToolIds);
  };

  const handleDeselectEntireGroup = (group: ToolGroup) => {
    const groupToolIds = group.tools.map(t => t.id || t.name);
    onDeselectAllTools(groupToolIds);
  };

  const handleAttachAutomation = (auto: any) => {
    const toolIds = [auto.id, `auto_${auto.id}`, ...auto.tools.map((t: any) => t.id)];
    onSelectAllTools(toolIds);
  };

  const handleDeselectAutomation = (auto: any) => {
    const toolIds = [auto.id, `auto_${auto.id}`, ...auto.tools.map((t: any) => t.id)];
    onDeselectAllTools(toolIds);
  };

  const isAutomationSelected = (auto: any) => {
    return selectedTools.includes(auto.id) || selectedTools.includes(`auto_${auto.id}`) || auto.tools.some((t: any) => selectedTools.includes(t.id));
  };

  // Helper to render an integration or MCP client group card
  const renderGroupCard = (group: ToolGroup) => {
    const isExpanded = expandedGroups[group.id] ?? false;
    const groupToolIds = group.tools.map(t => t.id || t.name);
    const selectedInGroup = groupToolIds.filter(id => selectedTools.includes(id));
    const allSelected = groupToolIds.length > 0 && selectedInGroup.length === groupToolIds.length;
    const partiallySelected = selectedInGroup.length > 0 && !allSelected;

    return (
      <div 
        key={group.id} 
        className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
          allSelected 
            ? 'bg-slate-900/90 border-indigo-500/50 shadow-lg shadow-indigo-950/30 ring-1 ring-indigo-500/30'
            : partiallySelected
              ? 'bg-slate-900/80 border-slate-700 ring-1 ring-indigo-500/20'
              : 'bg-slate-950/60 border-slate-800/90 hover:border-slate-700'
        }`}
      >
        {/* Group Header */}
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/70 border-b border-slate-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-800/90 border border-slate-700 flex items-center justify-center shrink-0 shadow-xs">
              {group.type === 'mcp_client' ? (
                <Network className="w-5 h-5 text-purple-400" />
              ) : (
                <Zap className="w-5 h-5 text-amber-400" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-semibold text-white truncate">
                  {group.displayName}
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700">
                  {group.tools.length} {group.tools.length === 1 ? 'Action' : 'Actions'}
                </span>
                {allSelected && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                    <Check className="w-3 h-3" /> All Attached
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                {group.description}
              </p>
            </div>
          </div>

          {/* Action buttons on group */}
          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            {allSelected ? (
              <button
                type="button"
                onClick={() => handleDeselectEntireGroup(group)}
                className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-medium transition-colors cursor-pointer"
              >
                Deselect All ({group.tools.length})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleAttachEntireGroup(group)}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Attach All ({group.tools.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => toggleGroupExpansion(group.id)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
              title={isExpanded ? "Collapse actions" : "Expand actions"}
            >
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Collapsible Action Sub-Tools */}
        {isExpanded && (
          <div className="p-3.5 bg-slate-950/70 divide-y divide-slate-900 space-y-1">
            <div className="text-[11px] font-medium text-slate-400 px-2 py-1 flex items-center justify-between">
              <span>Individual Available Endpoints</span>
              <span className="text-slate-500 font-mono">{selectedInGroup.length} of {group.tools.length} active</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1.5">
              {group.tools.map(tool => {
                const toolKey = tool.id || tool.name;
                const isSelected = selectedTools.includes(toolKey) || selectedTools.includes(tool.id) || selectedTools.includes(tool.name);

                return (
                  <div
                    key={toolKey}
                    onClick={() => onToggleTool(toolKey)}
                    className={`p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                      isSelected 
                        ? 'bg-indigo-950/40 border-indigo-500/40 text-white' 
                        : 'bg-slate-900/40 border-slate-800/80 hover:border-slate-700 hover:bg-slate-900/80 text-slate-300'
                    }`}
                  >
                    <div className="pt-0.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}} // Handled by parent div
                        className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 bg-slate-950 cursor-pointer"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-medium text-white truncate">
                          {tool.formattedTitle || tool.displayName || tool.name}
                        </span>
                        {tool.method && (
                          <span className="text-[9px] uppercase font-mono px-1 rounded bg-slate-800 text-slate-400">
                            {tool.method}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-1 leading-relaxed mt-0.5">
                        {tool.description || `Execute ${tool.name}`}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                Attach Capabilities & Endpoints
                <span className="px-2 py-0.5 rounded-full text-xs font-normal bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {totalSelectedCount} Selected
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Select tools, integrations, agents, knowledge bases, web search, or automations to expose via this MCP server.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 7 Category Tabs & Search Bar */}
        <div className="p-4 border-b border-slate-800/80 bg-slate-950/50 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Scrollable Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            <button
              type="button"
              onClick={() => setActiveTab('integrations')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'integrations' 
                  ? 'bg-indigo-600 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Integrations ({categorizedData.integrations.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('mcp')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'mcp' 
                  ? 'bg-indigo-600 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Network className="w-3.5 h-3.5 text-purple-400" />
              MCP Clients ({categorizedData.mcpClients.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('automations')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'automations' 
                  ? 'bg-indigo-600 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Cpu className="w-3.5 h-3.5 text-rose-400" />
              Automations ({categorizedData.automations.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('kb')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'kb' 
                  ? 'bg-indigo-600 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Database className="w-3.5 h-3.5 text-blue-400" />
              Knowledge Bases ({categorizedData.kbs.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('agents')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'agents' 
                  ? 'bg-indigo-600 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Bot className="w-3.5 h-3.5 text-emerald-400" />
              Agents ({categorizedData.agents.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('web_search')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'web_search' 
                  ? 'bg-indigo-600 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Search className="w-3.5 h-3.5 text-sky-400" />
              Web Search ({categorizedData.webSearch.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('webhook')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'webhook' 
                  ? 'bg-indigo-600 text-white shadow-xs' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              Webhooks ({categorizedData.webhooks.length})
            </button>
          </div>

          {/* Search Box */}
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actions, tools, webhooks..."
              className="w-full pl-9 pr-8 py-1.5 bg-slate-900 border border-slate-700/80 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Global Select All / Expand Bar */}
        <div className="px-5 py-2.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectAllTools(filteredView.visibleToolIds)}
              className="text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              Select All Visible ({filteredView.visibleToolIds.length})
            </button>
            <span className="text-slate-700">•</span>
            <button
              type="button"
              onClick={() => onDeselectAllTools(filteredView.visibleToolIds)}
              className="text-slate-400 hover:text-slate-300 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              Deselect All Visible
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={expandAllGroups}
              className="text-slate-400 hover:text-white text-[11px] transition-colors cursor-pointer"
            >
              Expand All
            </button>
            <span className="text-slate-700">•</span>
            <button
              type="button"
              onClick={collapseAllGroups}
              className="text-slate-400 hover:text-white text-[11px] transition-colors cursor-pointer"
            >
              Collapse All
            </button>
          </div>
        </div>

        {/* Modal Body / Items List */}
        <div className="p-5 overflow-y-auto flex-1 space-y-6">

          {/* Zero results message */}
          {!filteredView.hasAnyContent && (
            <div className="py-16 text-center">
              <AlertCircle className="w-10 h-10 text-slate-600 mx-auto mb-3" />
              <h4 className="text-sm font-semibold text-white">No matching capabilities found</h4>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                No tools or endpoints match "{search}". Try searching for another service or action name.
              </p>
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="mt-3 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-medium cursor-pointer"
                >
                  Clear Search Filter
                </button>
              )}
            </div>
          )}

          {/* Section: Web Search (Web Search tools) */}
          {activeTab === 'web_search' && filteredView.webSearch.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-sky-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Web Search & Retrieval Tools ({filteredView.webSearch.length})
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredView.webSearch.map(tool => {
                  const isSelected = selectedTools.includes(tool.name);

                  return (
                    <div
                      key={tool.name}
                      onClick={() => onToggleTool(tool.name)}
                      className={`p-4 rounded-xl border flex items-start justify-between gap-3 cursor-pointer transition-all ${
                        isSelected 
                          ? 'bg-sky-950/40 border-sky-500/50 text-white ring-1 ring-sky-500/20' 
                          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="p-2 rounded-xl bg-sky-500/20 text-sky-400 shrink-0">
                          {tool.name === 'search_web' ? <Search className="w-5 h-5" /> : <Globe className="w-5 h-5" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h5 className="text-sm font-semibold text-white truncate">{tool.label}</h5>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">
                              {tool.name}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed line-clamp-2">
                            {tool.description}
                          </p>
                        </div>
                      </div>

                      <div className="pt-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          className="rounded border-slate-700 text-sky-600 focus:ring-sky-500 bg-slate-950 cursor-pointer"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section: Automations Workflows */}
          {activeTab === 'automations' && filteredView.automations.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-rose-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Automation Workflows ({filteredView.automations.length})
                </h4>
              </div>

              <div className="space-y-3">
                {filteredView.automations.map(auto => {
                  const isAutoSelected = isAutomationSelected(auto);
                  const isExpanded = expandedGroups[`auto_${auto.id}`] ?? false;

                  return (
                    <div
                      key={auto.id}
                      className={`rounded-2xl border transition-all overflow-hidden ${
                        isAutoSelected
                          ? 'bg-slate-900/90 border-rose-500/50 shadow-lg ring-1 ring-rose-500/30'
                          : 'bg-slate-950/60 border-slate-800/90 hover:border-slate-700'
                      }`}
                    >
                      <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/70 border-b border-slate-800/80">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center shrink-0">
                            <Cpu className="w-5 h-5" />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-semibold text-white truncate">
                                {auto.name}
                              </h4>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700">
                                {auto.stepCount} Steps
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                auto.status === 'active' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                              }`}>
                                {auto.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                              {auto.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          {isAutoSelected ? (
                            <button
                              type="button"
                              onClick={() => handleDeselectAutomation(auto)}
                              className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-medium cursor-pointer"
                            >
                              Deselect Automation
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAttachAutomation(auto)}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium shadow-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Attach Automation
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => toggleGroupExpansion(`auto_${auto.id}`)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                          >
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* Expandable Operations for this automation */}
                      {isExpanded && (
                        <div className="p-3.5 bg-slate-950/70 divide-y divide-slate-900 space-y-1">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1.5">
                            {auto.tools.map((t: any) => {
                              const isSelected = selectedTools.includes(t.id) || selectedTools.includes(t.toolName) || selectedTools.includes(auto.id);
                              return (
                                <div
                                  key={t.id}
                                  onClick={() => onToggleTool(t.id)}
                                  className={`p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                                    isSelected 
                                      ? 'bg-rose-950/40 border-rose-500/40 text-white' 
                                      : 'bg-slate-900/40 border-slate-800/80 hover:border-slate-700 text-slate-300'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => {}}
                                    className="mt-0.5 rounded border-slate-700 text-rose-600 focus:ring-rose-500 bg-slate-950 cursor-pointer"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <span className="text-xs font-medium text-white truncate block">
                                      {t.displayName}
                                    </span>
                                    <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                                      {t.description}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section: ActivePieces Integrations */}
          {activeTab === 'integrations' && filteredView.integrations.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Connected Integrations ({filteredView.integrations.length})
                </h4>
              </div>

              <div className="space-y-3">
                {filteredView.integrations.map(renderGroupCard)}
              </div>
            </div>
          )}

          {/* Section: MCP Clients */}
          {activeTab === 'mcp' && filteredView.mcpClients.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Network className="w-4 h-4 text-purple-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Remote MCP Clients ({filteredView.mcpClients.length})
                </h4>
              </div>

              <div className="space-y-3">
                {filteredView.mcpClients.map(renderGroupCard)}
              </div>
            </div>
          )}

          {/* Section: Webhooks */}
          {activeTab === 'webhook' && filteredView.webhooks.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-cyan-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Custom HTTP APIs & Webhooks ({filteredView.webhooks.length})
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredView.webhooks.map(tool => {
                  const isSelected = selectedTools.includes(tool.id) || selectedTools.includes(tool.name);
                  return (
                    <div
                      key={tool.id || tool.name}
                      onClick={() => onToggleTool(tool.id || tool.name)}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-3 cursor-pointer transition-all ${
                        isSelected 
                          ? 'bg-cyan-950/40 border-cyan-500/50 text-white ring-1 ring-cyan-500/20' 
                          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 shrink-0">
                          <Globe className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h5 className="text-xs font-semibold text-white truncate">{tool.displayName || tool.name}</h5>
                          <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                            {tool.description || 'Custom Webhook action'}
                          </p>
                        </div>
                      </div>

                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="mt-1 rounded border-slate-700 text-cyan-600 focus:ring-cyan-500 bg-slate-950 cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section: Agents */}
          {activeTab === 'agents' && filteredView.agents.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-emerald-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Autonomous Sub-Agents ({filteredView.agents.length})
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredView.agents.map(agent => {
                  const isSelected = selectedTools.includes(agent.id) || selectedTools.includes(`agent_${agent.id}`);
                  return (
                    <div
                      key={agent.id}
                      onClick={() => onToggleTool(`agent_${agent.id}`)}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-3 cursor-pointer transition-all ${
                        isSelected 
                          ? 'bg-emerald-950/40 border-emerald-500/50 text-white ring-1 ring-emerald-500/20' 
                          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 shrink-0">
                          <Bot className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h5 className="text-xs font-semibold text-white truncate">{agent.name}</h5>
                          <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                            {agent.description || 'Autonomous Agent'}
                          </p>
                        </div>
                      </div>

                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="mt-1 rounded border-slate-700 text-emerald-600 focus:ring-emerald-500 bg-slate-950 cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section: Knowledge Bases */}
          {activeTab === 'kb' && filteredView.kbs.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-blue-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Knowledge Bases ({filteredView.kbs.length})
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredView.kbs.map(kb => {
                  const kbKey = kb.id || (kb.name ? `query_kb_${kb.name}` : '');
                  const isSelected = selectedTools.includes(kbKey) || selectedTools.includes(kb.id);
                  return (
                    <div
                      key={kbKey}
                      onClick={() => onToggleTool(kbKey)}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-3 cursor-pointer transition-all ${
                        isSelected 
                          ? 'bg-blue-950/40 border-blue-500/50 text-white ring-1 ring-blue-500/20' 
                          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 shrink-0">
                          <Database className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h5 className="text-xs font-semibold text-white truncate">{kb.formattedTitle || kb.name}</h5>
                          <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                            {kb.description || 'Semantic document search'}
                          </p>
                        </div>
                      </div>

                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="mt-1 rounded border-slate-700 text-blue-600 focus:ring-blue-500 bg-slate-950 cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-900 flex items-center justify-between">
          <div className="text-xs text-slate-400">
            <span className="font-semibold text-white">{totalSelectedCount}</span> items currently selected
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Done & Save Selection
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
