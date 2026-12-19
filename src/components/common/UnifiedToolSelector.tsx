import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Globe, Zap, Cpu, BookOpen, ChevronRight, ChevronDown, 
  Search, Check, Sparkles, Layers, Sliders, Code2, 
  FileText, Plus, HelpCircle, CheckCircle2, AlertCircle,
  User, UserCheck, Wand2, RefreshCw, MessageSquare, Braces, Terminal, Trash2
} from 'lucide-react';
import { ToolParamField, extractToolParams, categorizeToolsList } from '../../utils/schemaHelper';
import { IntegrationModal } from '../ui/Modals/IntegrationModal';
import { normalizeMcpConfig, buildMcpServerJson, extractMcpFormFields } from '../../utils/mcpToolHelper';
import { 
  DraggableDataPill, 
  DataPillTree, 
  DroppableInput, 
  DroppableTextarea, 
  parseDataToPillNodes, 
  DataPillNode 
} from '../automations/DraggableDataPills';

interface UnifiedToolSelectorProps {
  selectedToolName?: string;
  selectedServerId?: string;
  allTools: any[];
  allServers?: any[];
  onSelect: (tool: any, params: ToolParamField[]) => void;
  onToolCreated?: () => void;
  className?: string;
  allowWildcard?: boolean;
}

