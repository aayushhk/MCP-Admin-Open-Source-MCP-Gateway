import React, { useEffect, useState, useMemo } from 'react';
import { Card, CardContent } from '../components/ui/Card';
import { 
  Search, FileJson, Clock, Server, Key, Terminal, X, RefreshCw, 
  CheckCircle2, XCircle, Copy, Check, Zap, Layers, CheckSquare, Square,
  ArrowRight, Sparkles, Filter, ChevronDown, ChevronRight, Play, Eye
} from 'lucide-react';
import { SaveLogAutomationModal } from '../components/automations/SaveLogAutomationModal';
import { SmartJsonViewer } from '../components/common/SmartJsonViewer';
import { PageHeader } from '../components/layout/PageHeader';

interface McpLogEntry {
  id: string;
  taskId?: string;
  agentName?: string;
  toolName: string;
  action?: string;
  actor?: string;
  timestamp: string;
  payload: any;
  responsePayload: any;
  serverId?: string;
  serverName?: string;
  status?: string;
  statusCode?: number;
  apiKeyName?: string;
  duration?: number | null;
}

interface GroupedMcpTurn {
  id: string;
  taskId?: string;
  timestamp: string;
  serverName?: string;
  apiKeyName?: string;
  logs: McpLogEntry[];
  successCount: number;
  failedCount: number;
  totalDuration: number;
}

