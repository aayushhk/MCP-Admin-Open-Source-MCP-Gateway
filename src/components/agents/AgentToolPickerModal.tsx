import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, Wrench, Database, Server, Plus, Check, ArrowRight,
  ExternalLink, Search, Globe, AlertCircle, HelpCircle,
  Zap, Cpu, Sliders, BookOpen, ChevronRight, ChevronDown, Layers, ShieldCheck, Terminal, Variable,
  Network
} from 'lucide-react';
import { AgentToolItem } from '../../types';
import { categorizeToolsList, CategorizedTools } from '../../utils/schemaHelper';
import { SYSTEM_MCP_TOOLS, SystemMcpToolDef } from '../../utils/systemMcpTools';
import { IntegrationModal } from '../ui/Modals/IntegrationModal';
import { AUTOMATION_ACTION_OPTIONS } from '../mcp/McpCanvas';
import { getAuthHeaders } from '../../utils/api';
import { getSubOperationsForTool } from '../../utils/agentSkillsHelper';

interface AgentToolPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddTool: (tool: AgentToolItem) => void;
  onAddTools?: (tools: AgentToolItem[]) => void;
  alreadyAttachedToolIds: string[];
  initialTab?: 'web_search' | 'webhooks' | 'integrations' | 'mcp' | 'mcp_servers' | 'kb' | 'automations';
  onNavigateView: (view: 'tools' | 'knowledge-bases' | 'mcp' | 'vault') => void;
}

