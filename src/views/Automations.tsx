import React, { useState, useEffect, useRef } from 'react';
import { 
  Zap, Plus, Play, Clock, Code2, Globe, Sparkles, Search, MoreVertical, 
  Trash2, Edit3, CheckCircle2, AlertCircle, RefreshCw, Layers, Copy,
  ArrowRight, Activity, Calendar, ShieldCheck, Sliders, X, ExternalLink
} from 'lucide-react';
import { Automation } from '../types';
import { AutomationCanvas } from '../components/automations/AutomationCanvas';
import { AutomationRunnerModal } from '../components/automations/AutomationRunnerModal';
import { AutomationHistoryModal } from '../components/automations/AutomationHistoryModal';
import { AISynthesizerModal } from '../components/automations/AISynthesizerModal';
import { WebhookSnippetModal } from '../components/automations/WebhookSnippetModal';
import { PageHeader } from '../components/layout/PageHeader';

interface AutomationsViewProps {
  userId?: string;
  allTools?: any[];
  allServers?: any[];
}

export function Automations({
  userId = 'admin',
  allTools = [],
  allServers = []
}: AutomationsViewProps) {
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeAutomation, setActiveAutomation] = useState<Automation | null>(null);

  // Modals state
  const [runnerAuto, setRunnerAuto] = useState<Automation | null>(null);
  const [isRunnerOpen, setIsRunnerOpen] = useState(false);
  const [bgExecution, setBgExecution] = useState<{
    auto: Automation;
    isRunning: boolean;
    runResult: any | null;
    error: string | null;
  } | null>(null);

  const [historyAuto, setHistoryAuto] = useState<Automation | null>(null);
  const [snippetAuto, setSnippetAuto] = useState<Automation | null>(null);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [autoToDelete, setAutoToDelete] = useState<Automation | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ 
    type: 'success' | 'error'; 
    text: string; 
    automation?: Automation;
    runResult?: any;
  } | null>(null);
  const toastTimeoutRef = useRef<any>(null);

  const showToast = (toast: { 
    type: 'success' | 'error'; 
    text: string; 
    automation?: Automation;
    runResult?: any;
  }) => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    setToastMessage(toast);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 5000);
  };

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  const handleExecuteBackground = async (auto: Automation, inputValues: Record<string, any>) => {
    setBgExecution({ auto, isRunning: true, runResult: null, error: null });
    try {
      const endpoint = auto.id && !auto.id.startsWith('draft_')
        ? `/api/automations/${auto.id}/execute`
        : '/api/automations/test-run';

      const bodyPayload = auto.id && !auto.id.startsWith('draft_')
        ? { inputs: inputValues }
        : { automation: auto, inputPayload: inputValues };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(bodyPayload)
      });

      const data = await res.json();
      if (!res.ok || (data.error && !data.stepResults)) {
        throw new Error(data.error || 'Execution failed');
      }

      setBgExecution({ auto, isRunning: false, runResult: data, error: null });
      showToast({ 
        type: 'success', 
        text: `Live execution of "${auto.name}" completed successfully!`,
        automation: auto,
        runResult: data
      });
      fetchAutomations();
    } catch (err: any) {
      const errMsg = err.message || 'Execution failed';
      setBgExecution({ auto, isRunning: false, runResult: null, error: errMsg });
      showToast({ 
        type: 'error', 
        text: `Execution failed: ${errMsg}`,
        automation: auto
      });
    }
  };

  const getAuthHeaders = () => {
    const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || localStorage.getItem('apiKey') || '';
    let resolvedUserId = userId || '';
    if (!resolvedUserId) {
      try {
        const storedUser = localStorage.getItem('user');
        if (storedUser) {
          const u = JSON.parse(storedUser);
          resolvedUserId = u.id || u.email || u.username || '';
        }
      } catch (_) {}
    }
    if (!resolvedUserId) {
      resolvedUserId = localStorage.getItem('userId') || localStorage.getItem('currentUserId') || '';
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (resolvedUserId) {
      headers['x-user-id'] = resolvedUserId;
    }
    return headers;
  };

  const fetchAutomations = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/automations', {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setAutomations(data);
      }
    } catch (err) {
      console.error('Failed to fetch automations:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const [toolsList, setToolsList] = useState<any[]>(allTools);
  const [serversList, setServersList] = useState<any[]>(allServers);

  const fetchDependencies = async () => {
    try {
      const headers = getAuthHeaders();
      const [toolsRes, serversRes, kbRes] = await Promise.all([
        fetch('/api/tools?includeSubTools=true', { headers }),
        fetch('/api/mcp', { headers }),
        fetch('/api/kb', { headers })
      ]);

      const toolsData = toolsRes.ok ? await toolsRes.json() : [];
      const serversData = serversRes.ok ? await serversRes.json() : [];
      const kbData = kbRes.ok ? await kbRes.json() : [];

      const combinedTools: any[] = [];
      if (Array.isArray(toolsData)) {
        combinedTools.push(...toolsData.map(t => ({ ...t, serverId: t.serverId || 'master' })));
      }
      if (Array.isArray(kbData)) {
        combinedTools.push(...kbData.map(k => ({
          name: `query_${k.id}`,
          description: `Query Knowledge Base: ${k.name} (${k.description || ''})`,
          serverId: 'master'
        })));
      }

      setToolsList(combinedTools);
      if (Array.isArray(serversData)) {
        setServersList(serversData);
      }
    } catch (e) {
      console.error('Failed to load tool dependencies:', e);
    }
  };

  useEffect(() => {
    fetchAutomations();
    fetchDependencies();
  }, [userId]);

  useEffect(() => {
    const handleNav = (e: any) => {
      if (e.detail?.automationId) {
        const targetId = e.detail.automationId;
        const auto = automations.find(a => a.id === targetId);
        if (auto) {
          setActiveAutomation(auto);
        } else {
          fetch(`/api/automations/${targetId}`, { headers: getAuthHeaders() })
            .then(res => res.json())
            .then(data => {
              if (data && data.id) setActiveAutomation(data);
            })
            .catch(() => {});
        }
      }
    };
    window.addEventListener('navigate-view', handleNav);
    return () => window.removeEventListener('navigate-view', handleNav);
  }, [automations, userId]);

  const handleCreateNew = () => {
    const newAuto: Automation = {
      id: `auto_${Date.now().toString(36)}`,
      userId,
      name: 'New Workflow Pipeline',
      description: 'Deterministic multi-step automation without LLM tokens',
      trigger: {
        type: 'manual',
        config: {}
      },
      steps: [
        {
          id: 'step_1',
          name: 'First Tool Action',
          type: 'tool',
          serverId: 'master',
          toolName: allTools[0]?.name || '',
          params: {},
          onError: 'stop'
        }
      ],
      outputTemplate: null,
      status: 'active',
      executionCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    setActiveAutomation(newAuto);
  };

  const handleSaveAutomation = async (updated: Automation) => {
    const isExisting = automations.some(a => a.id === updated.id);
    const method = isExisting ? 'PUT' : 'POST';
    const endpoint = isExisting ? `/api/automations/${updated.id}` : '/api/automations';

    const res = await fetch(endpoint, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders()
      },
      body: JSON.stringify(updated)
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to save automation');
    }

    const saved = await res.json();
    setActiveAutomation(saved);
    fetchAutomations();
  };

  const handleDeleteAutomation = (auto: Automation, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleteError(null);
    setAutoToDelete(auto);
  };

  const confirmDeleteAutomation = async (id: string) => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/automations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete automation pipeline');
      }

      setAutomations(prev => prev.filter(a => a.id !== id));
      if (activeAutomation?.id === id) {
        setActiveAutomation(null);
      }
      const deletedName = autoToDelete?.name || id;
      setAutoToDelete(null);
      setToastMessage({ type: 'success', text: `Automation "${deletedName}" was permanently deleted.` });
      setTimeout(() => setToastMessage(null), 4000);
      fetchAutomations();
    } catch (err: any) {
      console.error('Delete failed:', err);
      setDeleteError(err.message || 'Failed to delete automation pipeline');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDuplicate = async (auto: Automation, e: React.MouseEvent) => {
    e.stopPropagation();
    const duplicated: Automation = {
      ...auto,
      id: `auto_${Date.now().toString(36)}`,
      name: `${auto.name} (Copy)`,
      executionCount: 0,
      lastRunAt: undefined,
      lastRunStatus: undefined
    };
    try {
      await fetch('/api/automations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify(duplicated)
      });
      fetchAutomations();
    } catch (err) {
      console.error('Duplicate failed:', err);
    }
  };

  // Filtered automations
  const filteredAutomations = automations.filter(a => 
    a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (a.description || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  // If viewing a specific automation in canvas mode
  if (activeAutomation) {
    return (
      <div className="w-full h-full flex flex-col flex-1 min-h-0 overflow-hidden">
        <AutomationCanvas
          automation={activeAutomation}
          onSave={handleSaveAutomation}
          onRun={(auto) => {
            setRunnerAuto(auto);
            setIsRunnerOpen(true);
          }}
          onBack={() => {
            setActiveAutomation(null);
            fetchAutomations();
          }}
          allTools={toolsList}
          allServers={serversList}
          onRefreshTools={fetchDependencies}
          userId={userId}
        />
        {runnerAuto && (
          <AutomationRunnerModal
            automation={runnerAuto}
            isOpen={isRunnerOpen}
            onClose={() => setIsRunnerOpen(false)}
            userId={userId}
            onRunFinished={fetchAutomations}
            isRunningExternal={bgExecution?.auto.id === runnerAuto.id ? bgExecution.isRunning : false}
            runResultExternal={bgExecution?.auto.id === runnerAuto.id ? bgExecution.runResult : null}
            errorExternal={bgExecution?.auto.id === runnerAuto.id ? bgExecution.error : null}
            onExecuteExternal={(inputs) => handleExecuteBackground(runnerAuto, inputs)}
          />
        )}
      </div>
    );
  }

  // Calculate metrics
  const totalRuns = automations.reduce((acc, a) => acc + (a.executionCount || 0), 0);
  const activeCount = automations.filter(a => a.status === 'active').length;

  return (
    <div className="w-full h-full flex-1 overflow-y-auto px-6 sm:px-8 py-6 text-slate-900">
      <div className="w-full space-y-6 pb-12">
      {/* Top Header */}
      <PageHeader
        title="Automations"
        description="Build and execute deterministic tool sequences directly via Webhooks, APIs, and Schedules without LLM token latency."
        badge={`${automations.length} Pipelines`}
        actions={
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsAiModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 hover:text-indigo-800 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>Create with AI</span>
            </button>

            <button
              onClick={handleCreateNew}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-2xs transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Automation</span>
            </button>
          </div>
        }
      />

      {/* Metrics Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-100/60 flex items-center justify-center text-indigo-600 shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-500 font-medium">Total Automations</span>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight">{automations.length}</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100/60 flex items-center justify-center text-emerald-600 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-500 font-medium">Active Pipelines</span>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight">{activeCount}</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100/60 flex items-center justify-center text-blue-600 shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-500 font-medium">Total Invocations</span>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight">{totalRuns}</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-100/60 flex items-center justify-center text-amber-600 shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-500 font-medium">LLM Token Savings</span>
            <p className="text-xl font-bold font-mono tabular-nums text-emerald-600 leading-tight">100% Free</p>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search automations by title or description..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/10 focus:border-cyan-600 transition-all"
          />
        </div>

        <button
          onClick={fetchAutomations}
          disabled={isLoading}
          className="p-2 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors shadow-xs cursor-pointer"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Automations List / Grid */}
      {isLoading && automations.length === 0 ? (
        <div className="p-12 text-center text-xs text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-indigo-600" />
          Loading automations...
        </div>
      ) : filteredAutomations.length === 0 ? (
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-12 text-center max-w-lg mx-auto space-y-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 mx-auto shadow-xs">
            <Zap className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">No Automations Created Yet</h3>
            <p className="text-xs text-slate-500 mt-1">
              Create deterministic multi-step workflows that can be triggered by incoming Webhooks, schedules, or directly via API.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={() => setIsAiModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>Generate with AI</span>
            </button>
            <button
              onClick={handleCreateNew}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-2xs transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Blank Pipeline</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredAutomations.map(auto => (
            <div
              key={auto.id}
              onClick={() => setActiveAutomation(auto)}
              className="bg-white hover:bg-slate-50/40 border border-slate-200/90 hover:border-indigo-400/50 rounded-xl p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between cursor-pointer group relative overflow-hidden"
            >
              {/* Card top banner */}
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${auto.status === 'active' ? 'bg-emerald-500 shadow-xs' : 'bg-amber-400'}`}></span>
                    <span className={`text-[11px] font-bold uppercase tracking-wider font-mono ${
                      auto.trigger.type === 'approval' 
                        ? 'text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200' 
                        : auto.trigger.type === 'app_event' 
                          ? 'text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200' 
                          : 'text-slate-500'
                    }`}>
                      {auto.trigger.type === 'approval'
                        ? `🛡️ ${auto.trigger.config?.toolName || 'APPROVAL'}`
                        : auto.trigger.type === 'app_event' 
                          ? `⚡ ${auto.trigger.config?.appName || auto.trigger.config?.app || 'APP EVENT'}`
                          : auto.trigger.type}
                    </span>
                  </div>

                  <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setRunnerAuto(auto);
                        setIsRunnerOpen(true);
                      }}
                      className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors cursor-pointer"
                      title="Execute in Live Mode"
                    >
                      <Zap className="w-3.5 h-3.5 fill-current" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSnippetAuto(auto);
                      }}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                      title="Webhook & API Snippets"
                    >
                      <Globe className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setHistoryAuto(auto);
                      }}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                      title="Execution Logs"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => handleDeleteAutomation(auto, e)}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-1">
                  {auto.name}
                </h3>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2 min-h-[32px]">
                  {auto.description || 'No description provided.'}
                </p>

                {/* Steps Visual Chain */}
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-100 text-indigo-700 font-mono shrink-0">
                      {auto.trigger.type}
                    </span>
                    {auto.steps.slice(0, 3).map((s, idx) => (
                      <React.Fragment key={idx}>
                        <span className="text-slate-300">→</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-mono truncate max-w-[110px] shrink-0">
                          {s.toolName || s.name || `Step ${idx + 1}`}
                        </span>
                      </React.Fragment>
                    ))}
                    {auto.steps.length > 3 && (
                      <>
                        <span className="text-slate-300">→</span>
                        <span className="text-slate-400 font-mono text-[10px]">+{auto.steps.length - 3}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Card Footer */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular-nums">{auto.executionCount || 0} runs</span>
                    {auto.lastRunStatus && (
                      <>
                        <span>•</span>
                        <span className={`font-bold uppercase ${auto.lastRunStatus === 'SUCCESS' || auto.lastRunStatus === 'success' ? 'text-emerald-600' : auto.lastRunStatus === 'SKIPPED' || auto.lastRunStatus === 'skipped' ? 'text-amber-600' : 'text-rose-600'}`}>
                          {auto.lastRunStatus}
                        </span>
                      </>
                    )}
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    {auto.steps.length} step{auto.steps.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1" onClick={e => e.stopPropagation()}>
                  <button
                    onClick={() => setActiveAutomation(auto)}
                    className="py-2 px-3 rounded-lg border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs"
                    title="Open visual flow builder"
                  >
                    <Sliders className="w-3.5 h-3.5 text-slate-500" />
                    <span>Edit Flow</span>
                  </button>

                  <button
                    onClick={() => {
                      setRunnerAuto(auto);
                      setIsRunnerOpen(true);
                    }}
                    className="py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs"
                    title="Execute automation in Live Mode"
                  >
                    <Zap className="w-3.5 h-3.5 fill-current text-indigo-100" />
                    <span>Execute</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Runner Modal */}
      {runnerAuto && (
        <AutomationRunnerModal
          automation={runnerAuto}
          isOpen={isRunnerOpen}
          onClose={() => setIsRunnerOpen(false)}
          userId={userId}
          onRunFinished={fetchAutomations}
          isRunningExternal={bgExecution?.auto.id === runnerAuto.id ? bgExecution.isRunning : false}
          runResultExternal={bgExecution?.auto.id === runnerAuto.id ? bgExecution.runResult : null}
          errorExternal={bgExecution?.auto.id === runnerAuto.id ? bgExecution.error : null}
          onExecuteExternal={(inputs) => handleExecuteBackground(runnerAuto, inputs)}
        />
      )}

      {/* History Modal */}
      {historyAuto && (
        <AutomationHistoryModal
          automation={historyAuto}
          isOpen={!!historyAuto}
          onClose={() => setHistoryAuto(null)}
          userId={userId}
        />
      )}

      {/* Webhook & API Snippet Modal */}
      {snippetAuto && (
        <WebhookSnippetModal
          automation={snippetAuto}
          isOpen={!!snippetAuto}
          onClose={() => setSnippetAuto(null)}
        />
      )}

      {/* AI Synthesizer Modal */}
      <AISynthesizerModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        userId={userId}
        onSynthesized={(synthesizedAuto) => {
          setActiveAutomation(synthesizedAuto as Automation);
        }}
      />

      {/* Delete Confirmation Modal */}
      {autoToDelete && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => {
            if (!isDeleting) {
              setAutoToDelete(null);
              setDeleteError(null);
            }
          }}
        >
          <div 
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200" 
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center border border-rose-100 shrink-0">
                <Trash2 className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Automation</h3>
                <p className="text-xs text-slate-500">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-sm text-slate-600 mb-4 leading-relaxed">
              Are you sure you want to permanently delete <span className="font-semibold text-slate-900">"{autoToDelete.name}"</span>? All associated execution logs and webhook triggers for this pipeline will be removed.
            </p>

            {deleteError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setAutoToDelete(null);
                  setDeleteError(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => confirmDeleteAutomation(autoToDelete.id)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Pipeline
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Background Execution Indicator */}
      {bgExecution && bgExecution.isRunning && !isRunnerOpen && (
        <div className="fixed bottom-6 right-6 z-40 bg-slate-900 border border-slate-700/80 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3.5 animate-in fade-in slide-in-from-bottom-4">
          <div className="relative">
            <RefreshCw className="w-5 h-5 text-cyan-400 animate-spin" />
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-400 rounded-full animate-ping" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white">Live Execution Running</span>
              <span className="text-[10px] bg-cyan-950 text-cyan-300 border border-cyan-800 px-1.5 py-0.2 rounded font-mono font-bold">LIVE</span>
            </div>
            <p className="text-[11px] text-slate-400 truncate max-w-[200px]">
              {bgExecution.auto.name} • Evaluating steps...
            </p>
          </div>
          <button
            onClick={() => {
              setRunnerAuto(bgExecution.auto);
              setIsRunnerOpen(true);
            }}
            className="ml-1 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            View Live
          </button>
        </div>
      )}

      {/* Action Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900/95 backdrop-blur-md text-white text-xs shadow-2xl border border-slate-700/80 animate-in slide-in-from-bottom-4 duration-200 max-w-md">
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          )}

          <div className="flex-1 min-w-0">
            <p className="font-medium text-slate-100 text-xs leading-snug">
              {toastMessage.text}
            </p>
            {toastMessage.automation && (
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (toastMessage.automation) {
                      setHistoryAuto(toastMessage.automation);
                    }
                    setToastMessage(null);
                  }}
                  className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 underline flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Clock className="w-3 h-3" />
                  <span>View Execution Logs</span>
                </button>
                {toastMessage.runResult && (
                  <button
                    type="button"
                    onClick={() => {
                      if (toastMessage.automation) {
                        setRunnerAuto(toastMessage.automation);
                        setIsRunnerOpen(true);
                      }
                      setToastMessage(null);
                    }}
                    className="text-[11px] font-semibold text-slate-400 hover:text-slate-200 flex items-center gap-0.5 transition-colors cursor-pointer"
                  >
                    <span>Inspect Results</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Toast Manual Close Button */}
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer shrink-0 ml-1"
            title="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      </div>
    </div>
  );
}