export function UnifiedToolSelector({
  selectedToolName,
  selectedServerId,
  allTools,
  allServers = [],
  onSelect,
  onToolCreated,
  className = '',
  allowWildcard = true
}: UnifiedToolSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'webhooks' | 'integrations' | 'mcp' | 'mcp_servers' | 'kb'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [integrationModalOpen, setIntegrationModalOpen] = useState(false);
  const isSavingRef = useRef(false);
  
  // Expanded sub-menus for integrations, MCP clients, and MCP servers
  const [expandedIntegrations, setExpandedIntegrations] = useState<Record<string, boolean>>({});
  const [expandedMcpClients, setExpandedMcpClients] = useState<Record<string, boolean>>({});
  const [expandedMcpServers, setExpandedMcpServers] = useState<Record<string, boolean>>({});

  const handleConnectIntegration = async (integrationName: string, credentials: any, vaultSecretId?: string) => {
    if (isSavingRef.current) return;
    isSavingRef.current = true;
    try {
      const sanitizedCredentials = { ...credentials };
      if (integrationName === 'MCP Client Tool' && sanitizedCredentials.bearerToken) {
        delete sanitizedCredentials.bearerToken;
      }

      const isMcp = integrationName === 'Custom Connector (MCP)' || 
                    integrationName === 'MCP Client Tool' || 
                    integrationName === 'custom-mcp' ||
                    integrationName === 'Import server.json (MCP)' ||
                    integrationName.includes('server.json') ||
                    Boolean(credentials.url) ||
                    Boolean(credentials.serverJson);
      
      let name = credentials.customName || integrationName;
      let description = `${integrationName} Integration Tool`;
      let schema: any = { type: 'object', properties: {} };
      let config: any = {
        type: isMcp ? 'mcp' : 'activepieces_app',
        integrationName,
        credentials: sanitizedCredentials,
        vaultSecretId,
        isDeployed: true,
        ...(Array.isArray(credentials.discoveredTools) && credentials.discoveredTools.length > 0 ? { discoveredTools: credentials.discoveredTools } : {})
      };

      if (isMcp) {
        schema = { type: 'mcp', properties: {} };
        if (credentials.serverJson) {
          try {
            const normConfig = normalizeMcpConfig(credentials.serverJson);
            config.mcpConfig = normConfig;
            config.serverJson = typeof credentials.serverJson === 'string' ? JSON.parse(credentials.serverJson) : credentials.serverJson;
            const fields = extractMcpFormFields(credentials.serverJson);
            if (!credentials.customName && fields.title) {
              name = fields.title.replace(/[^a-zA-Z0-9_-]/g, '_');
              description = `${fields.title} MCP Server Tools`;
            }
          } catch (e) {
            console.error('Failed to parse server.json', e);
          }
        } else if (credentials.url) {
          const normConfig = normalizeMcpConfig({
            url: credentials.url,
            transportType: credentials.transportType || 'sse',
            bearerToken: credentials.bearerToken
          });
          config.mcpConfig = normConfig;
          config.serverJson = buildMcpServerJson(credentials.customName || 'MCP Client Tool', normConfig);
        }
      }

      const userId = localStorage.getItem('githubUsername') || 'admin';
      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';

      const res = await fetch('/api/tools', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name,
          description,
          schema,
          config
        })
      });

      if (res.ok && onToolCreated) {
        onToolCreated();
      }
      setIntegrationModalOpen(false);
    } catch (err) {
      console.error('Failed to create integration tool from selector:', err);
      setIntegrationModalOpen(false);
    } finally {
      isSavingRef.current = false;
    }
  };

  const categorized = useMemo(() => {
    return categorizeToolsList(allTools, allServers);
  }, [allTools, allServers]);

  // Find currently selected tool
  const currentSelectedTool = useMemo(() => {
    if (!selectedToolName) return null;
    return allTools.find(t => t.name === selectedToolName || t.id === selectedToolName) || {
      name: selectedToolName,
      displayName: selectedToolName.replace(/^[^_]+__/, '').replace(/_/g, ' '),
      serverId: selectedServerId || 'master'
    };
  }, [selectedToolName, selectedServerId, allTools]);

  // Auto-expand integration or MCP server/client containing the selected tool
  useEffect(() => {
    if (selectedToolName) {
      if (selectedToolName.includes('__')) {
        const prefix = selectedToolName.split('__')[0].toLowerCase();
        if (categorized.integrations[prefix]) {
          setExpandedIntegrations(prev => ({ ...prev, [prefix]: true }));
        }
        if (categorized.mcpClients[prefix]) {
          setExpandedMcpClients(prev => ({ ...prev, [prefix]: true }));
        }
        if (categorized.mcpServers[prefix]) {
          setExpandedMcpServers(prev => ({ ...prev, [prefix]: true }));
        }
      }
    }
  }, [selectedToolName, categorized]);

  const handleSelectTool = (tool: any) => {
    const params = extractToolParams(tool);
    onSelect(tool, params);
    setIsOpen(false);
  };

  // Filtered counts
  const totalIntegrations = Object.keys(categorized.integrations).length;
  const totalMcp = Object.keys(categorized.mcpClients).length;
  const totalMcpServers = Object.keys(categorized.mcpServers).length;
  const totalWebhooks = categorized.webhooks.length;
  const totalKb = categorized.knowledgeBases.length;

  // Filter items by search query
  const matchesSearch = (str?: string) => {
    if (!searchQuery) return true;
    if (!str) return false;
    return str.toLowerCase().includes(searchQuery.toLowerCase());
  };

  const getToolIcon = (category?: string) => {
    switch (category) {
      case 'integration':
        return <Zap className="w-4 h-4 text-amber-600" />;
      case 'mcp':
        return <Cpu className="w-4 h-4 text-purple-600" />;
      case 'mcp_server_tool':
        return <Sliders className="w-4 h-4 text-indigo-600" />;
      case 'kb':
        return <BookOpen className="w-4 h-4 text-emerald-600" />;
      default:
        return <Globe className="w-4 h-4 text-cyan-600" />;
    }
  };

  return (
    <div className={`relative ${isOpen ? 'z-[50]' : 'z-10'} ${className}`}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between gap-3 bg-white border border-slate-300 hover:border-slate-400 rounded-xl px-3.5 py-2.5 text-left transition-all shadow-2xs focus:outline-none focus:ring-2 focus:ring-slate-900/10 cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
            {getToolIcon(currentSelectedTool?.category || (selectedToolName?.includes('__') ? 'integration' : selectedToolName?.startsWith('query_kb_') ? 'kb' : 'webhook'))}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {currentSelectedTool ? (currentSelectedTool.displayName || currentSelectedTool.name) : 'Select a tool to execute...'}
            </div>
            {currentSelectedTool && (
              <div className="text-[11px] text-slate-500 font-mono truncate">
                {currentSelectedTool.name}
              </div>
            )}
          </div>
        </div>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Popover Menu */}
      {isOpen && (
        <>
          <div 
            className="fixed inset-0 z-40" 
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute left-0 min-w-full md:min-w-[550px] top-full mt-1.5 z-50 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[480px] animate-in fade-in zoom-in-95 duration-100">
            {/* Header & Search */}
            <div className="p-3 border-b border-slate-100 bg-slate-50/80 space-y-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search webhooks, integrations, MCP client tools..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                    autoFocus
                  />
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIntegrationModalOpen(true);
                  }}
                  title="Add / Connect New Integration App"
                  className="px-2.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 hover:border-slate-400 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 shrink-0 transition-all shadow-xs cursor-pointer active:scale-95"
                >
                  <Plus className="w-4 h-4 text-red-600 font-bold stroke-[2.5]" />
                  <span className="hidden sm:inline text-xs font-bold text-slate-700">Add App</span>
                </button>
              </div>

              {/* Category Filter Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === 'all' 
                      ? 'bg-slate-900 text-white' 
                      : 'bg-white text-slate-600 hover:bg-slate-200/60 border border-slate-200'
                  }`}
                >
                  All ({allTools.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('webhooks')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === 'webhooks' 
                      ? 'bg-cyan-700 text-white' 
                      : 'bg-white text-slate-600 hover:bg-slate-200/60 border border-slate-200'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 text-cyan-600" />
                  Webhooks ({totalWebhooks})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('integrations')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === 'integrations' 
                      ? 'bg-amber-700 text-white' 
                      : 'bg-white text-slate-600 hover:bg-slate-200/60 border border-slate-200'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 text-amber-600" />
                  Integrations ({totalIntegrations})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('mcp')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === 'mcp' 
                      ? 'bg-purple-700 text-white' 
                      : 'bg-white text-slate-600 hover:bg-slate-200/60 border border-slate-200'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5 text-purple-600" />
                  MCP Clients ({totalMcp})
                </button>
                {totalMcpServers > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('mcp_servers')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      activeTab === 'mcp_servers' 
                        ? 'bg-indigo-700 text-white' 
                        : 'bg-white text-slate-600 hover:bg-slate-200/60 border border-slate-200'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5 text-indigo-600" />
                    MCP Servers ({totalMcpServers})
                  </button>
                )}
                {totalKb > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('kb')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      activeTab === 'kb' 
                        ? 'bg-emerald-700 text-white' 
                        : 'bg-white text-slate-600 hover:bg-slate-200/60 border border-slate-200'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                    KB ({totalKb})
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Tool List with Sub-menus */}
            <div className="overflow-y-auto p-2 space-y-3 flex-1 text-xs divide-y divide-slate-100">
              {/* WILDCARD OPTION FOR GOVERNANCE / APPROVAL RULES */}
              {allowWildcard && (activeTab === 'all') && (
                <div className="pb-2">
                  <div
                    onClick={() => handleSelectTool({ name: '*', displayName: '🌐 All Tools (*)', id: '*' })}
                    className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                      selectedToolName === '*' || selectedToolName === 'all'
                        ? 'bg-purple-100 border-purple-300 text-purple-950 font-bold shadow-2xs'
                        : 'bg-purple-50/60 hover:bg-purple-100/70 border-purple-200 text-purple-900'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 text-xs">All Tools (*) — Universal Guardrail</p>
                        <p className="text-[11px] text-slate-500">Applies this security approval rule universally to all tool executions</p>
                      </div>
                    </div>
                    {(selectedToolName === '*' || selectedToolName === 'all') && (
                      <Check className="w-4 h-4 text-purple-700 font-bold shrink-0" />
                    )}
                  </div>
                </div>
              )}
              {/* SECTION 1: INTEGRATIONS (ActivePieces with Sub-Menus) */}
              {(activeTab === 'all' || activeTab === 'integrations') && totalIntegrations > 0 && (
                <div className="pt-2 first:pt-0 space-y-1.5">
                  <div className="flex items-center justify-between px-2 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <span className="flex items-center gap-1.5">
                      <Zap className="w-3 h-3 text-amber-600" />
                      Integrations
                    </span>
                    <span>Click to reveal individual actions</span>
                  </div>

                  <div className="space-y-1">
                    {Object.entries(categorized.integrations).map(([key, group]) => {
                      const isExpanded = expandedIntegrations[key] || searchQuery.length > 0;
                      const hasMatchingTools = group.tools.some(t => matchesSearch(t.name) || matchesSearch(t.displayName) || matchesSearch(t.description));
                      if (searchQuery && !matchesSearch(group.displayName) && !hasMatchingTools) {
                        return null;
                      }

                      return (
                        <div key={key} className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/40">
                          {/* Integration Header Accordion Trigger */}
                          <button
                            type="button"
                            onClick={() => setExpandedIntegrations(prev => ({ ...prev, [key]: !prev[key] }))}
                            className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-amber-50/50 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-6 h-6 rounded-lg bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0 font-bold text-[10px]">
                                {group.displayName.substring(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 truncate">
                                  {group.displayName}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">
                                  {(() => {
                                    const subActions = group.tools.filter(t => !t.isPackOption).length;
                                    const count = subActions > 0 ? subActions : group.tools.length;
                                    return `${count} available action${count === 1 ? '' : 's'}`;
                                  })()}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-medium bg-amber-100/70 text-amber-800 px-1.5 py-0.5 rounded">
                                Sub-menu
                              </span>
                              {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                            </div>
                          </button>

                          {/* Sub-menu: Individual Actions */}
                          {isExpanded && (
                            <div className="p-1.5 bg-white border-t border-slate-200 space-y-1">
                              {group.tools.length === 0 ? (
                                <div className="p-2 text-center text-slate-400 text-[11px]">
                                  No actions configured for {group.displayName}
                                </div>
                              ) : (
                                group.tools.map(actionTool => {
                                  if (searchQuery && !matchesSearch(actionTool.name) && !matchesSearch(actionTool.displayName) && !matchesSearch(actionTool.description)) {
                                    return null;
                                  }
                                  const isSelected = selectedToolName === actionTool.name;
                                  return (
                                    <div
                                      key={actionTool.name}
                                      onClick={() => handleSelectTool(actionTool)}
                                      className={`flex items-start justify-between gap-2 p-2 rounded-lg cursor-pointer transition-colors ${
                                        isSelected 
                                          ? 'bg-amber-50 text-amber-900 border border-amber-200' 
                                          : 'hover:bg-slate-100/80 text-slate-700'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <div className="font-semibold text-xs text-slate-900 flex items-center gap-1.5">
                                          <span>{actionTool.displayName}</span>
                                          <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1 rounded">
                                            {actionTool.actionName || actionTool.name}
                                          </span>
                                        </div>
                                        {actionTool.description && (
                                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                                            {actionTool.description}
                                          </p>
                                        )}
                                      </div>
                                      {isSelected && <Check className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />}
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SECTION 2: MCP CLIENTS (Remote stdio/sse/http servers) */}
              {(activeTab === 'all' || activeTab === 'mcp') && totalMcp > 0 && (
                <div className="pt-2 first:pt-0 space-y-1.5">
                  <div className="flex items-center justify-between px-2 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <span className="flex items-center gap-1.5">
                      <Cpu className="w-3 h-3 text-purple-600" />
                      Connected MCP Clients
                    </span>
                    <span>Click to reveal individual tools</span>
                  </div>

                  <div className="space-y-1">
                    {Object.entries(categorized.mcpClients).map(([key, group]) => {
                      const isExpanded = expandedMcpClients[key] || searchQuery.length > 0;
                      const hasMatchingTools = group.tools.some(t => matchesSearch(t.name) || matchesSearch(t.displayName) || matchesSearch(t.description));
                      if (searchQuery && !matchesSearch(group.displayName) && !hasMatchingTools) {
                        return null;
                      }

                      return (
                        <div key={key} className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/40">
                          {/* MCP Client Accordion Trigger */}
                          <button
                            type="button"
                            onClick={() => setExpandedMcpClients(prev => ({ ...prev, [key]: !prev[key] }))}
                            className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-purple-50/50 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-6 h-6 rounded-lg bg-purple-100 border border-purple-200 flex items-center justify-center text-purple-700 shrink-0 font-bold text-[10px]">
                                <Cpu className="w-3.5 h-3.5" />
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 truncate">
                                  {group.displayName}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">
                                  {group.tools.length} sub-tool{group.tools.length === 1 ? '' : 's'} available
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-medium bg-purple-100/70 text-purple-800 px-1.5 py-0.5 rounded">
                                Sub-menu
                              </span>
                              {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                            </div>
                          </button>

                          {/* Sub-menu: Individual MCP Tools */}
                          {isExpanded && (
                            <div className="p-1.5 bg-white border-t border-slate-200 space-y-1">
                              {group.tools.length === 0 ? (
                                <div className="p-2 text-center text-slate-400 text-[11px]">
                                  No MCP tools discovered on this client
                                </div>
                              ) : (
                                group.tools.map(mcpTool => {
                                  if (searchQuery && !matchesSearch(mcpTool.name) && !matchesSearch(mcpTool.displayName) && !matchesSearch(mcpTool.description)) {
                                    return null;
                                  }
                                  const isSelected = selectedToolName === mcpTool.name;
                                  return (
                                    <div
                                      key={mcpTool.name}
                                      onClick={() => handleSelectTool(mcpTool)}
                                      className={`flex items-start justify-between gap-2 p-2 rounded-lg cursor-pointer transition-colors ${
                                        isSelected 
                                          ? 'bg-purple-50 text-purple-900 border border-purple-200' 
                                          : 'hover:bg-slate-100/80 text-slate-700'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <div className="font-semibold text-xs text-slate-900 flex items-center gap-1.5">
                                          <span>{mcpTool.displayName}</span>
                                          <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1 rounded">
                                            {mcpTool.name}
                                          </span>
                                        </div>
                                        {mcpTool.description && (
                                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                                            {mcpTool.description}
                                          </p>
                                        )}
                                      </div>
                                      {isSelected && <Check className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />}
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SECTION 2B: MCP SERVERS (Custom database MCP server bundles) */}
              {(activeTab === 'all' || activeTab === 'mcp_servers') && totalMcpServers > 0 && (
                <div className="pt-2 first:pt-0 space-y-1.5">
                  <div className="flex items-center justify-between px-2 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <span className="flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-indigo-600" />
                      Custom MCP Servers (Bundles)
                    </span>
                    <span>Click to reveal individual tools</span>
                  </div>

                  <div className="space-y-1">
                    {Object.entries(categorized.mcpServers).map(([key, group]) => {
                      const isExpanded = expandedMcpServers[key] || searchQuery.length > 0;
                      const hasMatchingTools = group.tools.some(t => matchesSearch(t.name) || matchesSearch(t.displayName) || matchesSearch(t.description));
                      if (searchQuery && !matchesSearch(group.displayName) && !hasMatchingTools) {
                        return null;
                      }

                      return (
                        <div key={key} className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/40">
                          {/* MCP Server Accordion Trigger */}
                          <button
                            type="button"
                            onClick={() => setExpandedMcpServers(prev => ({ ...prev, [key]: !prev[key] }))}
                            className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-indigo-50/50 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-6 h-6 rounded-lg bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-700 shrink-0 font-bold text-[10px]">
                                <Sliders className="w-3.5 h-3.5" />
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 truncate">
                                  {group.displayName}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">
                                  {group.tools.length} packaged tool{group.tools.length === 1 ? '' : 's'} available
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-medium bg-indigo-100/70 text-indigo-800 px-1.5 py-0.5 rounded">
                                Sub-menu
                              </span>
                              {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                            </div>
                          </button>

                          {/* Sub-menu: Individual Packaged Tools */}
                          {isExpanded && (
                            <div className="p-1.5 bg-white border-t border-slate-200 space-y-1">
                              {group.tools.length === 0 ? (
                                <div className="p-2 text-center text-slate-400 text-[11px]">
                                  No tools packaged in this server
                                </div>
                              ) : (
                                group.tools.map(mcpTool => {
                                  if (searchQuery && !matchesSearch(mcpTool.name) && !matchesSearch(mcpTool.displayName) && !matchesSearch(mcpTool.description)) {
                                    return null;
                                  }
                                  const isSelected = selectedToolName === mcpTool.name;
                                  return (
                                    <div
                                      key={mcpTool.name}
                                      onClick={() => handleSelectTool(mcpTool)}
                                      className={`flex items-start justify-between gap-2 p-2 rounded-lg cursor-pointer transition-colors ${
                                        isSelected 
                                          ? 'bg-indigo-50 text-indigo-900 border border-indigo-200' 
                                          : 'hover:bg-slate-100/80 text-slate-700'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <div className="font-semibold text-xs text-slate-900 flex items-center gap-1.5">
                                          <span>{mcpTool.displayName}</span>
                                          <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1 rounded">
                                            {mcpTool.name}
                                          </span>
                                        </div>
                                        {mcpTool.description && (
                                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                                            {mcpTool.description}
                                          </p>
                                        )}
                                      </div>
                                      {isSelected && <Check className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />}
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SECTION 3: WEBHOOK TOOLS */}
              {(activeTab === 'all' || activeTab === 'webhooks') && totalWebhooks > 0 && (
                <div className="pt-2 first:pt-0 space-y-1.5">
                  <div className="px-2 text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Globe className="w-3 h-3 text-cyan-600" />
                    Webhook Tools & Custom HTTP APIs
                  </div>

                  <div className="space-y-1">
                    {categorized.webhooks.map(whTool => {
                      if (searchQuery && !matchesSearch(whTool.name) && !matchesSearch(whTool.description)) {
                        return null;
                      }
                      const isSelected = selectedToolName === whTool.name;
                      const method = whTool.schema?.api_schema?.method || 'POST';
                      return (
                        <div
                          key={whTool.name}
                          onClick={() => handleSelectTool(whTool)}
                          className={`flex items-start justify-between gap-2 p-2.5 rounded-xl border transition-colors cursor-pointer ${
                            isSelected 
                              ? 'bg-cyan-50 border-cyan-300 text-cyan-950' 
                              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-100 text-cyan-800 font-mono">
                                {method}
                              </span>
                              <span className="font-semibold text-xs text-slate-900 truncate">
                                {whTool.displayName || whTool.name}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400 truncate">
                                ({whTool.name})
                              </span>
                            </div>
                            {whTool.description && (
                              <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                                {whTool.description}
                              </p>
                            )}
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-cyan-600 shrink-0 mt-0.5" />}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SECTION 4: KNOWLEDGE BASES */}
              {(activeTab === 'all' || activeTab === 'kb') && totalKb > 0 && (
                <div className="pt-2 first:pt-0 space-y-1.5">
                  <div className="px-2 text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <BookOpen className="w-3 h-3 text-emerald-600" />
                    Knowledge Bases (RAG Vector Search)
                  </div>

                  <div className="space-y-1">
                    {categorized.knowledgeBases.map(kbTool => {
                      if (searchQuery && !matchesSearch(kbTool.name) && !matchesSearch(kbTool.description)) {
                        return null;
                      }
                      const isSelected = selectedToolName === kbTool.name;
                      return (
                        <div
                          key={kbTool.name}
                          onClick={() => handleSelectTool(kbTool)}
                          className={`flex items-start justify-between gap-2 p-2.5 rounded-xl border transition-colors cursor-pointer ${
                            isSelected 
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-950' 
                              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                RAG
                              </span>
                              <span className="font-semibold text-xs text-slate-900 truncate">
                                {kbTool.displayName || kbTool.name}
                              </span>
                            </div>
                            {kbTool.description && (
                              <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                                {kbTool.description}
                              </p>
                            )}
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {integrationModalOpen && (
        <IntegrationModal
          isOpen={integrationModalOpen}
          onClose={() => setIntegrationModalOpen(false)}
          onBack={() => setIntegrationModalOpen(false)}
          onConnect={handleConnectIntegration}
        />
      )}
    </div>
  );
}

/**
 * Interactive Parameter Configuration Form:
 * Automatically parses parameter schemas, descriptions, and types,
 * and allows entering/saving parameter values with variable helpers.
 */
export interface AvailableStepOutputInfo {
  id: string;
  name: string;
  stepId?: string;
  stepName?: string;
  output?: any;
}

interface StepParamFormProps {
  tool: any;
  params: Record<string, any>;
  paramModes?: Record<string, 'predefined' | 'ai' | 'human' | 'dynamic'>;
  paramPrompts?: Record<string, string>;
  paramCredentials?: Record<string, string>;
  paramModels?: Record<string, string>;
  paramProviders?: Record<string, string>;
  onChange: (updatedParams: Record<string, any>) => void;
  onModesChange?: (updatedModes: Record<string, 'predefined' | 'ai' | 'human' | 'dynamic'>) => void;
  onPromptsChange?: (updatedPrompts: Record<string, string>) => void;
  onCredentialsChange?: (updatedCredentials: Record<string, string>) => void;
  onModelsChange?: (updatedModels: Record<string, string>) => void;
  onProvidersChange?: (updatedProviders: Record<string, string>) => void;
  onDeleteParam?: (fieldName: string) => void;
  onOpenIntegrationModal?: () => void;
  availableVariables?: { id: string; name: string }[];
  availableStepOutputs?: AvailableStepOutputInfo[];
}

export function StepParamForm({
  tool,
  params = {},
  paramModes = {},
  paramPrompts = {},
  paramCredentials = {},
  paramModels = {},
  paramProviders = {},
  onChange,
  onModesChange,
  onPromptsChange,
  onCredentialsChange,
  onModelsChange,
  onProvidersChange,
  onDeleteParam,
  onOpenIntegrationModal,
  availableVariables = [],
  availableStepOutputs = []
}: StepParamFormProps) {
  const [mode, setMode] = useState<'form' | 'json'>('form');
  const [jsonText, setJsonText] = useState(() => JSON.stringify(params, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [activePillsStepId, setActivePillsStepId] = useState<string | null>(null);
  const [generatingAiField, setGeneratingAiField] = useState<string | null>(null);
  const [deletedParamNames, setDeletedParamNames] = useState<Set<string>>(new Set());

  // New parameter creation state
  const [newParamName, setNewParamName] = useState('');
  const [showAddParam, setShowAddParam] = useState(false);

  // AI Credentials & Models state
  const [aiCredentials, setAiCredentials] = useState<any[]>([]);
  const [modelsMap, setModelsMap] = useState<Record<string, string[]>>({});
  const [loadingModels, setLoadingModels] = useState<Record<string, boolean>>({});
  const [integrationModalOpen, setIntegrationModalOpen] = useState(false);

  const fields = useMemo(() => {
    const extracted = extractToolParams(tool);
    const existingNames = new Set(extracted.map(f => f.name));

    // Gather all parameter names present in params, paramModes, paramPrompts, or paramCredentials
    const customNames = new Set<string>();
    if (params && typeof params === 'object') Object.keys(params).forEach(k => customNames.add(k));
    if (paramModes && typeof paramModes === 'object') Object.keys(paramModes).forEach(k => customNames.add(k));
    if (paramPrompts && typeof paramPrompts === 'object') Object.keys(paramPrompts).forEach(k => customNames.add(k));
    if (paramCredentials && typeof paramCredentials === 'object') Object.keys(paramCredentials).forEach(k => customNames.add(k));
    if (paramModels && typeof paramModels === 'object') Object.keys(paramModels).forEach(k => customNames.add(k));
    if (paramProviders && typeof paramProviders === 'object') Object.keys(paramProviders).forEach(k => customNames.add(k));

    const combined = [...extracted];

    for (const name of customNames) {
      if (name && !existingNames.has(name) && !deletedParamNames.has(name)) {
        combined.push({
          name,
          label: name.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
          type: typeof params[name] === 'number' ? 'number' : typeof params[name] === 'boolean' ? 'boolean' : 'string',
          description: `Custom parameter '${name}'`,
          required: false,
          placeholder: `Enter ${name}...`
        });
        existingNames.add(name);
      }
    }

    return combined.filter(f => !deletedParamNames.has(f.name) || (f.required && extracted.some(e => e.name === f.name)));
  }, [tool, params, paramModes, paramPrompts, paramCredentials, paramModels, paramProviders, deletedParamNames]);

  // Fetch AI Credentials
  const fetchAiCredentials = async () => {
    try {
      const res = await fetch('/api/ai/credentials', {
        headers: {
          
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setAiCredentials(list);
        if (list.length > 0) {
          list.forEach(c => fetchModelsForCredential(c.id));
        }
        return list;
      }
    } catch (e) {
      console.error('Failed to fetch AI credentials:', e);
    }
    return [];
  };

  useEffect(() => {
    fetchAiCredentials();
  }, []);

  // Fetch models for a specific credential
  const fetchModelsForCredential = async (credId: string) => {
    if (!credId) return;
    setLoadingModels(prev => ({ ...prev, [credId]: true }));
    try {
      const res = await fetch(`/api/ai/models?credentialId=${encodeURIComponent(credId)}`, {
        headers: {
          
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.models) && data.models.length > 0) {
          setModelsMap(prev => ({ ...prev, [credId]: data.models }));
        }
      }
    } catch (e) {
      console.error('Failed to fetch AI models for cred:', e);
    } finally {
      setLoadingModels(prev => ({ ...prev, [credId]: false }));
    }
  };

  // Keep JSON text synced when params change externally
  useEffect(() => {
    try {
      setJsonText(JSON.stringify(params || {}, null, 2));
    } catch {}
  }, [params]);

  const handleFieldChange = (fieldName: string, value: any) => {
    const next = { ...(params || {}), [fieldName]: value };
    if (value === '' || value === undefined) {
      delete next[fieldName];
    }
    onChange(next);
  };

  const handleAddCustomParam = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanName = newParamName.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    if (!cleanName) return;
    handleFieldChange(cleanName, '');
    handleModeChange(cleanName, 'predefined');
    setNewParamName('');
    setShowAddParam(false);
  };

  const handleDeleteParam = (fieldName: string) => {
    // Add to local deleted set for immediate UI removal
    setDeletedParamNames(prev => new Set(prev).add(fieldName));

    if (onDeleteParam) {
      onDeleteParam(fieldName);
      return;
    }

    const nextParams = { ...(params || {}) };
    delete nextParams[fieldName];
    onChange(nextParams);

    const nextModes = { ...(paramModes || {}) };
    delete nextModes[fieldName];
    onModesChange?.(nextModes);

    const nextPrompts = { ...(paramPrompts || {}) };
    delete nextPrompts[fieldName];
    onPromptsChange?.(nextPrompts);

    const nextCredentials = { ...(paramCredentials || {}) };
    delete nextCredentials[fieldName];
    onCredentialsChange?.(nextCredentials);

    const nextModels = { ...(paramModels || {}) };
    delete nextModels[fieldName];
    onModelsChange?.(nextModels);

    const nextProviders = { ...(paramProviders || {}) };
    delete nextProviders[fieldName];
    onProvidersChange?.(nextProviders);
  };

  const handleModeChange = (fieldName: string, newMode: 'predefined' | 'ai' | 'human' | 'dynamic') => {
    const nextModes = { ...(paramModes || {}), [fieldName]: newMode };
    if (onModesChange) {
      onModesChange(nextModes);
    }
    // If setting to AI or Human or Dynamic, prefill default prompt or variable template if not already set
    if (!paramPrompts[fieldName] || paramPrompts[fieldName].trim() === '') {
      const fieldDef = fields.find(f => f.name === fieldName);
      const defaultPrompt = newMode === 'ai'
        ? `Generate ${fieldDef?.label || fieldName} based on the automation context and previous outputs`
        : newMode === 'human'
          ? `Please enter the ${fieldDef?.label || fieldName} to proceed:`
          : newMode === 'dynamic'
            ? `Dynamic variable from connected client/trigger for ${fieldDef?.label || fieldName}`
            : '';
      if (defaultPrompt) {
        handlePromptChange(fieldName, defaultPrompt);
      }
    }

    if (newMode === 'dynamic') {
      // If setting to dynamic and value is empty, provide a clean {{input.fieldName}} default
      const currentVal = params[fieldName];
      if (!currentVal || currentVal === '') {
        handleFieldChange(fieldName, `{{input.${fieldName}}}`);
      }
    }

    if (newMode === 'ai') {
      fetchAiCredentials().then(list => {
        const defaultCredId = paramCredentials[fieldName] || list[0]?.id || aiCredentials[0]?.id || '';
        if (defaultCredId) {
          handleCredentialChange(fieldName, defaultCredId);
        }
      });
    }
  };

  const handlePromptChange = (fieldName: string, promptVal: string) => {
    const nextPrompts = { ...(paramPrompts || {}), [fieldName]: promptVal };
    if (onPromptsChange) {
      onPromptsChange(nextPrompts);
    }
  };

  const handleCredentialChange = (fieldName: string, credId: string) => {
    const nextCreds = { ...(paramCredentials || {}), [fieldName]: credId };
    if (onCredentialsChange) {
      onCredentialsChange(nextCreds);
    }
    fetchModelsForCredential(credId);
  };

  const handleModelChange = (fieldName: string, modelName: string) => {
    const nextModels = { ...(paramModels || {}), [fieldName]: modelName };
    if (onModelsChange) {
      onModelsChange(nextModels);
    }
  };

  const handleGenerateAiSample = async (fieldName: string) => {
    const fieldDef = fields.find(f => f.name === fieldName);
    const selectedCredId = paramCredentials[fieldName] || aiCredentials[0]?.id || '';
    const selectedModelName = paramModels[fieldName] || (modelsMap[selectedCredId] ? modelsMap[selectedCredId][0] : 'gpt-4o-mini');

    setGeneratingAiField(fieldName);
    try {
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          credentialId: selectedCredId,
          model: selectedModelName,
          prompt: paramPrompts[fieldName] || `Generate ${fieldDef?.label || fieldName}`,
          fieldName,
          fieldLabel: fieldDef?.label || fieldName,
          fieldType: fieldDef?.type || 'string',
          context: availableStepOutputs.map(s => ({ stepId: s.stepId || s.id, name: s.stepName || s.name, output: s.output }))
        })
      });
      const data = await res.json();
      if (res.ok && data.value !== undefined && data.value !== null && data.value !== '') {
        handleFieldChange(fieldName, typeof data.value === 'object' ? JSON.stringify(data.value, null, 2) : data.value);
      } else {
        const errorMsg = data.error || 'Failed to generate output with AI. Please check your API key.';
        alert(`AI Generation: ${errorMsg}`);
      }
    } catch (e: any) {
      console.error('AI generation sample error:', e);
      alert(`AI Generation Error: ${e?.message || 'Failed to connect to AI generator'}`);
    } finally {
      setGeneratingAiField(null);
    }
  };

  const handleJsonChange = (raw: string) => {
    setJsonText(raw);
    try {
      const parsed = JSON.parse(raw);
      setJsonError(null);
      onChange(parsed);
    } catch (err: any) {
      setJsonError(err.message);
    }
  };

  const insertVariableIntoField = (fieldName: string, varExpr: string) => {
    const currentVal = params[fieldName] || '';
    const exprText = varExpr.startsWith('{{') ? varExpr : `{{${varExpr}}}`;
    const updatedVal = currentVal ? `${currentVal} ${exprText}` : exprText;
    handleFieldChange(fieldName, updatedVal);
  };

  // Steps that have real output data
  const stepsWithOutput = useMemo(() => {
    return availableStepOutputs.filter(s => s.output !== undefined && s.output !== null);
  }, [availableStepOutputs]);

  return (
    <div className="space-y-3">
      {/* Header with Mode Toggle */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sliders className="w-3.5 h-3.5 text-slate-500" />
          <span className="text-xs font-bold text-slate-800">Step Parameters & Arguments</span>
          <span className="text-[11px] text-slate-400 font-normal">
            ({fields.length} detected parameter{fields.length === 1 ? '' : 's'})
          </span>
        </div>

        <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px]">
          <button
            type="button"
            onClick={() => setMode('form')}
            className={`px-2.5 py-0.5 rounded font-medium transition-colors cursor-pointer ${
              mode === 'form' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Form Editor
          </button>
          <button
            type="button"
            onClick={() => setMode('json')}
            className={`px-2.5 py-0.5 rounded font-medium transition-colors cursor-pointer ${
              mode === 'json' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Raw JSON
          </button>
        </div>
      </div>

      {mode === 'json' ? (
        <div className="space-y-1.5">
          <DroppableTextarea
            value={jsonText}
            onValueChange={handleJsonChange}
            rows={5}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
            spellCheck={false}
          />
          {jsonError && (
            <p className="text-[11px] text-rose-600 font-medium">JSON Error: {jsonError}</p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {fields.length === 0 && !showAddParam ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center bg-slate-50/50 space-y-2">
              <p className="text-xs text-slate-600 font-medium">No parameters defined for this tool yet.</p>
              <p className="text-[11px] text-slate-400">
                You can add custom parameters below and select whether they are <strong>Predefined</strong>, <strong>AI Generated</strong>, or <strong>Human Input</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowAddParam(true)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Custom Parameter</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {fields.map(field => {
                const currentMode: 'predefined' | 'ai' | 'human' | 'dynamic' = (paramModes[field.name] as any) || 'predefined';
                const currentPrompt = paramPrompts[field.name] || '';
                const val = params[field.name] !== undefined ? params[field.name] : (field.defaultValue !== undefined ? field.defaultValue : '');
                const isSchemaField = extractToolParams(tool).some(f => f.name === field.name);

                return (
                  <div 
                    key={field.name} 
                    className={`p-3.5 rounded-xl border transition-all space-y-2.5 ${
                      currentMode === 'ai'
                        ? 'bg-indigo-50/30 border-indigo-200/90 shadow-2xs'
                        : currentMode === 'human'
                        ? 'bg-amber-50/30 border-amber-200/90 shadow-2xs'
                        : 'bg-slate-50/70 border-slate-200/80'
                    }`}
                  >
                    {/* Parameter Header with Type, Badges & Mode Switcher */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-xs font-bold text-slate-900">
                          {field.label}
                        </label>
                        <span className="text-[10px] font-mono text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                          {field.name}
                        </span>
                        <span className="text-[10px] font-medium text-slate-500 bg-slate-200/70 px-1.5 py-0.5 rounded">
                          {field.type}
                        </span>

                        {!isSchemaField && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleDeleteParam(field.name);
                            }}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
                            title={`Delete custom parameter '${field.name}'`}
                          >
                            <Trash2 className="w-2.5 h-2.5 text-rose-500" />
                            <span>Delete</span>
                          </button>
                        )}

                        {/* Status / Required Badge */}
                        {field.required ? (
                          currentMode === 'ai' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-100/80 border border-indigo-200 px-1.5 py-0.5 rounded">
                              <Sparkles className="w-2.5 h-2.5" />
                              Required (AI Generated)
                            </span>
                          ) : currentMode === 'human' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-100/80 border border-amber-200 px-1.5 py-0.5 rounded">
                              <UserCheck className="w-2.5 h-2.5" />
                              Required (Human Input)
                            </span>
                          ) : currentMode === 'dynamic' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-cyan-800 bg-cyan-100/80 border border-cyan-200 px-1.5 py-0.5 rounded">
                              <Braces className="w-2.5 h-2.5" />
                              Required (Dynamic Variable)
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                              Required (Predefined)
                            </span>
                          )
                        ) : (
                          currentMode === 'ai' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-indigo-600 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded">
                              <Sparkles className="w-2.5 h-2.5" />
                              Optional (AI)
                            </span>
                          ) : currentMode === 'human' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 bg-amber-50 border border-amber-100 px-1.5 py-0.5 rounded">
                              <User className="w-2.5 h-2.5" />
                              Optional (Human)
                            </span>
                          ) : currentMode === 'dynamic' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-cyan-700 bg-cyan-50 border border-cyan-200 px-1.5 py-0.5 rounded">
                              <Braces className="w-2.5 h-2.5" />
                              Optional (Dynamic)
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                              Optional
                            </span>
                          )
                        )}
                      </div>

                      {/* 4-Mode Selector with Predefined, AI, Human, and Dynamic buttons */}
                      <div className="flex items-center bg-white/90 p-0.5 rounded-lg border border-slate-200 text-[11px] self-start sm:self-auto shrink-0 shadow-2xs">
                        <button
                          type="button"
                          onClick={() => handleModeChange(field.name, 'predefined')}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded font-medium transition-all cursor-pointer ${
                            currentMode === 'predefined'
                              ? 'bg-slate-900 text-white shadow-2xs font-bold'
                              : 'text-slate-500 hover:text-slate-900'
                          }`}
                          title="Predefined: Static input value or fixed data expression"
                        >
                          <Sliders className="w-3 h-3" />
                          <span>Predefined</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleModeChange(field.name, 'ai')}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded font-medium transition-all cursor-pointer ${
                            currentMode === 'ai'
                              ? 'bg-indigo-600 text-white shadow-2xs font-bold'
                              : 'text-indigo-600 hover:bg-indigo-50'
                          }`}
                          title="AI Icon: Tells the connected AI agent that this field needs to be generated by AI"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>AI</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleModeChange(field.name, 'human')}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded font-medium transition-all cursor-pointer ${
                            currentMode === 'human'
                              ? 'bg-amber-600 text-white shadow-2xs font-bold'
                              : 'text-amber-700 hover:bg-amber-50'
                          }`}
                          title="Human Icon: Tells the connected AI agent / automation to ask this input from a human"
                        >
                          <UserCheck className="w-3 h-3" />
                          <span>Human</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleModeChange(field.name, 'dynamic')}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded font-medium transition-all cursor-pointer ${
                            currentMode === 'dynamic'
                              ? 'bg-cyan-600 text-white shadow-2xs font-bold'
                              : 'text-cyan-700 hover:bg-cyan-50'
                          }`}
                          title="Dynamic Variable: Filled dynamically using the connected client payload or webhook"
                        >
                          <Braces className="w-3 h-3" />
                          <span>Dynamic</span>
                        </button>
                      </div>
                    </div>

                    {field.description && (
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        {field.description}
                      </p>
                    )}

                    {/* Mode-Specific Content */}
                    {currentMode === 'ai' ? (
                      /* AI GENERATED MODE */
                      <div className="space-y-3 bg-white border border-indigo-100 rounded-xl p-3 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                            <span>AI Argument Generation</span>
                          </div>
                          <span className="text-[10px] text-indigo-600 font-medium bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                            Autonomous Generation
                          </span>
                        </div>

                        {/* Credential & Model Selector */}
                        {aiCredentials.length === 0 ? (
                          <div className="p-3 bg-rose-50/90 border border-rose-200 rounded-xl space-y-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 font-bold text-xs text-rose-900">
                                <Sparkles className="w-4 h-4 text-rose-600 shrink-0" />
                                <span>No Credentials Found</span>
                              </div>
                              <span className="text-[10px] font-bold text-rose-700 bg-rose-100/80 px-2 py-0.5 rounded-full border border-rose-200">
                                AI Setup Needed
                              </span>
                            </div>
                            <p className="text-[11px] text-rose-800 leading-relaxed">
                              No AI credentials found, add one now? Connect OpenAI, Google Gemini, or Anthropic Claude API key to build AI automations.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setIntegrationModalOpen(true);
                                if (onOpenIntegrationModal) onOpenIntegrationModal();
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 px-3 py-1.5 rounded-lg transition-colors cursor-pointer shadow-2xs"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>+ Add AI Credential Now</span>
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-indigo-50/40 p-2.5 rounded-lg border border-indigo-100/80">
                            {/* AI Credential */}
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block">
                                AI Tool Credential:
                              </label>
                              <select
                                value={paramCredentials[field.name] || aiCredentials[0]?.id || ''}
                                onChange={(e) => handleCredentialChange(field.name, e.target.value)}
                                className="w-full bg-white border border-slate-200 rounded-md px-2 py-1 text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                              >
                                {aiCredentials.map(c => (
                                  <option key={c.id} value={c.id}>
                                    {c.name} ({c.providerLabel})
                                  </option>
                                ))}
                              </select>
                            </div>

                            {/* AI Model */}
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block">
                                Select Model:
                              </label>
                              {(() => {
                                const selectedCred = paramCredentials[field.name] || aiCredentials[0]?.id || '';
                                const modelList = modelsMap[selectedCred] || ['gpt-4o-mini', 'gpt-4o', 'claude-3-5-sonnet-20241022'];
                                const isCurLoading = loadingModels[selectedCred];

                                return (
                                  <select
                                    value={paramModels[field.name] || modelList[0] || ''}
                                    onChange={(e) => handleModelChange(field.name, e.target.value)}
                                    disabled={isCurLoading}
                                    className="w-full bg-white border border-slate-200 rounded-md px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-50"
                                  >
                                    {modelList.map(m => (
                                      <option key={m} value={m}>{m}</option>
                                    ))}
                                  </select>
                                );
                              })()}
                            </div>
                          </div>
                        )}

                        {/* AI Instructions / Prompt */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-700 block">
                            Instruction for AI Generation:
                          </label>
                          <DroppableInput
                            type="text"
                            value={currentPrompt}
                            onValueChange={(v) => handlePromptChange(field.name, v)}
                            placeholder={`e.g. Analyze previous outputs and generate ${field.label}...`}
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          />
                        </div>

                        {/* Optional Fallback / Test Value with AI Generator */}
                        <div className="space-y-1 pt-1">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-medium text-slate-500">
                              Preview / Output Test Value:
                            </label>
                            <button
                              type="button"
                              onClick={() => handleGenerateAiSample(field.name)}
                              disabled={generatingAiField === field.name || aiCredentials.length === 0}
                              className="text-[10px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {generatingAiField === field.name ? (
                                <>
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                  <span>Generating AI Output...</span>
                                </>
                              ) : (
                                <>
                                  <Wand2 className="w-3 h-3" />
                                  <span>✨ Generate Output via AI</span>
                                </>
                              )}
                            </button>
                          </div>
                          <DroppableInput
                            type="text"
                            value={val}
                            onValueChange={(v) => handleFieldChange(field.name, v)}
                            placeholder="Generated parameter value output..."
                            className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 font-mono"
                          />
                        </div>
                      </div>
                    ) : currentMode === 'human' ? (
                      /* HUMAN ANSWERED MODE */
                      <div className="space-y-2.5 bg-white border border-amber-200/80 rounded-xl p-3 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                            <UserCheck className="w-3.5 h-3.5 text-amber-700" />
                            <span>Human in the Loop (Interactive Question)</span>
                          </div>
                          <span className="text-[10px] text-amber-800 font-medium bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                            Popup Prompt
                          </span>
                        </div>

                        {/* Human Question / Prompt */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-700 block">
                            Question / Prompt to ask Human User:
                          </label>
                          <DroppableInput
                            type="text"
                            value={currentPrompt}
                            onValueChange={(v) => handlePromptChange(field.name, v)}
                            placeholder={`e.g. Please enter the ${field.label} to proceed with this action:`}
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                          />
                        </div>

                        {/* Optional Default / Test Value */}
                        <div className="space-y-1 pt-1">
                          <label className="text-[11px] font-medium text-slate-500 block">
                            Test / Default Placeholder Value:
                          </label>
                          <DroppableInput
                            type="text"
                            value={val}
                            onValueChange={(v) => handleFieldChange(field.name, v)}
                            placeholder="Optional default value or sample answer (drag data pills here)..."
                            className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400"
                          />
                        </div>
                      </div>
                    ) : currentMode === 'dynamic' ? (
                      /* DYNAMIC VARIABLE MODE */
                      <div className="space-y-2.5 bg-white border border-cyan-200/80 rounded-xl p-3 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-900">
                            <Braces className="w-3.5 h-3.5 text-cyan-600" />
                            <span>Dynamic Variable (Connected Client / Webhook)</span>
                          </div>
                          <span className="text-[10px] text-cyan-800 font-medium bg-cyan-50 px-2 py-0.5 rounded-full border border-cyan-200 flex items-center gap-1">
                            <Terminal className="w-2.5 h-2.5" />
                            Client Injected
                          </span>
                        </div>

                        <p className="text-[11px] text-cyan-950/80 leading-relaxed">
                          This argument will be dynamically passed at runtime by your connected client, SDK, or incoming webhook payload.
                        </p>

                        {/* Dynamic Variable Expression / Path */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-semibold text-slate-700 block">
                              Dynamic Variable Key or Expression:
                            </label>
                            <span className="text-[10px] font-mono text-cyan-700 bg-cyan-50 px-1.5 py-0.5 rounded border border-cyan-200">
                              e.g. {`{{input.${field.name}}}`}
                            </span>
                          </div>
                          <DroppableInput
                            type="text"
                            value={val || `{{input.${field.name}}}`}
                            onValueChange={(v) => handleFieldChange(field.name, v)}
                            placeholder={`{{input.${field.name}}}`}
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                          />
                        </div>

                        {/* Client Description / Prompt */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-700 block">
                            Client Variable Description / Hint:
                          </label>
                          <DroppableInput
                            type="text"
                            value={currentPrompt}
                            onValueChange={(v) => handlePromptChange(field.name, v)}
                            placeholder={`e.g. Parameter ${field.label} supplied dynamically by connected client`}
                            className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-400"
                          />
                        </div>
                      </div>
                    ) : (
                      /* PREDEFINED MODE */
                      <>
                        {field.type === 'enum' && field.enumOptions ? (
                          <select
                            value={val}
                            onChange={(e) => handleFieldChange(field.name, e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                          >
                            <option value="">-- Choose {field.label} --</option>
                            {field.enumOptions.map(opt => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        ) : field.type === 'boolean' ? (
                          <div className="flex items-center gap-3 pt-1">
                            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700">
                              <input
                                type="checkbox"
                                checked={Boolean(val)}
                                onChange={(e) => handleFieldChange(field.name, e.target.checked)}
                                className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                              />
                              <span>Enable / True</span>
                            </label>
                          </div>
                        ) : field.type === 'object' || field.type === 'array' ? (
                          <DroppableTextarea
                            value={typeof val === 'object' ? JSON.stringify(val, null, 2) : val}
                            onValueChange={(raw) => {
                              try {
                                const parsed = JSON.parse(raw);
                                handleFieldChange(field.name, parsed);
                              } catch {
                                handleFieldChange(field.name, raw);
                              }
                            }}
                            placeholder={field.placeholder || 'Enter value, JSON, or drop data pills here...'}
                            rows={3}
                            className="w-full bg-white border border-slate-300 rounded-lg p-2.5 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                          />
                        ) : (
                          <DroppableInput
                            type={field.type === 'number' ? 'number' : 'text'}
                            value={val}
                            onValueChange={(newVal) => handleFieldChange(field.name, field.type === 'number' && newVal !== '' ? Number(newVal) : newVal)}
                            placeholder={field.placeholder || 'Enter value or drop data pills here...'}
                            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                          />
                        )}

                        {/* Quick Variable Insertion Chips */}
                        <div className="flex items-center gap-1.5 pt-1 overflow-x-auto no-scrollbar">
                          <span className="text-[10px] text-slate-400 shrink-0">Quick Insert:</span>
                          <button
                            type="button"
                            onClick={() => insertVariableIntoField(field.name, `input.${field.name}`)}
                            className="text-[10px] font-mono bg-white border border-slate-200 hover:border-cyan-400 hover:text-cyan-700 px-1.5 py-0.5 rounded text-slate-600 transition-colors shrink-0 cursor-pointer"
                            title="Bind to incoming workflow input"
                          >
                            + {'{{input.' + field.name + '}}'}
                          </button>
                          {availableVariables.map(v => (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => insertVariableIntoField(field.name, `steps.${v.id}.output`)}
                              className="text-[10px] font-mono bg-white border border-slate-200 hover:border-indigo-400 hover:text-indigo-700 px-1.5 py-0.5 rounded text-slate-600 transition-colors shrink-0 cursor-pointer"
                              title={`Output from previous step: ${v.name}`}
                            >
                              + {'{{steps.' + v.id + '.output}}'}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}

              {/* Add Custom Parameter Control Row */}
              {showAddParam ? (
                <form onSubmit={handleAddCustomParam} className="p-3 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-indigo-900">Add New Parameter</label>
                    <button
                      type="button"
                      onClick={() => setShowAddParam(false)}
                      className="text-slate-400 hover:text-slate-600 text-xs font-bold"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newParamName}
                      onChange={(e) => setNewParamName(e.target.value)}
                      placeholder="Parameter name (e.g. prompt, email, query)..."
                      autoFocus
                      className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono"
                    />
                    <button
                      type="submit"
                      disabled={!newParamName.trim()}
                      className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                    >
                      Add Parameter
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAddParam(true)}
                  className="w-full py-2 px-3 border border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-xl text-xs font-semibold text-slate-600 hover:text-indigo-700 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-indigo-600" />
                  <span>+ Add Custom Parameter</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <IntegrationModal
        isOpen={integrationModalOpen}
        initialCategory="All"
        onClose={() => {
          setIntegrationModalOpen(false);
          fetchAiCredentials();
        }}
        onBack={() => setIntegrationModalOpen(false)}
        onConnect={() => {
          setIntegrationModalOpen(false);
          fetchAiCredentials();
        }}
      />
    </div>
  );
}
