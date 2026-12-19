import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, Settings, Server, Key, Zap, FileText, Check, Shield, Globe, Terminal, Sparkles,
  CheckSquare, Square, Search, ChevronDown, ChevronUp, Layers, HelpCircle, Bot, Cpu, Database
} from 'lucide-react';
import { SYSTEM_MCP_TOOLS, SYSTEM_MCP_CATEGORIES, SystemMcpToolDef } from '../../utils/systemMcpTools';

interface McpSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  server: any;
  apiKeys: any[];
  onSaveConfig: (updatedFields: {
    name: string;
    skillDescription: string;
    isMasterServer: boolean;
    systemMcpEnabled: boolean;
    enabledSystemTools: string[];
    selectedApiKeyHash: string;
    preferredTransport: 'sse' | 'http';
  }) => void;
}

export function McpSettingsModal({
  isOpen,
  onClose,
  server,
  apiKeys,
  onSaveConfig
}: McpSettingsModalProps) {
  const [name, setName] = useState(server?.name || '');
  const [skillDescription, setSkillDescription] = useState(server?.skillDescription || '');
  const [isMasterServer, setIsMasterServer] = useState<boolean>(
    Boolean(server?.config?.isMasterServer || server?.config?.systemMcpEnabled || server?.isMasterServer || server?.id === 'master')
  );
  const [enabledSystemTools, setEnabledSystemTools] = useState<string[]>(
    Array.isArray(server?.config?.enabledSystemTools) && server?.config?.enabledSystemTools.length > 0
      ? server.config.enabledSystemTools
      : SYSTEM_MCP_TOOLS.map(t => t.name)
  );
  const [selectedApiKeyHash, setSelectedApiKeyHash] = useState<string>(
    server?.config?.selectedApiKeyHash || (apiKeys?.length > 0 ? apiKeys[0].keyHash : '')
  );
  const [preferredTransport, setPreferredTransport] = useState<'sse' | 'http'>(
    server?.config?.preferredTransport || 'sse'
  );

  // Master Tools Selector states inside Settings
  const [masterToolSearch, setMasterToolSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [expandedSchemas, setExpandedSchemas] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (server) {
      setName(server.name || '');
      setSkillDescription(server.skillDescription || '');
      const isMaster = Boolean(server.config?.isMasterServer || server.config?.systemMcpEnabled || server.isMasterServer || server.id === 'master');
      setIsMasterServer(isMaster);
      setEnabledSystemTools(
        Array.isArray(server.config?.enabledSystemTools) && server.config.enabledSystemTools.length > 0
          ? server.config.enabledSystemTools
          : SYSTEM_MCP_TOOLS.map(t => t.name)
      );
      setSelectedApiKeyHash(server.config?.selectedApiKeyHash || (apiKeys?.length > 0 ? apiKeys[0].keyHash : ''));
      setPreferredTransport(server.config?.preferredTransport || 'sse');
    }
  }, [server, isOpen, apiKeys]);

  const filteredMasterTools = useMemo(() => {
    const q = masterToolSearch.toLowerCase().trim();
    return SYSTEM_MCP_TOOLS.filter(t => {
      const matchCat = selectedCategory === 'all' || t.category === selectedCategory;
      const matchQuery = !q || 
        t.name.toLowerCase().includes(q) || 
        t.label.toLowerCase().includes(q) || 
        t.description.toLowerCase().includes(q) || 
        t.categoryLabel.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [masterToolSearch, selectedCategory]);

  const handleToggleSystemTool = (toolName: string) => {
    setEnabledSystemTools(prev => {
      if (prev.includes(toolName)) {
        return prev.filter(t => t !== toolName);
      } else {
        return [...prev, toolName];
      }
    });
  };

  const handleSelectAllMasterTools = () => {
    setEnabledSystemTools(SYSTEM_MCP_TOOLS.map(t => t.name));
  };

  const handleDeselectAllMasterTools = () => {
    setEnabledSystemTools([]);
  };

  const toggleSchema = (toolName: string) => {
    setExpandedSchemas(prev => ({
      ...prev,
      [toolName]: !prev[toolName]
    }));
  };

  if (!isOpen) return null;

  const presets = [
    {
      title: 'DevOps & Cloud Ops',
      prompt: '# DevOps MCP Server\nThis server exposes infrastructure management tools, container controls, and cloud provisioning APIs. Use these capabilities to inspect cluster states, trigger builds, and review logs.'
    },
    {
      title: 'Data & Knowledge Analysis',
      prompt: '# Data Analysis MCP Server\nProvides semantic retrieval and structured query tools across connected databases and knowledge bases. Ground all analytical responses in returned data points.'
    },
    {
      title: 'Autonomous System Orchestrator',
      prompt: '# Master System Gateway\nUniversal bridge allowing orchestration of automated pipelines, dynamic environment variables, team approvals, and sub-agent dispatch.'
    }
  ];

  const handleSave = () => {
    onSaveConfig({
      name,
      skillDescription,
      isMasterServer,
      systemMcpEnabled: isMasterServer,
      enabledSystemTools: isMasterServer ? enabledSystemTools : [],
      selectedApiKeyHash,
      preferredTransport
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div 
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <span>MCP Server Settings</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Configure server identity, authentication, LLM routing skills, and transport protocols.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
          {/* Server Name */}
          <div className="space-y-1.5">
            <label className="font-bold uppercase tracking-wider text-slate-300">Server Bundle Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Production Operations MCP Server"
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          {/* Master Server Switch & Master Tools Selector */}
          <div className="p-4 bg-indigo-950/30 border border-indigo-500/30 rounded-2xl space-y-4">
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="mcp-master-gateway"
                checked={isMasterServer}
                onChange={(e) => {
                  const val = e.target.checked;
                  setIsMasterServer(val);
                  if (val && enabledSystemTools.length === 0) {
                    setEnabledSystemTools(SYSTEM_MCP_TOOLS.map(t => t.name));
                  }
                }}
                className="mt-0.5 w-4 h-4 text-indigo-600 rounded border-slate-700 bg-slate-900 focus:ring-indigo-500 cursor-pointer"
              />
              <label htmlFor="mcp-master-gateway" className="space-y-1 cursor-pointer select-none flex-1">
                <div className="font-bold text-slate-100 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-indigo-400" />
                    Enable Master System Gateway (Master MCP)
                  </span>
                  {isMasterServer && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono">
                      {enabledSystemTools.length} / {SYSTEM_MCP_TOOLS.length} Master Tools Active
                    </span>
                  )}
                </div>
                <p className="text-slate-400 leading-relaxed text-[11px]">
                  Exposes internal platform governance, dynamic variables, zero-token workflow automations, and system management tools directly within this server bundle.
                </p>
              </label>
            </div>

            {/* Master Tools Selector panel when enabled */}
            {isMasterServer && (
              <div className="pt-3 border-t border-indigo-500/20 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-indigo-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Master Tools Selector
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAllMasterTools}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-[10px] font-semibold border border-indigo-500/30 flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <CheckSquare className="w-3 h-3" />
                      Select All ({SYSTEM_MCP_TOOLS.length})
                    </button>
                    <button
                      type="button"
                      onClick={handleDeselectAllMasterTools}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 text-[10px] font-medium border border-slate-700 flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Square className="w-3 h-3" />
                      Deselect All
                    </button>
                  </div>
                </div>

                {/* Category Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      selectedCategory === 'all'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                    }`}
                  >
                    All Tools ({SYSTEM_MCP_TOOLS.length})
                  </button>
                  {SYSTEM_MCP_CATEGORIES.map(cat => {
                    const count = SYSTEM_MCP_TOOLS.filter(t => t.category === cat.id).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          selectedCategory === cat.id
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                        }`}
                      >
                        {cat.label} ({count})
                      </button>
                    );
                  })}
                </div>

                {/* Master Tool Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={masterToolSearch}
                    onChange={(e) => setMasterToolSearch(e.target.value)}
                    placeholder="Search master tools by name, action or category..."
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-950/80 border border-slate-800 rounded-xl text-[11px] text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  {masterToolSearch && (
                    <button
                      type="button"
                      onClick={() => setMasterToolSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Master Tools List */}
                <div className="max-h-60 overflow-y-auto space-y-2 pr-1 divide-y divide-slate-800/40">
                  {filteredMasterTools.map(tool => {
                    const isEnabled = enabledSystemTools.includes(tool.name);
                    const isSchemaOpen = expandedSchemas[tool.name] ?? false;

                    return (
                      <div
                        key={tool.name}
                        className={`pt-2 p-2.5 rounded-xl border transition-all ${
                          isEnabled
                            ? 'bg-indigo-950/20 border-indigo-500/30'
                            : 'bg-slate-950/40 border-slate-800/80 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div
                            onClick={() => handleToggleSystemTool(tool.name)}
                            className="flex items-start gap-2.5 flex-1 cursor-pointer select-none"
                          >
                            <input
                              type="checkbox"
                              checked={isEnabled}
                              onChange={() => {}}
                              className="mt-0.5 rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 bg-slate-900 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-slate-200 text-xs">{tool.label}</span>
                                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-indigo-300 border border-slate-700">
                                  {tool.name}
                                </span>
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-900 text-slate-400 border border-slate-800">
                                  {tool.categoryLabel}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-relaxed line-clamp-2">
                                {tool.description}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleSchema(tool.name)}
                            className="p-1 rounded-md text-slate-500 hover:text-slate-300 hover:bg-slate-800/60 transition-colors"
                            title="Inspect tool parameters schema"
                          >
                            {isSchemaOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        {/* Collapsible Schema */}
                        {isSchemaOpen && (
                          <div className="mt-2.5 p-2 bg-slate-950 rounded-lg border border-slate-800 font-mono text-[10px] text-slate-300 overflow-x-auto max-h-36">
                            <div className="text-[9px] text-slate-500 mb-1 font-sans uppercase font-bold">Input Schema:</div>
                            <pre className="text-indigo-300/90 whitespace-pre-wrap">
                              {JSON.stringify(tool.inputSchema, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {filteredMasterTools.length === 0 && (
                    <div className="py-6 text-center text-slate-500 text-xs">
                      No master tools found matching your filter.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* API Key Selection */}
          <div className="space-y-1.5">
            <label className="font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Key className="w-3.5 h-3.5 text-amber-400" />
              Authentication API Key
            </label>
            <select
              value={selectedApiKeyHash}
              onChange={(e) => setSelectedApiKeyHash(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {apiKeys.map(k => (
                <option key={k.keyHash || k.id} value={k.keyHash}>
                  {k.name} ({k.keyHash?.substring(0, 10)}...)
                </option>
              ))}
              {apiKeys.length === 0 && (
                <option value="">No custom API keys found (using default session auth)</option>
              )}
            </select>
          </div>

          {/* Transport Protocol Mode */}
          <div className="space-y-1.5">
            <label className="font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              Default Transport Endpoint
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div
                onClick={() => setPreferredTransport('sse')}
                className={`p-3 rounded-xl border cursor-pointer transition-all ${
                  preferredTransport === 'sse'
                    ? 'bg-indigo-950/40 border-indigo-500/60 ring-1 ring-indigo-500/30'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="font-bold text-slate-100 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                  Server-Sent Events (SSE)
                </div>
                <div className="text-[11px] text-slate-400 mt-1 font-mono">/api/mcp/:id/sse</div>
              </div>

              <div
                onClick={() => setPreferredTransport('http')}
                className={`p-3 rounded-xl border cursor-pointer transition-all ${
                  preferredTransport === 'http'
                    ? 'bg-indigo-950/40 border-indigo-500/60 ring-1 ring-indigo-500/30'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="font-bold text-slate-100 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-cyan-400" />
                  Streamable HTTP / POST
                </div>
                <div className="text-[11px] text-slate-400 mt-1 font-mono">/api/mcp/:id/http</div>
              </div>
            </div>
          </div>

          {/* Skill Instructions (Markdown) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-indigo-400" />
                Skill Instructions (Markdown System Prompt)
              </label>
              <span className="text-[10px] text-slate-500 font-mono">Retrieved via get_skill_md</span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {presets.map(p => (
                <button
                  key={p.title}
                  type="button"
                  onClick={() => setSkillDescription(p.prompt)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-300 text-[10px] font-semibold border border-slate-700 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  {p.title}
                </button>
              ))}
            </div>

            <textarea
              value={skillDescription}
              onChange={(e) => setSkillDescription(e.target.value)}
              placeholder="# MCP Server Instructions&#10;Describe system context and tool routing instructions for connected LLM clients..."
              className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 min-h-[140px] leading-relaxed"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-md transition-colors cursor-pointer"
          >
            Apply Settings
          </button>
        </div>
      </div>
    </div>
  );
}