export function McpLogs() {
  const [logs, setLogs] = useState<McpLogEntry[]>([]);
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [selectedApiKeyId, setSelectedApiKeyId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grouped' | 'flat'>('grouped');

  // Selection state
  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(new Set());
  const [selectedLog, setSelectedLog] = useState<McpLogEntry | null>(null);
  const [copiedSection, setCopiedSection] = useState<'req' | 'res' | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'res' | 'req' | 'meta'>('res');

  // Automation modal state
  const [isAutomationModalOpen, setIsAutomationModalOpen] = useState(false);
  const [logsToAutomate, setLogsToAutomate] = useState<McpLogEntry[]>([]);

  const fetchLogsAndKeys = async () => {
    setLoading(true);
    try {
      const userId = localStorage.getItem('githubUsername') || '';
      const authHeaders = {
        
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
      };
      
      const keysRes = await fetch('/api/keys', {
        headers: authHeaders
      });
      if (keysRes.ok) {
        const keysData = await keysRes.json();
        setApiKeys(Array.isArray(keysData) ? keysData.filter((k: any) => k.name !== 'Internal System Key') : []);
      } else {
        setApiKeys([]);
      }

      const url = selectedApiKeyId && selectedApiKeyId !== 'all' 
        ? `/api/mcp-logs?apiKeyId=${selectedApiKeyId}` 
        : '/api/mcp-logs';
      const logsRes = await fetch(url, {
        headers: authHeaders
      });
      if (logsRes.ok) {
        const logsData = await logsRes.json();
        setLogs(Array.isArray(logsData) ? logsData : []);
      } else {
        setLogs([]);
      }
    } catch (error) {
      console.error('Error loading logs/keys:', error);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogsAndKeys();
  }, [selectedApiKeyId]);

  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      if (!searchTerm) return true;
      const lowerSearch = searchTerm.toLowerCase();
      return (
        log.serverName?.toLowerCase().includes(lowerSearch) ||
        log.toolName?.toLowerCase().includes(lowerSearch) ||
        log.apiKeyName?.toLowerCase().includes(lowerSearch) ||
        log.status?.toLowerCase().includes(lowerSearch) ||
        log.statusCode?.toString().includes(lowerSearch) ||
        log.serverId?.toLowerCase().includes(lowerSearch) ||
        log.taskId?.toLowerCase().includes(lowerSearch)
      );
    });
  }, [logs, searchTerm]);

  // Group logs into turns based on TaskId or timestamp clusters (calls within 30-45s)
  const groupedTurns = useMemo(() => {
    if (filteredLogs.length === 0) return [];

    const groups: GroupedMcpTurn[] = [];
    const processedIds = new Set<string>();

    for (let i = 0; i < filteredLogs.length; i++) {
      const current = filteredLogs[i];
      if (processedIds.has(current.id)) continue;

      const groupLogs: McpLogEntry[] = [current];
      processedIds.add(current.id);

      const currentTime = new Date(current.timestamp).getTime();
      const currentTaskId = current.taskId;

      for (let j = i + 1; j < filteredLogs.length; j++) {
        const next = filteredLogs[j];
        if (processedIds.has(next.id)) continue;

        const nextTime = new Date(next.timestamp).getTime();
        const sameTask = currentTaskId && next.taskId && currentTaskId === next.taskId;
        const closeTime = Math.abs(currentTime - nextTime) < 45000 && (current.apiKeyName === next.apiKeyName || current.serverId === next.serverId);

        if (sameTask || (!currentTaskId && closeTime)) {
          groupLogs.push(next);
          processedIds.add(next.id);
        }
      }

      const success = groupLogs.filter(l => l.statusCode === 200 || l.status === 'success' || l.action === 'APPROVED' || l.action === 'AUTO_APPROVED' || l.action === 'EXECUTED').length;
      const durationSum = groupLogs.reduce((acc, l) => acc + (l.duration || 0), 0);

      groups.push({
        id: currentTaskId || `turn_${current.id}`,
        taskId: currentTaskId,
        timestamp: current.timestamp,
        serverName: current.serverName || current.serverId || 'Master Gateway',
        apiKeyName: current.apiKeyName || 'Test Session',
        logs: groupLogs,
        successCount: success,
        failedCount: groupLogs.length - success,
        totalDuration: durationSum
      });
    }

    return groups;
  }, [filteredLogs]);

  // Selection handlers
  const toggleLogSelection = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedLogIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectTurnLogs = (turnLogs: McpLogEntry[], e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedLogIds(prev => {
      const next = new Set(prev);
      const allSelected = turnLogs.every(l => next.has(l.id));
      if (allSelected) {
        turnLogs.forEach(l => next.delete(l.id));
      } else {
        turnLogs.forEach(l => next.add(l.id));
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    if (selectedLogIds.size === filteredLogs.length && filteredLogs.length > 0) {
      setSelectedLogIds(new Set());
    } else {
      setSelectedLogIds(new Set(filteredLogs.map(l => l.id)));
    }
  };

  const clearSelection = () => {
    setSelectedLogIds(new Set());
  };

  // Launch Automation Creator
  const handleOpenAutomationModal = (specificLogs?: McpLogEntry[]) => {
    const targetLogs = specificLogs || logs.filter(l => selectedLogIds.has(l.id));
    if (targetLogs.length === 0) return;
    setLogsToAutomate(targetLogs);
    setIsAutomationModalOpen(true);
  };

  const totalCalls = logs.length;
  const successCalls = logs.filter(l => l.statusCode === 200 || l.status === 'success' || l.action === 'APPROVED' || l.action === 'AUTO_APPROVED' || l.action === 'EXECUTED').length;
  const successRate = totalCalls > 0 ? Math.round((successCalls / totalCalls) * 100) : 100;
  
  const validDurations = logs.map(l => l.duration).filter((d): d is number => typeof d === 'number' && d > 0);
  const avgLatency = validDurations.length > 0 ? Math.round(validDurations.reduce((a, b) => a + b, 0) / validDurations.length) : 0;

  const handleCopy = (type: 'req' | 'res', text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(type);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Page Header */}
      <PageHeader
        title="MCP Telemetry & Call Logs"
        description="Real-time execution telemetry across MCP tools. Inspect live payloads, trace latencies, and bootstrap deterministic automations."
        badge={`${totalCalls} Calls`}
        actions={
          <button 
            onClick={fetchLogsAndKeys} 
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-2xs transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-indigo-200' : ''}`} />
            <span>Refresh Stream</span>
          </button>
        }
      />

      {/* Observability Metrics Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-medium text-slate-500 block">Total Tool Calls</span>
            <span className="text-xl font-bold text-slate-900 font-mono tabular-nums leading-tight">{totalCalls}</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-100/60 text-indigo-600 flex items-center justify-center shrink-0">
            <Terminal className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-medium text-slate-500 block">Success Rate</span>
            <span className="text-xl font-bold text-emerald-600 font-mono tabular-nums leading-tight">{successRate}%</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100/60 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-medium text-slate-500 block">Avg Latency</span>
            <span className="text-xl font-bold text-indigo-600 font-mono tabular-nums leading-tight">{avgLatency > 0 ? `${avgLatency} ms` : '-'}</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100/60 text-blue-600 flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-medium text-slate-500 block">Active API Keys</span>
            <span className="text-xl font-bold text-slate-900 font-mono tabular-nums leading-tight">{apiKeys.length}</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-100/60 text-amber-600 flex items-center justify-center shrink-0">
            <Key className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter, Search & View Switcher Bar */}
      <div className="flex flex-col md:flex-row gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input 
            type="text" 
            placeholder="Search logs by tool name, server, taskId, or status..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-4 py-2 bg-slate-50 border border-slate-200/90 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 w-full font-medium"
          />
        </div>
        
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200/90 rounded-xl px-2.5 py-1">
            <Key className="w-3.5 h-3.5 text-purple-600 shrink-0" />
            <select
              value={selectedApiKeyId}
              onChange={(e) => setSelectedApiKeyId(e.target.value)}
              className="bg-transparent border-0 text-xs focus:outline-none text-slate-700 font-semibold cursor-pointer max-w-[180px]"
            >
              <option value="all">All API Keys</option>
              {apiKeys.map((key) => (
                <option key={key.id} value={key.id}>
                  {key.name}
                </option>
              ))}
            </select>
          </div>

          {/* Grouped vs Flat View Mode Toggle */}
          <div className="flex bg-slate-100 p-0.5 rounded-xl border border-slate-200">
            <button
              onClick={() => setViewMode('grouped')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'grouped'
                  ? 'bg-white text-purple-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Turn Batches
            </button>
            <button
              onClick={() => setViewMode('flat')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'flat'
                  ? 'bg-white text-purple-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              All Calls
            </button>
          </div>
        </div>
      </div>

      {/* Main Content View */}
      {viewMode === 'grouped' ? (
        /* Grouped Turns View */
        <div className="space-y-4">
          {groupedTurns.length === 0 && !loading ? (
            <div className="bg-white p-14 text-center rounded-2xl border border-slate-200/80 text-slate-400 font-mono text-xs">
              No MCP execution turns recorded yet.
            </div>
          ) : (
            groupedTurns.map((turn, tIdx) => {
              const allTurnSelected = turn.logs.every(l => selectedLogIds.has(l.id));
              const someTurnSelected = turn.logs.some(l => selectedLogIds.has(l.id));

              return (
                <div 
                  key={turn.id} 
                  className={`bg-white rounded-2xl border transition-all overflow-hidden ${
                    someTurnSelected ? 'border-purple-300 ring-2 ring-purple-500/10 shadow-xs' : 'border-slate-200/80 shadow-xs'
                  }`}
                >
                  {/* Turn Header */}
                  <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={(e) => selectTurnLogs(turn.logs, e)}
                        className="text-purple-600 hover:text-purple-800 p-0.5 rounded cursor-pointer"
                        title={allTurnSelected ? "Deselect Turn Batch" : "Select All in Batch"}
                      >
                        {allTurnSelected ? (
                          <CheckSquare className="w-4 h-4 fill-purple-600 text-white" />
                        ) : someTurnSelected ? (
                          <div className="w-4 h-4 rounded bg-purple-200 border-2 border-purple-600 flex items-center justify-center">
                            <div className="w-1.5 h-1.5 bg-purple-600 rounded-xs" />
                          </div>
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                      </button>

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs text-slate-900 font-mono">
                            MCP Execution Turn #{tIdx + 1}
                          </span>
                          <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                            {turn.logs.length} Tool Invocation{turn.logs.length !== 1 ? 's' : ''}
                          </span>
                          {turn.taskId && (
                            <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 px-1.5 py-0.5 rounded">
                              {turn.taskId}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-400 font-mono">
                          <span>{new Date(turn.timestamp).toLocaleString()}</span>
                          <span>•</span>
                          <span>Origin: {turn.apiKeyName}</span>
                          <span>•</span>
                          <span>Total Latency: {turn.totalDuration}ms</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleOpenAutomationModal(turn.logs)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5 fill-current" />
                        <span>Save Batch as Automation ({turn.logs.length} steps)</span>
                      </button>
                    </div>
                  </div>

                  {/* Turn Call Rows */}
                  <div className="divide-y divide-slate-100">
                    {turn.logs.map((log, lIdx) => {
                      const isSelected = selectedLogIds.has(log.id);
                      const isSuccess = log.statusCode === 200 || log.status === 'success' || log.action === 'APPROVED' || log.action === 'AUTO_APPROVED' || log.action === 'EXECUTED';

                      return (
                        <div 
                          key={log.id} 
                          onClick={() => toggleLogSelection(log.id)}
                          className={`px-5 py-3 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                            isSelected ? 'bg-purple-50/40' : 'hover:bg-slate-50/60'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <button
                              onClick={(e) => toggleLogSelection(log.id, e)}
                              className="text-purple-600 hover:text-purple-800 p-0.5 rounded"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 fill-purple-600 text-white" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-300" />
                              )}
                            </button>

                            <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                              {lIdx + 1}
                            </span>

                            <div className="min-w-0 flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-0.5 rounded-lg">
                                {log.toolName}
                              </span>

                              <span className="font-mono text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                {log.serverId || "Gateway"}
                              </span>

                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                isSuccess ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}>
                                {isSuccess ? <CheckCircle2 className="w-3 h-3 text-emerald-500" /> : <XCircle className="w-3 h-3 text-rose-500" />}
                                {log.status === 'success' ? '200 OK' : log.status || "OK"}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <span className="text-[11px] font-mono text-slate-400">
                              {log.duration !== undefined && log.duration !== null ? `${log.duration}ms` : "-"}
                            </span>
                            <button 
                              onClick={() => {
                                setSelectedLog(log);
                                setInspectorTab('res');
                              }}
                              className="text-purple-700 hover:text-purple-900 inline-flex items-center gap-1 font-bold text-xs transition-colors bg-purple-50 hover:bg-purple-100 rounded-xl px-2.5 py-1 border border-purple-200 cursor-pointer"
                            >
                              <FileJson className="w-3.5 h-3.5" />
                              Inspect
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Flat Logs Table View */
        <Card className="border-slate-200/80 shadow-xs rounded-2xl overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200/80 uppercase tracking-wider text-[10px] font-mono">
                  <tr>
                    <th className="px-4 py-3.5 w-10">
                      <button 
                        onClick={selectAllFiltered}
                        className="text-slate-500 hover:text-purple-600 cursor-pointer"
                        title="Select/Deselect All"
                      >
                        {selectedLogIds.size === filteredLogs.length && filteredLogs.length > 0 ? (
                          <CheckSquare className="w-4 h-4 fill-purple-600 text-white" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                      </button>
                    </th>
                    <th className="px-4 py-3.5">Timestamp</th>
                    <th className="px-4 py-3.5">API Key / Origin</th>
                    <th className="px-4 py-3.5">MCP Server</th>
                    <th className="px-4 py-3.5">Requested Tool</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Duration</th>
                    <th className="px-4 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredLogs.length === 0 && !loading && (
                    <tr>
                      <td colSpan={8} className="px-6 py-14 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center space-y-2">
                          <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-1">
                            <Terminal className="w-6 h-6" />
                          </div>
                          <span className="font-bold text-slate-700 text-sm">No MCP Call Logs Recorded</span>
                        </div>
                      </td>
                    </tr>
                  )}
                  {filteredLogs.map((log) => {
                    const isSelected = selectedLogIds.has(log.id);
                    const isSuccess = log.statusCode === 200 || log.status === 'success' || log.action === 'APPROVED' || log.action === 'AUTO_APPROVED' || log.action === 'EXECUTED';

                    return (
                      <tr 
                        key={log.id} 
                        onClick={() => toggleLogSelection(log.id)}
                        className={`hover:bg-purple-50/40 transition-colors cursor-pointer ${
                          isSelected ? 'bg-purple-50/50' : ''
                        }`}
                      >
                        <td className="px-4 py-3.5" onClick={(e) => toggleLogSelection(log.id, e)}>
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 fill-purple-600 text-white" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-300" />
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <Key className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                            <span className="font-semibold text-slate-800 truncate max-w-[140px]" title={log.apiKeyName || "Test Session"}>
                              {log.apiKeyName || "Test Session"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <Server className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="text-slate-600 font-mono text-[11px] truncate max-w-[130px]">
                              {log.serverId || "Master Gateway"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-mono text-[11px] bg-purple-50 text-purple-700 border border-purple-200/70 px-2.5 py-1 rounded-lg font-bold">
                            {log.toolName || "Unknown Tool"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            isSuccess 
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80' 
                              : 'bg-rose-50 text-rose-700 border border-rose-200/80'
                          }`}>
                            {isSuccess ? <CheckCircle2 className="w-3 h-3 text-emerald-500" /> : <XCircle className="w-3 h-3 text-rose-500" />}
                            {log.status === 'success' ? '200 OK' : log.status || log.action || "Failed"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1 text-slate-500 font-mono text-[11px]">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{log.duration !== undefined && log.duration !== null ? `${log.duration}ms` : "-"}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                          <button 
                            onClick={() => {
                              setSelectedLog(log);
                              setInspectorTab('res');
                            }}
                            className="text-purple-700 hover:text-purple-900 inline-flex items-center gap-1 font-bold text-xs transition-colors bg-purple-50 hover:bg-purple-100 rounded-xl px-3 py-1.5 border border-purple-200/80 cursor-pointer shadow-xs"
                          >
                            <FileJson className="w-3.5 h-3.5" />
                            Inspect
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Floating Selection Action Dock */}
      {selectedLogIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-800 flex items-center gap-4 animate-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-purple-600 text-white font-mono font-bold text-xs flex items-center justify-center">
              {selectedLogIds.size}
            </span>
            <span className="text-xs font-bold font-mono text-slate-200">
              Tool Calls Selected
            </span>
          </div>

          <div className="h-4 w-px bg-slate-700" />

          <button
            onClick={() => handleOpenAutomationModal()}
            className="flex items-center gap-1.5 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
          >
            <Zap className="w-4 h-4 fill-current" />
            <span>Save as Automation Flow</span>
          </button>

          <button
            onClick={clearSelection}
            className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded transition-colors cursor-pointer"
          >
            Clear Selection
          </button>
        </div>
      )}

      {/* Inspect Log Modal */}
      {selectedLog && (() => {
        const isSuccess = selectedLog.statusCode === 200 || selectedLog.status === 'success' || selectedLog.action === 'APPROVED' || selectedLog.action === 'AUTO_APPROVED' || selectedLog.action === 'EXECUTED';
        const reqJson = JSON.stringify(selectedLog.payload || {}, null, 2);
        const resJson = JSON.stringify(selectedLog.responsePayload || {}, null, 2);

        return (
          <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden border border-slate-200">
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                    <FileJson className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">MCP Call Telemetry Inspector</h3>
                    <p className="text-[11px] font-mono text-slate-500">ID: {selectedLog.id}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedLog(null)} 
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-200/60 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Sub-Header Tabs */}
              <div className="flex border-b border-slate-100 bg-slate-100/60 px-6 pt-2 gap-2">
                <button
                  onClick={() => setInspectorTab('res')}
                  className={`px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer ${
                    inspectorTab === 'res'
                      ? 'bg-slate-950 text-emerald-400 border-t-2 border-emerald-400 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  Response Payload
                </button>
                <button
                  onClick={() => setInspectorTab('req')}
                  className={`px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer ${
                    inspectorTab === 'req'
                      ? 'bg-slate-950 text-indigo-400 border-t-2 border-indigo-400 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  Request Arguments
                </button>
                <button
                  onClick={() => setInspectorTab('meta')}
                  className={`px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer ${
                    inspectorTab === 'meta'
                      ? 'bg-white text-purple-700 border-t-2 border-purple-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  Execution Metadata
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-4 bg-white flex-1 min-h-0">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block font-mono">Tool</span>
                    <span className="text-slate-900 font-bold text-xs font-mono truncate block">{selectedLog.toolName || "Unknown Tool"}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block font-mono">MCP Server</span>
                    <span className="text-slate-900 font-bold text-xs font-mono truncate block">{selectedLog.serverId || "Gateway Master"}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block font-mono">Latency</span>
                    <span className="text-slate-900 font-bold text-xs block font-mono">{selectedLog.duration !== undefined && selectedLog.duration !== null ? `${selectedLog.duration}ms` : "-"}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block font-mono">Status</span>
                    <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase ${isSuccess ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {isSuccess ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {selectedLog.status === 'success' ? '200 OK' : selectedLog.status || "Failed"}
                    </span>
                  </div>
                </div>

                {inspectorTab === 'res' && (
                  <div className="space-y-2">
                    <SmartJsonViewer 
                      data={selectedLog.responsePayload || {}} 
                      title="JSON Response Output"
                      maxHeight="max-h-80"
                    />
                  </div>
                )}

                {inspectorTab === 'req' && (
                  <div className="space-y-2">
                    <SmartJsonViewer 
                      data={selectedLog.payload || {}} 
                      title="JSON Request Arguments"
                      maxHeight="max-h-80"
                    />
                  </div>
                )}

                {inspectorTab === 'meta' && (
                  <div className="space-y-3 font-mono text-xs text-slate-700 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-400">Log ID:</span>
                      <span className="font-bold">{selectedLog.id}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-400">Timestamp:</span>
                      <span className="font-bold">{new Date(selectedLog.timestamp).toISOString()}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-400">API Key Authorized:</span>
                      <span className="font-bold">{selectedLog.apiKeyName || "Internal Test Session"}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-400">Action:</span>
                      <span className="font-bold">{selectedLog.action || 'EXECUTED'}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400">Actor:</span>
                      <span className="font-bold">{selectedLog.actor || 'System / Agent'}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between bg-slate-50">
                <button
                  onClick={() => {
                    handleOpenAutomationModal([selectedLog]);
                    setSelectedLog(null);
                  }}
                  className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  Save as Automation
                </button>

                <button 
                  onClick={() => setSelectedLog(null)}
                  className="px-4 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl hover:bg-slate-800 transition-all cursor-pointer"
                >
                  Close Inspector
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Save as Automation Flow Modal */}
      {isAutomationModalOpen && (
        <SaveLogAutomationModal
          isOpen={isAutomationModalOpen}
          onClose={() => {
            setIsAutomationModalOpen(false);
            setLogsToAutomate([]);
          }}
          selectedLogs={logsToAutomate}
          onSaved={(auto, openCanvas, runTest) => {
            if (openCanvas) {
              window.location.hash = '#automations';
              window.dispatchEvent(new CustomEvent('navigate-view', { detail: { view: 'automations', automationId: auto.id } }));
            }
          }}
        />
      )}
    </div>
  );
}
