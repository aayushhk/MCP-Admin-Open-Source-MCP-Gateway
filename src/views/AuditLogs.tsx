import React, { useEffect, useState, useMemo } from 'react';
import { Card, CardContent } from '../components/ui/Card';
import {  
  Download, Search, FileJson, X, ShieldCheck, ShieldAlert, Clock, RefreshCw, 
  Terminal, CheckCircle2, XCircle, Layers, Eye, Copy, Check, Filter, Trash2, AlertCircle 
} from 'lucide-react';
import type { AuditLogEntry } from '../types';
import { SmartJsonViewer } from '../components/common/SmartJsonViewer';
import { PageHeader } from '../components/layout/PageHeader';
import { MetricCard } from '../components/ui/MetricCard';

interface GroupedTurn {
  id: string;
  taskId: string;
  timestamp: string;
  agentName: string;
  actor: string;
  logs: AuditLogEntry[];
  approvedCount: number;
  rejectedCount: number;
}

export function AuditLogs() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterAction, setFilterAction] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'grouped' | 'flat'>('grouped');
  
  // Inspector modal state
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'res' | 'req' | 'meta'>('res');
  const [copiedSection, setCopiedSection] = useState<'req' | 'res' | 'raw' | null>(null);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/tasks/audit', {
        headers: { 
           
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` 
        }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setLogs(data);
      } else {
        setLogs([]);
      }
    } catch (error) {
      console.error('Error fetching logs:', error);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const matchesSearch = !searchTerm || (
        log.agentName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.toolName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.actor?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.action?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.taskId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.serverId?.toLowerCase().includes(searchTerm.toLowerCase())
      );
      const matchesFilter = filterAction === 'ALL' || log.action === filterAction;
      return matchesSearch && matchesFilter;
    });
  }, [logs, searchTerm, filterAction]);

  // Group logs by TaskId or Turn Timestamp Cluster (within 45 seconds of same actor/session)
  const groupedTurns = useMemo(() => {
    if (filteredLogs.length === 0) return [];

    const groups: GroupedTurn[] = [];
    const processedIds = new Set<string>();

    for (let i = 0; i < filteredLogs.length; i++) {
      const current = filteredLogs[i];
      if (processedIds.has(current.id)) continue;

      const groupLogs: AuditLogEntry[] = [current];
      processedIds.add(current.id);

      const currentTime = new Date(current.timestamp).getTime();
      const currentTaskId = current.taskId;

      // Scan adjacent logs that belong to the same task or close timestamp window
      for (let j = i + 1; j < filteredLogs.length; j++) {
        const next = filteredLogs[j];
        if (processedIds.has(next.id)) continue;

        const nextTime = new Date(next.timestamp).getTime();
        const sameTask = currentTaskId && next.taskId && currentTaskId === next.taskId;
        const closeTime = Math.abs(currentTime - nextTime) < 45000 && (current.actor === next.actor || current.agentName === next.agentName);

        if (sameTask || (!currentTaskId && closeTime)) {
          groupLogs.push(next);
          processedIds.add(next.id);
        }
      }

      const approved = groupLogs.filter(l => l.action === 'APPROVED' || l.action === 'AUTO_APPROVED' || l.action === 'EXECUTED' || l.action === 'MCP_TOOL_CALL' || l.action === 'MCP_POST_CALL').length;
      const rejected = groupLogs.filter(l => l.action === 'REJECTED' || l.action === 'AUTO_REJECTED' || l.status === 'failed').length;

      groups.push({
        id: currentTaskId || `turn_${current.id}`,
        taskId: currentTaskId || `turn_${currentTime.toString(36)}`,
        timestamp: current.timestamp,
        agentName: current.agentName || 'Agent Execution',
        actor: current.actor || 'System',
        logs: groupLogs,
        approvedCount: approved,
        rejectedCount: rejected
      });
    }

    return groups;
  }, [filteredLogs]);

  const handleExportCSV = () => {
    if (logs.length === 0) return;
    const headers = ['ID', 'TaskID', 'Timestamp', 'Agent', 'Tool', 'Action', 'Actor', 'Status'];
    const rows = filteredLogs.map(l => [
      l.id,
      `"${l.taskId || ''}"`,
      new Date(l.timestamp).toISOString(),
      `"${l.agentName || ''}"`,
      `"${l.toolName || ''}"`,
      l.action,
      `"${l.actor || ''}"`,
      l.status || 'OK'
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `audit_logs_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopy = (type: 'req' | 'res' | 'raw', text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(type);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  const handleInspect = async (log: AuditLogEntry) => {
    setSelectedLog(log);
    setInspectorTab('res');
    try {
      const res = await fetch(`/api/tasks/audit/${log.id}`, {
        headers: { 
           
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` 
        }
      });
      if (res.ok) {
        const fullLog = await res.json();
        setSelectedLog(fullLog);
      }
    } catch (error) {
      console.error('Error fetching log details:', error);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this log entry?')) return;
    try {
      const res = await fetch(`/api/tasks/audit/${id}`, {
        method: 'DELETE',
        headers: { 
           
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` 
        }
      });
      if (res.ok) {
        setLogs(prev => prev.filter(l => l.id !== id));
        if (selectedLog?.id === id) {
          setSelectedLog(null);
        }
      }
    } catch (error) {
      console.error('Error deleting log:', error);
    }
  };

  const approvedCount = logs.filter(l => l.action === 'APPROVED' || l.action === 'AUTO_APPROVED' || l.action === 'EXECUTED' || l.action === 'MCP_TOOL_CALL' || l.action === 'MCP_POST_CALL').length;
  const rejectedCount = logs.filter(l => l.action === 'REJECTED' || l.action === 'AUTO_REJECTED' || l.status === 'failed').length;

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center space-y-3">
        <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
        <span className="text-xs font-mono">Fetching security audit trail...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20">
      {/* Top Page Header */}
      <PageHeader
        title="Audit Logs"
        description="Comprehensive audit logging of all tool invocations, approval interventions, webhook calls, and Knowledge Base queries with full request and response payloads."
        badge={`${logs.length} Records`}
        actions={
          <>
            <button 
              onClick={fetchLogs}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button 
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </>
        }
      />

      {/* Metrics Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Total Recorded Events"
          value={logs.length}
          icon={Terminal}
          iconColor="brand"
        />
        <MetricCard
          label="Approved / Executed"
          value={approvedCount}
          icon={CheckCircle2}
          iconColor="success"
        />
        <MetricCard
          label="Halted / Rejected"
          value={rejectedCount}
          icon={XCircle}
          iconColor="error"
        />
      </div>

      {/* Search & Filter & View Mode Bar */}
      <div className="flex flex-col md:flex-row gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input 
            type="text" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search audit trail by tool, agent, taskId, or actor..." 
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Action Filter */}
          <select 
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-purple-500/20 cursor-pointer"
          >
            <option value="ALL">All Actions</option>
            <option value="APPROVED">Approved</option>
            <option value="AUTO_APPROVED">Auto Approved</option>
            <option value="EXECUTED">Executed</option>
            <option value="MCP_TOOL_CALL">MCP Call</option>
            <option value="MCP_POST_CALL">Webhook Call</option>
            <option value="REJECTED">Rejected</option>
            <option value="AUTO_REJECTED">Auto Rejected</option>
          </select>

          {/* Grouped vs Flat View Toggle */}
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
              Grouped Turns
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
              All Logs Table
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {viewMode === 'grouped' ? (
        /* Grouped By Turn / Response View */
        <div className="space-y-4">
          {groupedTurns.length === 0 ? (
            <div className="bg-white p-12 text-center rounded-2xl border border-slate-200/80 text-slate-400 font-mono text-xs">
              No audit records found matching criteria.
            </div>
          ) : (
            groupedTurns.map((turn, tIdx) => {
              return (
                <div 
                  key={turn.id} 
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden"
                >
                  {/* Turn Header Card */}
                  <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs text-slate-900 font-mono">
                            Turn Execution #{tIdx + 1}
                          </span>
                          <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                            {turn.logs.length} Tool Call{turn.logs.length !== 1 ? 's' : ''}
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
                          <span>Actor: {turn.actor}</span>
                          <span>•</span>
                          <span>Agent: {turn.agentName}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Turn Step Items */}
                  <div className="divide-y divide-slate-100">
                    {turn.logs.map((log, lIdx) => {
                      const isApproved = log.action === 'APPROVED' || log.action === 'AUTO_APPROVED' || log.action === 'EXECUTED' || log.action === 'MCP_TOOL_CALL' || log.action === 'MCP_POST_CALL' || log.status === 'success';
                      const isSkipped = log.status === 'skipped' || log.action === 'SKIPPED';

                      return (
                        <div 
                          key={log.id} 
                          className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                              {lIdx + 1}
                            </span>

                            <div className="min-w-0 flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-0.5 rounded-lg">
                                {log.toolName}
                              </span>

                              {log.serverId && (
                                <span className="font-mono text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                  {log.serverId}
                                </span>
                              )}

                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                              }`}>
                                {isApproved ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : isSkipped ? <AlertCircle className="w-3 h-3 text-amber-600" /> : <XCircle className="w-3 h-3 text-rose-600" />}
                                {log.action}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <button 
                              onClick={() => handleInspect(log)}
                              className="text-purple-700 hover:text-purple-900 inline-flex items-center gap-1 font-bold text-xs transition-colors bg-purple-50 hover:bg-purple-100 rounded-xl px-3 py-1.5 border border-purple-200 cursor-pointer"
                            >
                              <FileJson className="w-3.5 h-3.5" />
                              Inspect Payload
                            </button>
                            <button
                              onClick={(e) => handleDelete(log.id, e)}
                              className="text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 p-1.5 rounded-xl border border-rose-200 transition-colors cursor-pointer"
                              title="Delete Log"
                            >
                              <Trash2 className="w-4 h-4" />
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
        /* Flat Table View */
        <Card className="border-slate-200/80 shadow-xs rounded-2xl overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[10px] font-bold text-slate-500 uppercase tracking-wider bg-slate-50 border-b border-slate-100 font-mono">
                  <tr>
                    <th className="px-4 py-3.5">Timestamp</th>
                    <th className="px-4 py-3.5">Task / Session</th>
                    <th className="px-4 py-3.5">Requested Tool</th>
                    <th className="px-4 py-3.5">Action & Status</th>
                    <th className="px-4 py-3.5">Actor / Origin</th>
                    <th className="px-4 py-3.5 text-right">Payload</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-slate-400 font-mono text-xs">
                        No matching audit records found.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => {
                      const isApproved = log.action === 'APPROVED' || log.action === 'AUTO_APPROVED' || log.action === 'EXECUTED' || log.action === 'MCP_TOOL_CALL' || log.action === 'MCP_POST_CALL' || log.status === 'success';
                      const isSkipped = log.status === 'skipped' || log.action === 'SKIPPED';
                      return (
                        <tr 
                          key={log.id} 
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="px-4 py-3.5 whitespace-nowrap text-slate-500 font-mono">
                            {new Date(log.timestamp).toLocaleString()}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-slate-500 text-[11px]">
                            {log.taskId || log.serverId || '-'}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="font-mono text-[11px] bg-purple-50 text-purple-700 px-2.5 py-1 rounded-md font-bold border border-purple-200">
                              {log.toolName}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                              isApproved ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : isSkipped ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-rose-100 text-rose-800 border border-rose-200'
                            }`}>
                              {isApproved ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : isSkipped ? <AlertCircle className="w-3 h-3 text-amber-600" /> : <XCircle className="w-3 h-3 text-rose-600" />}
                              {log.action}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-slate-600 font-mono">{log.actor || log.agentName || 'System'}</td>
                          <td className="px-4 py-3.5 text-right">
                            <button 
                              onClick={() => handleInspect(log)}
                              className="text-purple-700 hover:text-purple-900 inline-flex items-center gap-1 font-bold text-xs transition-colors bg-purple-50 hover:bg-purple-100 rounded-xl px-3 py-1.5 border border-purple-200 cursor-pointer shadow-xs"
                            >
                              <FileJson className="w-3.5 h-3.5" />
                              Inspect
                            </button>
                            <button
                              onClick={(e) => handleDelete(log.id, e)}
                              className="text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 p-1.5 ml-2 rounded-xl border border-rose-200 transition-colors cursor-pointer shadow-xs"
                              title="Delete Log"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Comprehensive Audit Log Payload Inspector Modal */}
      {selectedLog && (() => {
        const isApproved = selectedLog.action === 'APPROVED' || selectedLog.action === 'AUTO_APPROVED' || selectedLog.action === 'EXECUTED' || selectedLog.action === 'MCP_TOOL_CALL' || selectedLog.action === 'MCP_POST_CALL' || selectedLog.status === 'success';
                      const isSkipped = selectedLog.status === 'skipped' || selectedLog.action === 'SKIPPED';
        const isLoadingPayload = selectedLog.payload === undefined && selectedLog.responsePayload === undefined && (selectedLog as any).resultData === undefined;
        
        const reqJson = isLoadingPayload ? 'Loading details...' : JSON.stringify(selectedLog.payload || {}, null, 2);
        const resJson = isLoadingPayload ? 'Loading details...' : JSON.stringify(selectedLog.responsePayload || (selectedLog as any).resultData || {}, null, 2);
        const rawJson = isLoadingPayload ? 'Loading details...' : JSON.stringify(selectedLog, null, 2);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl flex flex-col overflow-hidden max-h-[85vh] border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                    <FileJson className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Security Audit Payload Inspector</h3>
                    <p className="text-[11px] font-mono text-slate-500">Log ID: {selectedLog.id}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedLog(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Inspector Sub-Tabs */}
              <div className="flex border-b border-slate-100 bg-slate-100/60 px-6 pt-2 gap-2">
                <button
                  onClick={() => setInspectorTab('res')}
                  className={`px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer ${
                    inspectorTab === 'res'
                      ? 'bg-slate-950 text-emerald-400 border-t-2 border-emerald-400 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  Response Output
                </button>
                <button
                  onClick={() => setInspectorTab('req')}
                  className={`px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer ${
                    inspectorTab === 'req'
                      ? 'bg-slate-950 text-indigo-400 border-t-2 border-indigo-400 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  Requested Payload
                </button>
                <button
                  onClick={() => setInspectorTab('meta')}
                  className={`px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer ${
                    inspectorTab === 'meta'
                      ? 'bg-white text-purple-700 border-t-2 border-purple-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  Audit Details & Raw JSON
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-4 bg-white flex-1 min-h-0">
                {/* Meta Overview Bar */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block font-mono">Tool</span>
                    <span className="text-slate-900 font-bold text-xs font-mono truncate block">{selectedLog.toolName || "Unknown Tool"}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block font-mono">Actor / Origin</span>
                    <span className="text-slate-900 font-bold text-xs font-mono truncate block">{selectedLog.actor || selectedLog.agentName || "System"}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block font-mono">Action</span>
                    <span className="text-slate-900 font-bold text-xs font-mono truncate block">{selectedLog.action}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block font-mono">Status</span>
                    <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase ${isApproved ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {isApproved ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {selectedLog.status || (isApproved ? 'Approved' : 'Halted')}
                    </span>
                  </div>
                </div>

                {inspectorTab === 'res' && (
                  <div className="space-y-2">
                    <SmartJsonViewer 
                      data={selectedLog.responsePayload || (selectedLog as any).resultData || {}} 
                      title="Response Payload (Output)"
                      maxHeight="max-h-80"
                    />
                  </div>
                )}

                {inspectorTab === 'req' && (
                  <div className="space-y-2">
                    <SmartJsonViewer 
                      data={selectedLog.payload || {}} 
                      title="Request Payload (Arguments)"
                      maxHeight="max-h-80"
                    />
                  </div>
                )}

                {inspectorTab === 'meta' && (
                  <div className="space-y-3">
                    <SmartJsonViewer 
                      data={selectedLog} 
                      title="Full Audit Log Entry"
                      maxHeight="max-h-80"
                    />
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex justify-end">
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
    </div>
  );
}