export function AgentToolPickerModal({
  isOpen,
  onClose,
  onAddTool,
  onAddTools,
  alreadyAttachedToolIds,
  initialTab = 'web_search',
  onNavigateView
}: AgentToolPickerModalProps) {
  const [activeTab, setActiveTab] = useState<'web_search' | 'webhooks' | 'integrations' | 'mcp' | 'mcp_servers' | 'kb' | 'automations'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [allTools, setAllTools] = useState<any[]>([]);
  const [allServers, setAllServers] = useState<any[]>([]);
  const [allKbs, setAllKbs] = useState<any[]>([]);
  const [allAutomations, setAllAutomations] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [integrationModalOpen, setIntegrationModalOpen] = useState(false);

  // Accordion state
  const [expandedIntegrations, setExpandedIntegrations] = useState<Record<string, boolean>>({});
  const [expandedMcpClients, setExpandedMcpClients] = useState<Record<string, boolean>>({});
  const [expandedMcpServers, setExpandedMcpServers] = useState<Record<string, boolean>>({});
  const [expandedAutomations, setExpandedAutomations] = useState<Record<string, boolean>>({});

  const fetchDependencies = async () => {
    setLoading(true);
    const headers = getAuthHeaders();

    try {
      const [toolsRes, serversRes, kbRes, autoRes] = await Promise.all([
        fetch('/api/tools?includeSubTools=true', { headers }).then(r => r.ok ? r.json() : []).catch(() => []),
        fetch('/api/mcp', { headers }).then(r => r.ok ? r.json() : []).catch(() => []),
        fetch('/api/kb', { headers }).then(r => r.ok ? r.json() : []).catch(() => []),
        fetch('/api/automations', { headers }).then(r => r.ok ? r.json() : []).catch(() => [])
      ]);

      setAllTools(Array.isArray(toolsRes) ? toolsRes : []);
      setAllServers(Array.isArray(serversRes) ? serversRes : []);
      setAllKbs(Array.isArray(kbRes) ? kbRes : []);
      setAllAutomations(Array.isArray(autoRes) ? autoRes : []);
    } catch (e) {
      console.error('Failed to load tool picker dependencies:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchDependencies();
      if (initialTab) {
        setActiveTab(initialTab);
      }
    }
  }, [isOpen, initialTab]);

  const categorized: CategorizedTools = useMemo(() => {
    return categorizeToolsList(allTools, allServers);
  }, [allTools, allServers]);

  const webSearchTools = useMemo(() => {
    return SYSTEM_MCP_TOOLS.filter(t => t.name === 'search_web' || t.name === 'fetch_url');
  }, []);

  if (!isOpen) return null;

  const totalWebSearch = webSearchTools.length;
  const totalIntegrations = Object.keys(categorized.integrations).length;
  const totalMcpClients = Object.keys(categorized.mcpClients).length;
  const totalMcpServers = Object.keys(categorized.mcpServers).length;
  const totalWebhooks = categorized.webhooks.length;
  const totalKb = allKbs.length || categorized.knowledgeBases.length;
  const totalAutomations = allAutomations.length;

  const matchesSearch = (str?: string) => {
    if (!searchQuery) return true;
    if (!str) return false;
    return str.toLowerCase().includes(searchQuery.toLowerCase());
  };

  // Attach single system web search tool
  const handleAttachWebSearchTool = (st: SystemMcpToolDef) => {
    const toolId = `sys_${st.name}`;
    const subOp = {
      id: st.name,
      name: st.name,
      displayName: st.label || st.name,
      description: st.description,
      parameters: st.inputSchema || { type: 'object', properties: {} },
      samplePayload: st.samplePayload
    };

    onAddTool({
      id: toolId,
      type: 'default_system',
      name: st.name,
      displayName: st.label || st.name,
      description: st.description,
      subOperations: [subOp],
      enabledOperations: [subOp.id]
    });
    onClose();
  };

  // Attach full integration app (expands all suite actions)
  const handleAttachIntegrationApp = (group: any) => {
    const actionTools: AgentToolItem[] = group.tools.map((t: any) => {
      const toolId = `action_${t.name}`;
      const subOp = {
        id: t.name,
        name: t.name,
        displayName: t.displayName || t.name,
        description: t.description || `Action ${t.name} from ${group.displayName}`,
        parameters: t.schema?.inputSchema || t.schema || { type: 'object', properties: {} }
      };

      return {
        id: toolId,
        type: 'integration' as const,
        name: t.name,
        displayName: `${group.displayName}: ${t.displayName || t.name}`,
        description: t.description || `Action ${t.name} from ${group.displayName}`,
        config: {
          integrationName: group.displayName,
          actionName: t.name
        },
        subOperations: [subOp],
        enabledOperations: [subOp.id]
      };
    });

    if (onAddTools) {
      onAddTools(actionTools);
    } else {
      actionTools.forEach(tool => onAddTool(tool));
    }
    onClose();
  };

  // Attach single action from integration or MCP client
  const handleAttachSingleAction = (actionTool: any, groupName: string, toolType: 'integration' | 'mcp_client' | 'custom_tool' = 'custom_tool') => {
    const toolId = `action_${actionTool.name}`;
    const subOp = {
      id: actionTool.name,
      name: actionTool.name,
      displayName: actionTool.displayName || actionTool.name,
      description: actionTool.description || `Action from ${groupName}`,
      parameters: actionTool.schema?.inputSchema || actionTool.schema || { type: 'object', properties: {} }
    };

    onAddTool({
      id: toolId,
      type: toolType,
      name: actionTool.name,
      displayName: `${groupName}: ${actionTool.displayName || actionTool.name}`,
      description: actionTool.description || `Action ${actionTool.name} from ${groupName}`,
      config: {
        integrationName: groupName,
        actionName: actionTool.name
      },
      subOperations: [subOp],
      enabledOperations: [subOp.id]
    });
    onClose();
  };

  // Attach MCP Client
  const handleAttachMcpClient = (mcpGroup: any) => {
    const actionTools: AgentToolItem[] = (mcpGroup.tools || []).map((t: any) => {
      const toolId = `mcp_${mcpGroup.id}_${t.name}`;
      const subOp = {
        id: t.name,
        name: t.name,
        displayName: t.displayName || t.name,
        description: t.description || `MCP action ${t.name}`,
        parameters: t.schema?.inputSchema || t.schema || { type: 'object', properties: {} }
      };

      return {
        id: toolId,
        type: 'mcp_client' as const,
        name: t.name,
        displayName: `${mcpGroup.displayName}: ${t.displayName || t.name}`,
        description: t.description || `MCP action ${t.name} from ${mcpGroup.displayName}`,
        mcpServerId: mcpGroup.serverId || mcpGroup.id,
        subOperations: [subOp],
        enabledOperations: [subOp.id]
      };
    });

    if (onAddTools) {
      onAddTools(actionTools);
    } else {
      actionTools.forEach(tool => onAddTool(tool));
    }
    onClose();
  };

  // Attach MCP Server / Gateway
  const handleAttachMcpServer = (mcpGroup: any) => {
    const toolId = `mcp_server_${mcpGroup.id}`;
    const subOps = (mcpGroup.tools || []).map((t: any) => ({
      id: t.name,
      name: t.name,
      displayName: t.displayName || t.name,
      description: t.description || `Server tool ${t.name}`,
      parameters: t.schema?.inputSchema || t.schema || { type: 'object', properties: {} }
    }));

    onAddTool({
      id: toolId,
      type: 'mcp_server',
      name: mcpGroup.name,
      displayName: mcpGroup.displayName || `MCP Server (${mcpGroup.name})`,
      description: mcpGroup.description || `MCP Gateway Server (${subOps.length} tools exposed)`,
      mcpServerId: mcpGroup.serverId || mcpGroup.id,
      subOperations: subOps,
      enabledOperations: subOps.map((o: any) => o.id)
    });
    onClose();
  };

  // Attach Knowledge Base
  const handleAttachKb = (kb: any) => {
    const toolId = `kb_${kb.id || kb.name}`;
    const subOp = {
      id: 'query_kb',
      name: 'query_kb',
      displayName: 'Query Documents',
      description: `Retrieve context from ${kb.name || 'Knowledge Base'}`,
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Semantic search text' }
        },
        required: ['query']
      }
    };

    onAddTool({
      id: toolId,
      type: 'kb',
      name: kb.name,
      displayName: `KB: ${kb.name}`,
      description: kb.description || 'Vector Knowledge Base',
      subOperations: [subOp],
      enabledOperations: [subOp.id]
    });
    onClose();
  };

  // Attach Automation
  const handleAttachAutomation = (auto: any) => {
    const toolId = `automation_${auto.id}`;
    const subOps = getSubOperationsForTool(
      { id: toolId, type: 'automation', name: auto.name, automationId: auto.id, displayName: auto.name },
      [],
      [],
      [auto]
    );

    onAddTool({
      id: toolId,
      type: 'automation',
      name: auto.name,
      displayName: auto.name,
      description: auto.description || `Automated workflow with ${auto.steps?.length || 0} steps`,
      automationId: auto.id,
      allowedActions: ['execute', 'details', 'runs'],
      subOperations: subOps as any,
      enabledOperations: subOps.map(o => o.id)
    });
    onClose();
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
                Attach Tool or Capability
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Connect external integrations, MCP servers, webhooks, search, or automations to empower this agent.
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
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            <button
              type="button"
              onClick={() => setActiveTab('web_search')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'web_search' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Search className="w-3.5 h-3.5 text-sky-400" />
              Web Search ({totalWebSearch})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('integrations')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'integrations' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Integrations ({totalIntegrations})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('mcp')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'mcp' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Network className="w-3.5 h-3.5 text-purple-400" />
              MCP Clients ({totalMcpClients})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('webhooks')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'webhooks' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              Webhooks ({totalWebhooks})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('mcp_servers')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'mcp_servers' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Server className="w-3.5 h-3.5 text-indigo-400" />
              MCP Servers ({totalMcpServers})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('kb')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'kb' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Database className="w-3.5 h-3.5 text-blue-400" />
              Knowledge Bases ({totalKb})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('automations')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'automations' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Cpu className="w-3.5 h-3.5 text-rose-400" />
              Automations ({totalAutomations})
            </button>
          </div>

          {/* Search Box */}
          <div className="relative min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tools..."
              className="w-full pl-9 pr-8 py-1.5 bg-slate-900 border border-slate-700/80 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          
          {/* Web Search Tab */}
          {activeTab === 'web_search' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {webSearchTools.map(st => {
                const isAttached = alreadyAttachedToolIds.includes(`sys_${st.name}`) || alreadyAttachedToolIds.includes(st.name);

                return (
                  <div
                    key={st.name}
                    className={`p-4 rounded-xl border flex items-start justify-between gap-3 transition-all ${
                      isAttached ? 'bg-slate-900/40 border-slate-800 opacity-60' : 'bg-slate-950/60 border-slate-800 hover:border-sky-500/50'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-2.5 rounded-xl bg-sky-500/20 text-sky-400 shrink-0">
                        {st.name === 'search_web' ? <Search className="w-5 h-5" /> : <Globe className="w-5 h-5" />}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-semibold text-white">{st.label}</h4>
                        <span className="text-[10px] font-mono text-sky-400 block mb-1">{st.name}</span>
                        <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">{st.description}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isAttached}
                      onClick={() => handleAttachWebSearchTool(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer ${
                        isAttached ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs'
                      }`}
                    >
                      {isAttached ? 'Attached' : 'Attach'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Integrations Tab */}
          {activeTab === 'integrations' && (
            <div className="space-y-3">
              {Object.values(categorized.integrations).map(group => {
                const isExpanded = expandedIntegrations[group.id] ?? false;
                const allActionsAttached = group.tools.length > 0 && group.tools.every((t: any) =>
                  alreadyAttachedToolIds.includes(`action_${t.name}`) ||
                  alreadyAttachedToolIds.includes(t.name) ||
                  alreadyAttachedToolIds.includes(t.id)
                );
                const isAttached = allActionsAttached || alreadyAttachedToolIds.includes(`integration_${group.id || group.name}`);

                return (
                  <div key={group.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 overflow-hidden">
                    <div className="p-4 flex items-center justify-between gap-3 bg-slate-900/70 border-b border-slate-800/80">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
                          <Zap className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-semibold text-white truncate">{group.displayName}</h4>
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-300">
                              {group.tools.length} Actions
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">{group.description}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isAttached}
                          onClick={() => handleAttachIntegrationApp(group)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            isAttached 
                              ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50' 
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-950/40'
                          }`}
                        >
                          {isAttached ? `Attached (${group.tools.length})` : `+ Attach All (${group.tools.length})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedIntegrations(p => ({ ...p, [group.id]: !p[group.id] }))}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                        >
                          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-2 bg-slate-950/80">
                        {group.tools.map(tool => (
                          <div key={tool.name} className="p-2.5 rounded-xl border border-slate-800 bg-slate-900/40 flex items-center justify-between text-xs">
                            <span className="text-slate-200 font-medium truncate">{tool.displayName || tool.name}</span>
                            <button
                              type="button"
                              onClick={() => handleAttachSingleAction(tool, group.displayName, 'integration')}
                              className="px-2 py-1 rounded-md bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 text-[11px] cursor-pointer"
                            >
                              Attach Single
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* MCP Clients Tab */}
          {activeTab === 'mcp' && (
            <div className="space-y-3">
              {Object.values(categorized.mcpClients).map(group => (
                <div key={group.id} className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-purple-500/20 text-purple-400">
                      <Network className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white">{group.displayName}</h4>
                      <p className="text-xs text-slate-400">{group.tools.length} remote tools</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAttachMcpClient(group)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer"
                  >
                    Attach MCP Client
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Webhooks Tab */}
          {activeTab === 'webhooks' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {categorized.webhooks.map(tool => (
                <div key={tool.id || tool.name} className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 shrink-0">
                      <Globe className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-white truncate">{tool.displayName || tool.name}</h4>
                      <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">{tool.description}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAttachSingleAction(tool, 'Webhook', 'custom_tool')}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium shrink-0 cursor-pointer"
                  >
                    Attach
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* MCP Servers Tab */}
          {activeTab === 'mcp_servers' && (
            <div className="space-y-3">
              {Object.values(categorized.mcpServers).map(group => (
                <div key={group.id} className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400">
                      <Server className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white">{group.displayName}</h4>
                      <p className="text-xs text-slate-400">{group.description}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAttachMcpServer(group)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer"
                  >
                    Attach Server
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Knowledge Bases Tab */}
          {activeTab === 'kb' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {allKbs.map(kb => (
                <div key={kb.id} className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2 rounded-xl bg-blue-500/20 text-blue-400 shrink-0">
                      <Database className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-white truncate">{kb.name}</h4>
                      <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">{kb.description || 'Vector knowledge base'}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAttachKb(kb)}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium shrink-0 cursor-pointer"
                  >
                    Attach KB
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Automations Tab */}
          {activeTab === 'automations' && (
            <div className="space-y-3">
              {allAutomations.map(auto => (
                <div key={auto.id} className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400">
                      <Cpu className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-white">{auto.name}</h4>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          {auto.steps?.length || 0} Steps
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">{auto.description || 'Workflow execution'}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAttachAutomation(auto)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer"
                  >
                    Attach Automation
                  </button>
                </div>
              ))}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-900 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium rounded-xl cursor-pointer"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
}
