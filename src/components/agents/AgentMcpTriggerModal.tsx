import React, { useState, useEffect } from 'react';
import { 
  X, Server, Plus, Check, ArrowRight, ShieldCheck, 
  Terminal, Sparkles, AlertCircle, RefreshCw
} from 'lucide-react';
import { AgentMcpTriggerConfig } from '../../types';

interface AgentMcpTriggerModalProps {
  isOpen: boolean;
  onClose: () => void;
  agentName: string;
  currentConfig?: AgentMcpTriggerConfig;
  onSave: (config: AgentMcpTriggerConfig) => void;
  onNavigateMcpView: () => void;
}

export function AgentMcpTriggerModal({
  isOpen,
  onClose,
  agentName,
  currentConfig,
  onSave,
  onNavigateMcpView
}: AgentMcpTriggerModalProps) {
  const [mode, setMode] = useState<'select' | 'create'>('select');
  const [mcpServers, setMcpServers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingNewServer, setSavingNewServer] = useState(false);

  // Selection state
  const [selectedServerId, setSelectedServerId] = useState<string>(currentConfig?.targetMcpServerId || '');
  const [selectedServerName, setSelectedServerName] = useState<string>(currentConfig?.targetMcpServerName || '');

  // Tool Exposure Settings
  const defaultToolName = `ask_agent_${agentName.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 40)}`;
  const [toolName, setToolName] = useState<string>(currentConfig?.toolName || defaultToolName);
  const [toolDescription, setToolDescription] = useState<string>(
    currentConfig?.toolDescription || `Ask ${agentName} for autonomous reasoning, document lookups, and multi-step tool execution.`
  );

  // New MCP Server Form state
  const [newServerName, setNewServerName] = useState('');
  const [newServerDesc, setNewServerDesc] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const fetchServers = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
      const res = await fetch('/api/mcp', { headers: { 'Authorization': `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setMcpServers(list);
        if (list.length === 0) {
          setMode('create');
        } else if (!selectedServerId && list.length > 0) {
          setSelectedServerId(list[0].id);
          setSelectedServerName(list[0].name);
        }
      }
    } catch (e) {
      console.error('Failed to load MCP servers:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchServers();
      if (currentConfig?.toolName) {
        setToolName(currentConfig.toolName);
      } else {
        setToolName(`ask_agent_${agentName.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 40)}`);
      }
    }
  }, [isOpen, agentName]);

  if (!isOpen) return null;

  const handleCreateNewMcpServer = async () => {
    if (!newServerName.trim()) {
      setErrorMessage('MCP Server title is required');
      return;
    }
    setSavingNewServer(true);
    setErrorMessage('');

    try {
      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
      const payload = {
        name: newServerName.trim(),
        skillDescription: newServerDesc.trim() || `MCP Server hosting autonomous agent ${agentName}`,
        tools: [],
        resources: [],
        prompts: [],
        config: {
          isDeployed: true,
          transport: 'both',
          allowedOrigins: ['*']
        }
      };

      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to create MCP server');
      }

      const created = await res.json();
      setSelectedServerId(created.id);
      setSelectedServerName(created.name);
      setMcpServers((prev) => [created, ...prev]);
      setMode('select');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to create MCP server');
    } finally {
      setSavingNewServer(false);
    }
  };

  const handleConfirm = () => {
    if (!selectedServerId) {
      setErrorMessage('Please choose or create an MCP server to expose this agent');
      return;
    }

    onSave({
      targetMcpServerId: selectedServerId,
      targetMcpServerName: selectedServerName,
      toolName: toolName.trim() || defaultToolName,
      toolDescription: toolDescription.trim() || `Ask ${agentName} for autonomous reasoning and task execution.`,
      autoExpose: true
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl w-full max-w-xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Server className="w-5 h-5 text-violet-600" />
              Configure MCP Server Trigger
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Select an existing MCP server or create a new one to expose <strong className="text-slate-700">{agentName}</strong> as a callable tool.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Mode switch */}
          <div className="flex bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setMode('select')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                mode === 'select'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Select Existing MCP Server ({mcpServers.length})
            </button>
            <button
              onClick={() => setMode('create')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'create'
                  ? 'bg-white text-violet-700 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Create New MCP Server
            </button>
          </div>

          {/* Mode 1: Select Existing */}
          {mode === 'select' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Available MCP Servers in your account:</span>
                <button
                  onClick={fetchServers}
                  className="text-violet-600 hover:text-violet-800 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {mcpServers.length === 0 ? (
                <div className="p-6 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center">
                  <Server className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-medium text-slate-700 mb-1">No MCP Servers Found</p>
                  <p className="text-[11px] text-slate-500 mb-3">Create a new MCP server below to expose this agent.</p>
                  <button
                    onClick={() => setMode('create')}
                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create MCP Server
                  </button>
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {mcpServers.map((srv) => {
                    const isSelected = selectedServerId === srv.id;
                    const toolsCount = Array.isArray(srv.tools) ? srv.tools.length : 0;
                    return (
                      <div
                        key={srv.id}
                        onClick={() => {
                          setSelectedServerId(srv.id);
                          setSelectedServerName(srv.name);
                        }}
                        className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'border-violet-600 bg-violet-50/50 shadow-2xs'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            isSelected ? 'border-violet-600 bg-violet-600' : 'border-slate-300'
                          }`}>
                            {isSelected && <Check className="w-2.5 h-2.5 text-white" />}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-slate-900">{srv.name}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                {toolsCount} tools
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 line-clamp-1">
                              {srv.skillDescription || `MCP endpoint: /api/mcp/${srv.id}/sse`}
                            </p>
                          </div>
                        </div>

                        <span className="text-[10px] font-mono text-slate-400">
                          {srv.id.slice(0, 10)}...
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Mode 2: Create New MCP Server */}
          {mode === 'create' && (
            <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-violet-600" />
                New MCP Server Details
              </h4>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Server Title / Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Autonomous Customer Agent Server"
                  value={newServerName}
                  onChange={(e) => setNewServerName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 placeholder:text-slate-400 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Description / Purpose
                </label>
                <textarea
                  rows={2}
                  placeholder="Briefly describe what capabilities this MCP server exposes to LLMs..."
                  value={newServerDesc}
                  onChange={(e) => setNewServerDesc(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 placeholder:text-slate-400 font-medium"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  disabled={savingNewServer || !newServerName.trim()}
                  onClick={handleCreateNewMcpServer}
                  className="px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  {savingNewServer ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Creating Server...
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Create & Select Server
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Tool Exposure Properties */}
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Terminal className="w-4 h-4 text-slate-600" />
              Exposed Tool Definition
            </h4>

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Tool Identifier (Function Name)
              </label>
              <input
                type="text"
                value={toolName}
                onChange={(e) => setToolName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
                className="w-full px-3 py-1.5 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 placeholder:text-slate-400 font-medium"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                Any LLM connected to this MCP server will invoke this tool name (e.g. Claude Desktop, Cursor, AI Studio).
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Tool Description
              </label>
              <textarea
                rows={2}
                value={toolDescription}
                onChange={(e) => setToolDescription(e.target.value)}
                className="w-full px-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 placeholder:text-slate-400 font-medium"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                Tells the calling model when and why it should invoke this autonomous agent.
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-medium rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            onClick={handleConfirm}
            disabled={!selectedServerId}
            className="px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Save MCP Trigger
          </button>
        </div>
      </div>
    </div>
  );
}
