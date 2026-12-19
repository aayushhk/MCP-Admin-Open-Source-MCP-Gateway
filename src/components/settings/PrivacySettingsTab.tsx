import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import { 
  ShieldCheck, 
  Trash2, 
  AlertTriangle, 
  CheckCircle2, 
  RefreshCw, 
  Database, 
  Clock, 
  Activity, 
  Workflow, 
  Lock, 
  Zap, 
  ShieldAlert,
  Info
} from 'lucide-react';

interface PrivacySettingsData {
  adminDefaultDays: number;
  zeroDataRetention: boolean;
  automationLogsRetentionDays: number | null;
  mcpLogsRetentionDays: number | null;
  auditLogsRetentionDays: number | null;
  effective: {
    automation: number;
    mcp: number;
    audit: number;
  };
  stats: {
    automationCount: number;
    mcpCount: number;
    auditCount: number;
  };
}

export function PrivacySettingsTab() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [purgingCategory, setPurgingCategory] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Policy Form State
  const [zeroDataRetention, setZeroDataRetention] = useState<boolean>(false);
  const [autoDaysMode, setAutoDaysMode] = useState<'inherit' | 'zero' | 'custom'>('inherit');
  const [autoDaysCustom, setAutoDaysCustom] = useState<number>(7);

  const [mcpDaysMode, setMcpDaysMode] = useState<'inherit' | 'zero' | 'custom'>('inherit');
  const [mcpDaysCustom, setMcpDaysCustom] = useState<number>(7);

  const [auditDaysMode, setAuditDaysMode] = useState<'inherit' | 'zero' | 'custom'>('inherit');
  const [auditDaysCustom, setAuditDaysCustom] = useState<number>(7);

  const [purgeExistingNow, setPurgeExistingNow] = useState<boolean>(false);
  const [confirmPurgeAll, setConfirmPurgeAll] = useState<boolean>(false);

  // Metadata from backend
  const [adminDefaultDays, setAdminDefaultDays] = useState<number>(30);
  const [stats, setStats] = useState({
    automationCount: 0,
    mcpCount: 0,
    auditCount: 0
  });

  const getAuthHeaders = () => {
    const userId = localStorage.getItem('githubUsername') || localStorage.getItem('userId') || localStorage.getItem('mcp_user_id') || '';
    const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
    return {
      'Content-Type': 'application/json',
      
      'Authorization': `Bearer ${token}`
    };
  };

  const fetchSettings = async () => {
    setLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/user/privacy-settings', {
        headers: getAuthHeaders()
      });
      if (!res.ok) {
        throw new Error('Failed to load privacy settings');
      }
      const data: PrivacySettingsData = await res.json();
      setAdminDefaultDays(data.adminDefaultDays || 30);
      setStats(data.stats || { automationCount: 0, mcpCount: 0, auditCount: 0 });
      setZeroDataRetention(data.zeroDataRetention || false);

      // Parse Automation Days
      if (data.automationLogsRetentionDays === 0) {
        setAutoDaysMode('zero');
      } else if (typeof data.automationLogsRetentionDays === 'number' && data.automationLogsRetentionDays > 0) {
        setAutoDaysMode('custom');
        setAutoDaysCustom(data.automationLogsRetentionDays);
      } else {
        setAutoDaysMode('inherit');
      }

      // Parse MCP Days
      if (data.mcpLogsRetentionDays === 0) {
        setMcpDaysMode('zero');
      } else if (typeof data.mcpLogsRetentionDays === 'number' && data.mcpLogsRetentionDays > 0) {
        setMcpDaysMode('custom');
        setMcpDaysCustom(data.mcpLogsRetentionDays);
      } else {
        setMcpDaysMode('inherit');
      }

      // Parse Audit Days
      if (data.auditLogsRetentionDays === 0) {
        setAuditDaysMode('zero');
      } else if (typeof data.auditLogsRetentionDays === 'number' && data.auditLogsRetentionDays > 0) {
        setAuditDaysMode('custom');
        setAuditDaysCustom(data.auditLogsRetentionDays);
      } else {
        setAuditDaysMode('inherit');
      }
    } catch (err: any) {
      console.error(err);
      setStatusMessage({ type: 'error', text: err.message || 'Could not load current settings.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setStatusMessage(null);

    const payload = {
      zeroDataRetention,
      automationLogsRetentionDays: zeroDataRetention
        ? 0
        : autoDaysMode === 'inherit'
        ? null
        : autoDaysMode === 'zero'
        ? 0
        : autoDaysCustom,
      mcpLogsRetentionDays: zeroDataRetention
        ? 0
        : mcpDaysMode === 'inherit'
        ? null
        : mcpDaysMode === 'zero'
        ? 0
        : mcpDaysCustom,
      auditLogsRetentionDays: zeroDataRetention
        ? 0
        : auditDaysMode === 'inherit'
        ? null
        : auditDaysMode === 'zero'
        ? 0
        : auditDaysCustom,
      purgeExistingNow
    };

    try {
      const res = await fetch('/api/user/privacy-settings', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update privacy settings');
      
      setStatusMessage({ type: 'success', text: 'Privacy & log retention settings saved successfully.' });
      setPurgeExistingNow(false);
      await fetchSettings();
    } catch (err: any) {
      console.error(err);
      setStatusMessage({ type: 'error', text: err.message || 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handlePurgeCategory = async (category: 'all' | 'automation' | 'mcp' | 'audit') => {
    setPurgingCategory(category);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/user/privacy/purge', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ category })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Purge failed');

      setStatusMessage({ type: 'success', text: data.message || `Successfully purged ${category} logs.` });
      setConfirmPurgeAll(false);
      await fetchSettings();
    } catch (err: any) {
      console.error(err);
      setStatusMessage({ type: 'error', text: err.message || 'Failed to purge data.' });
    } finally {
      setPurgingCategory(null);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-8 h-8 animate-spin text-indigo-500" />
        <p className="text-sm font-semibold text-slate-500">Loading privacy preferences...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Alert Notification */}
      {statusMessage && (
        <div className={`p-4 rounded-xl flex items-center gap-3 text-sm font-medium border ${
          statusMessage.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
            : 'bg-rose-50 text-rose-800 border-rose-200'
        }`}>
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Admin Policy Context Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-white text-sm">System Default Retention</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 uppercase tracking-wide">
                Admin Baseline: {adminDefaultDays} Days
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              By default, all automation traces, tool calls, and audit logs expire after {adminDefaultDays} days. You can override these per-category or enforce zero-data retention below.
            </p>
          </div>
        </div>

        <button
          onClick={fetchSettings}
          className="px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-1.5 shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Stats
        </button>
      </div>

      {/* Master Zero-Data Retention Toggle */}
      <Card className={`border-2 transition-all ${
        zeroDataRetention 
          ? 'border-emerald-500/80 bg-emerald-50/40 shadow-sm' 
          : 'border-slate-200 bg-white'
      }`}>
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                  zeroDataRetention ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  <Zap className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Zero-Data Retention Mode</h3>
                {zeroDataRetention && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 uppercase">
                    ACTIVE (DELETE IMMEDIATELY)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 max-w-2xl">
                When enabled, automation executions, MCP tool traces, and audit logs are immediately deleted upon completion. No historical logs will be stored in the database.
              </p>
            </div>

            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input 
                type="checkbox" 
                checked={zeroDataRetention} 
                onChange={(e) => setZeroDataRetention(e.target.checked)} 
                className="sr-only peer" 
              />
              <div className="w-13 h-7 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[3px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-emerald-600"></div>
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Granular Retention Overrides */}
      <div className={`space-y-4 transition-opacity ${zeroDataRetention ? 'opacity-40 pointer-events-none' : 'opacity-100'}`}>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Category Log Retention Overrides</h3>
            <p className="text-xs text-slate-500">Fine-tune expiration days for each data stream independently.</p>
          </div>
        </div>

        {/* 1. Automation Logs */}
        <Card className="border-slate-200">
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-md bg-purple-100 text-purple-700 flex items-center justify-center">
                  <Workflow className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Automation Run Logs</h4>
                  <span className="text-xs text-slate-500">Execution triggers, step inputs/outputs, and error traces</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                  {stats.automationCount} runs recorded
                </span>
                <button
                  type="button"
                  onClick={() => handlePurgeCategory('automation')}
                  disabled={purgingCategory !== null || stats.automationCount === 0}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 transition-colors disabled:opacity-40"
                >
                  {purgingCategory === 'automation' ? 'Purging...' : 'Purge Now'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className={`p-3.5 rounded-xl border-2 cursor-pointer flex flex-col justify-between gap-2 transition-all ${
                autoDaysMode === 'inherit' ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Inherit Admin Default</span>
                  <input
                    type="radio"
                    name="autoRetention"
                    checked={autoDaysMode === 'inherit'}
                    onChange={() => setAutoDaysMode('inherit')}
                    className="text-indigo-600"
                  />
                </div>
                <span className="text-xs text-slate-500">{adminDefaultDays} Days retention</span>
              </label>

              <label className={`p-3.5 rounded-xl border-2 cursor-pointer flex flex-col justify-between gap-2 transition-all ${
                autoDaysMode === 'zero' ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Zero-Data Retention</span>
                  <input
                    type="radio"
                    name="autoRetention"
                    checked={autoDaysMode === 'zero'}
                    onChange={() => setAutoDaysMode('zero')}
                    className="text-indigo-600"
                  />
                </div>
                <span className="text-xs text-slate-500">Delete immediately upon run</span>
              </label>

              <label className={`p-3.5 rounded-xl border-2 cursor-pointer flex flex-col justify-between gap-2 transition-all ${
                autoDaysMode === 'custom' ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Custom Days</span>
                  <input
                    type="radio"
                    name="autoRetention"
                    checked={autoDaysMode === 'custom'}
                    onChange={() => setAutoDaysMode('custom')}
                    className="text-indigo-600"
                  />
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={autoDaysCustom}
                    onChange={(e) => {
                      setAutoDaysCustom(Math.max(1, parseInt(e.target.value) || 1));
                      setAutoDaysMode('custom');
                    }}
                    className="w-20 px-2 py-1 text-xs border border-slate-300 rounded bg-white font-bold"
                  />
                  <span className="text-xs text-slate-500">days</span>
                </div>
              </label>
            </div>
          </CardContent>
        </Card>

        {/* 2. MCP Execution Logs */}
        <Card className="border-slate-200">
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Activity className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">MCP Tool Execution Logs</h4>
                  <span className="text-xs text-slate-500">Tool arguments, server response payloads, and API gateway requests</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                  {stats.mcpCount} logs recorded
                </span>
                <button
                  type="button"
                  onClick={() => handlePurgeCategory('mcp')}
                  disabled={purgingCategory !== null || stats.mcpCount === 0}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 transition-colors disabled:opacity-40"
                >
                  {purgingCategory === 'mcp' ? 'Purging...' : 'Purge Now'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className={`p-3.5 rounded-xl border-2 cursor-pointer flex flex-col justify-between gap-2 transition-all ${
                mcpDaysMode === 'inherit' ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Inherit Admin Default</span>
                  <input
                    type="radio"
                    name="mcpRetention"
                    checked={mcpDaysMode === 'inherit'}
                    onChange={() => setMcpDaysMode('inherit')}
                    className="text-indigo-600"
                  />
                </div>
                <span className="text-xs text-slate-500">{adminDefaultDays} Days retention</span>
              </label>

              <label className={`p-3.5 rounded-xl border-2 cursor-pointer flex flex-col justify-between gap-2 transition-all ${
                mcpDaysMode === 'zero' ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Zero-Data Retention</span>
                  <input
                    type="radio"
                    name="mcpRetention"
                    checked={mcpDaysMode === 'zero'}
                    onChange={() => setMcpDaysMode('zero')}
                    className="text-indigo-600"
                  />
                </div>
                <span className="text-xs text-slate-500">Delete immediately upon execution</span>
              </label>

              <label className={`p-3.5 rounded-xl border-2 cursor-pointer flex flex-col justify-between gap-2 transition-all ${
                mcpDaysMode === 'custom' ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Custom Days</span>
                  <input
                    type="radio"
                    name="mcpRetention"
                    checked={mcpDaysMode === 'custom'}
                    onChange={() => setMcpDaysMode('custom')}
                    className="text-indigo-600"
                  />
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={mcpDaysCustom}
                    onChange={(e) => {
                      setMcpDaysCustom(Math.max(1, parseInt(e.target.value) || 1));
                      setMcpDaysMode('custom');
                    }}
                    className="w-20 px-2 py-1 text-xs border border-slate-300 rounded bg-white font-bold"
                  />
                  <span className="text-xs text-slate-500">days</span>
                </div>
              </label>
            </div>
          </CardContent>
        </Card>

        {/* 3. Audit & Governance Logs */}
        <Card className="border-slate-200">
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-md bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Audit & Governance Logs</h4>
                  <span className="text-xs text-slate-500">Approvals, policy evaluations, and security trail records</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                  {stats.auditCount} logs recorded
                </span>
                <button
                  type="button"
                  onClick={() => handlePurgeCategory('audit')}
                  disabled={purgingCategory !== null || stats.auditCount === 0}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 transition-colors disabled:opacity-40"
                >
                  {purgingCategory === 'audit' ? 'Purging...' : 'Purge Now'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className={`p-3.5 rounded-xl border-2 cursor-pointer flex flex-col justify-between gap-2 transition-all ${
                auditDaysMode === 'inherit' ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Inherit Admin Default</span>
                  <input
                    type="radio"
                    name="auditRetention"
                    checked={auditDaysMode === 'inherit'}
                    onChange={() => setAuditDaysMode('inherit')}
                    className="text-indigo-600"
                  />
                </div>
                <span className="text-xs text-slate-500">{adminDefaultDays} Days retention</span>
              </label>

              <label className={`p-3.5 rounded-xl border-2 cursor-pointer flex flex-col justify-between gap-2 transition-all ${
                auditDaysMode === 'zero' ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Zero-Data Retention</span>
                  <input
                    type="radio"
                    name="auditRetention"
                    checked={auditDaysMode === 'zero'}
                    onChange={() => setAuditDaysMode('zero')}
                    className="text-indigo-600"
                  />
                </div>
                <span className="text-xs text-slate-500">Never persist / delete immediately</span>
              </label>

              <label className={`p-3.5 rounded-xl border-2 cursor-pointer flex flex-col justify-between gap-2 transition-all ${
                auditDaysMode === 'custom' ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Custom Days</span>
                  <input
                    type="radio"
                    name="auditRetention"
                    checked={auditDaysMode === 'custom'}
                    onChange={() => setAuditDaysMode('custom')}
                    className="text-indigo-600"
                  />
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={auditDaysCustom}
                    onChange={(e) => {
                      setAuditDaysCustom(Math.max(1, parseInt(e.target.value) || 1));
                      setAuditDaysMode('custom');
                    }}
                    className="w-20 px-2 py-1 text-xs border border-slate-300 rounded bg-white font-bold"
                  />
                  <span className="text-xs text-slate-500">days</span>
                </div>
              </label>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Immediate Purge and Save Section */}
      <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
        <label className="flex items-center gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={purgeExistingNow}
            onChange={(e) => setPurgeExistingNow(e.target.checked)}
            className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
          />
          <span className="text-xs font-semibold text-slate-700">
            Apply these retention rules immediately to all existing stored historical data
          </span>
        </label>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-slate-200">
          <Button
            onClick={() => handleSaveSettings()}
            disabled={saving}
            className="w-full sm:w-auto px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2"
          >
            {saving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Saving Policy...
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                Save Privacy Settings
              </>
            )}
          </Button>

          {/* Danger Zone: Purge Everything */}
          <div className="w-full sm:w-auto flex items-center gap-2">
            {!confirmPurgeAll ? (
              <Button
                variant="outline"
                onClick={() => setConfirmPurgeAll(true)}
                className="w-full sm:w-auto text-xs font-bold text-rose-600 border-rose-200 hover:bg-rose-50 hover:border-rose-300 flex items-center justify-center gap-2"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Wipe All My Data
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-rose-700 font-bold">Confirm wipe?</span>
                <Button
                  onClick={() => handlePurgeCategory('all')}
                  disabled={purgingCategory !== null}
                  className="px-3 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white font-bold"
                >
                  {purgingCategory === 'all' ? 'Wiping...' : 'Yes, Delete Everything'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setConfirmPurgeAll(false)}
                  className="px-2.5 py-1.5 text-xs font-bold"
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
