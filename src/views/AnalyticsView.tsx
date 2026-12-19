import React, { useState, useEffect, useMemo } from 'react';
import { 
  BarChart3, 
  TrendingUp, 
  Zap, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Search, 
  Download, 
  RefreshCw, 
  ArrowUpDown, 
  ShieldCheck, 
  Server, 
  Wrench, 
  Activity, 
  AlertTriangle, 
  ChevronLeft, 
  ChevronRight, 
  X,
  FileText,
  Shield,
  Layers,
  Calendar,
  Sparkles,
  ArrowUpRight,
  Filter,
  Check,
  HardDrive
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  BarChart,
  Bar,
  XAxis, 
  YAxis, 
  Tooltip, 
  Legend, 
  CartesianGrid, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { getIntegrationIcon } from '../utils/icons';
import { PageHeader } from '../components/layout/PageHeader';
import type { LifetimeAnalyticsData, LifetimeToolRecord } from '../types';

interface AnalyticsViewProps {
  onViewChange?: (view: any) => void;
  isAdmin?: boolean;
}

export function AnalyticsView({ onViewChange, isAdmin: propIsAdmin }: AnalyticsViewProps) {
  const [data, setData] = useState<LifetimeAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  // Admin status check: prop takes precedence if passed, otherwise from verified backend payload
  const isEffectiveAdmin = useMemo(() => {
    if (typeof propIsAdmin === 'boolean') return propIsAdmin;
    return Boolean(data?.isAdmin);
  }, [propIsAdmin, data?.isAdmin]);

  // Filters & Scope: regular users are strictly constrained to 'user'
  const [scope, setScope] = useState<'user' | 'all'>('user');
  const [timeFilter, setTimeFilter] = useState<'all' | '30d' | '7d' | '24h'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'healthy' | 'errors' | 'high_volume'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Table Sorting
  const [sortField, setSortField] = useState<keyof LifetimeToolRecord>('totalCalls');
  const [sortAsc, setSortAsc] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Detailed Modal
  const [selectedTool, setSelectedTool] = useState<LifetimeToolRecord | null>(null);

  const getAuthHeaders = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
  });

  const fetchAnalytics = async (currentScope = scope) => {
    setLoading(true);
    setError(null);
    try {
      // Non-admins can strictly only fetch their own user analytics
      const activeScope = isEffectiveAdmin ? currentScope : 'user';
      const res = await fetch(`/api/analytics?scope=${activeScope}`, {
        headers: getAuthHeaders()
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP error ${res.status}`);
      }
      const json: LifetimeAnalyticsData = await res.json();
      setData(json);
    } catch (err: any) {
      console.error('Failed to fetch analytics:', err);
      setError(err.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const activeScope = isEffectiveAdmin ? scope : 'user';
      const res = await fetch(`/api/analytics/sync?scope=${activeScope}`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        setNotification('Successfully synchronized lifetime numbers from audit logs!');
        await fetchAnalytics(activeScope);
      } else {
        const d = await res.json().catch(() => ({}));
        setNotification('Sync failed: ' + (d.error || 'Server error'));
      }
    } catch (e: any) {
      setNotification('Sync failed: ' + e.message);
    } finally {
      setSyncing(false);
      setTimeout(() => setNotification(null), 4000);
    }
  };

  useEffect(() => {
    // If user is not admin, guarantee scope is always locked to 'user'
    if (!isEffectiveAdmin && scope !== 'user') {
      setScope('user');
      return;
    }
    fetchAnalytics(scope);
  }, [scope, isEffectiveAdmin]);

  // Sorting helper
  const handleSort = (field: keyof LifetimeToolRecord) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
    setCurrentPage(1);
  };

  // Filter and sort tools
  const processedTools = useMemo(() => {
    if (!data || !data.tools) return [];

    return data.tools
      .filter((tool) => {
        // Search filter
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          if (!tool.toolName.toLowerCase().includes(q)) {
            return false;
          }
        }

        // Status filter
        if (statusFilter === 'healthy') {
          if (tool.failedCalls > 0 || tool.successRate < 95) return false;
        } else if (statusFilter === 'errors') {
          if (tool.failedCalls === 0) return false;
        } else if (statusFilter === 'high_volume') {
          if (tool.totalCalls < 5) return false;
        }

        return true;
      })
      .sort((a, b) => {
        let valA: any = a[sortField];
        let valB: any = b[sortField];

        if (typeof valA === 'string') {
          valA = valA.toLowerCase();
          valB = (valB || '').toLowerCase();
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }

        valA = Number(valA || 0);
        valB = Number(valB || 0);
        return sortAsc ? valA - valB : valB - valA;
      });
  }, [data, searchQuery, statusFilter, sortField, sortAsc]);

  // Paginated tools
  const totalPages = Math.ceil(processedTools.length / pageSize) || 1;
  const paginatedTools = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return processedTools.slice(start, start + pageSize);
  }, [processedTools, currentPage, pageSize]);

  // Export CSV
  const handleExportCSV = () => {
    if (!data || !data.tools) return;
    const headers = ['Tool Name', 'Total Calls', 'Success Calls', 'Failed Calls', 'Blocked Calls', 'Success Rate %', 'Avg Duration (ms)', 'Min Duration (ms)', 'Max Duration (ms)', 'First Used', 'Last Used', 'Last Status'];
    const rows = data.tools.map(t => [
      `"${t.toolName}"`,
      t.totalCalls,
      t.successCalls,
      t.failedCalls,
      t.blockedCalls,
      t.successRate,
      t.avgDurationMs,
      t.minDurationMs,
      t.maxDurationMs,
      `"${t.firstUsedAt || ''}"`,
      `"${t.lastUsedAt || ''}"`,
      `"${t.lastStatus || ''}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `lifetime_analytics_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Status Colors for Pie
  const statusPieData = useMemo(() => {
    if (!data) return [];
    return [
      { name: 'Successful', value: data.summary.lifetimeSuccess || 0, color: '#10b981' },
      { name: 'Failed', value: data.summary.lifetimeFailed || 0, color: '#f43f5e' },
      { name: 'Blocked / Guarded', value: data.summary.lifetimeBlocked || 0, color: '#f59e0b' }
    ].filter(item => item.value > 0);
  }, [data]);

  // Filtered timeline data according to timeFilter
  const chartTimeline = useMemo(() => {
    if (!data || !data.timeline) return [];
    if (timeFilter === 'all') return data.timeline;
    
    const now = new Date();
    let days = 30;
    if (timeFilter === '7d') days = 7;
    if (timeFilter === '24h') days = 1;

    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    return data.timeline.filter(t => new Date(t.date) >= cutoff);
  }, [data, timeFilter]);

  const formatRelativeTime = (dateStr: string) => {
    if (!dateStr) return 'Never';
    const date = new Date(dateStr);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="w-full space-y-6 pb-16">
      {/* Top Header */}
      <PageHeader
        title="Lifetime Analytics & Calculations"
        description={isEffectiveAdmin && scope === 'all'
          ? 'System-wide lifetime execution metrics aggregated across all active accounts and tools.'
          : 'Permanent execution metrics and calculations aggregated from your account activity.'}
        badge="Zero Data Retained"
        badgeVariant="brand"
        icon={<BarChart3 className="w-5 h-5 text-indigo-600" />}
        actions={
          <div className="flex items-center gap-2.5 relative z-10 flex-wrap">
            {isEffectiveAdmin && (
              <div className="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-200/90 shadow-2xs">
                <button
                  onClick={() => setScope('user')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    scope === 'user' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  My Account
                </button>
                <button
                  onClick={() => setScope('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    scope === 'all' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Users
                </button>
              </div>
            )}

            {isEffectiveAdmin && onViewChange && (
              <button
                onClick={() => onViewChange('admin-analytics')}
                className="flex items-center gap-1.5 px-3 py-2 border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer"
                title="Open Platform Funnel & KPI Analytics"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                <span>KPIs &amp; Funnel</span>
              </button>
            )}

            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3 py-2 border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer"
              title="Download lifetime metrics CSV"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export CSV</span>
            </button>

            <button
              onClick={handleSync}
              disabled={syncing}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
              title="Recalculate lifetime numbers from all audit logs in database"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Sync Logs'}</span>
            </button>
          </div>
        }
      />

      {notification && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-medium flex items-center justify-between shadow-2xs animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{notification}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-emerald-600 hover:text-emerald-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-medium flex items-center gap-2 shadow-2xs">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Major Numbers & Calculations Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Total Calls */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono">Lifetime Calls</span>
            <span className="p-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
              <Zap className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-black tracking-tight text-slate-900 font-mono">
              {loading ? '...' : (data?.summary.lifetimeCalls ?? 0).toLocaleString()}
            </div>
            <div className="flex items-center gap-2 mt-2 text-xs font-medium">
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> {(data?.summary.lifetimeSuccess ?? 0).toLocaleString()} success
              </span>
              <span className="text-slate-300 font-bold">•</span>
              <span className="text-rose-700 font-bold flex items-center gap-1">
                <XCircle className="w-3.5 h-3.5 text-rose-600" /> {(data?.summary.lifetimeFailed ?? 0).toLocaleString()} failed
              </span>
            </div>
          </div>
        </div>

        {/* Metric 2: Success Rate */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono">Success Rate</span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-black tracking-tight text-emerald-600 font-mono">
              {loading ? '...' : `${data?.summary.successRate ?? 100}%`}
            </div>
            <div className="w-full bg-slate-100 h-2 rounded-full mt-3 overflow-hidden border border-slate-200/60">
              <div 
                className="bg-emerald-500 h-full rounded-full transition-all duration-500" 
                style={{ width: `${Math.min(100, Math.max(0, data?.summary.successRate ?? 100))}%` }}
              />
            </div>
            <p className="text-xs text-slate-600 mt-2 font-medium">
              Failure rate: <strong className="text-rose-600 font-bold">{data?.summary.errorRate ?? 0}%</strong>
            </p>
          </div>
        </div>

        {/* Metric 3: Average Latency */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono">Avg Latency</span>
            <span className="p-2 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-black tracking-tight text-indigo-600 font-mono">
              {loading ? '...' : `${data?.summary.avgDurationMs ?? 0} ms`}
            </div>
            <div className="flex items-center gap-2 mt-2 text-xs text-slate-600 font-medium">
              <span>Total Active Tools: <strong className="text-slate-900 font-bold">{data?.summary.uniqueToolsUsed ?? 0}</strong></span>
            </div>
          </div>
        </div>

        {/* Metric 4: Protection & Guardrails */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono">Protected Calls</span>
            <span className="p-2 rounded-xl bg-amber-50 text-amber-600 border border-amber-100">
              <Shield className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-black tracking-tight text-amber-600 font-mono">
              {loading ? '...' : (data?.summary.lifetimeBlocked ?? 0).toLocaleString()}
            </div>
            <div className="text-xs text-slate-600 mt-2 font-medium">
              <span>First Recorded: <strong className="text-slate-900 font-semibold">{data?.summary.firstActivityAt ? new Date(data.summary.firstActivityAt).toLocaleDateString() : 'N/A'}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Visual Calculations: Timeline Chart + Status Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Timeline Area Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="p-5 pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                Execution Volume & Success Trend Over Time
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Calculated daily throughput preserved permanently in database</p>
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80 text-xs">
              <button
                onClick={() => setTimeFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${timeFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}`}
              >
                All
              </button>
              <button
                onClick={() => setTimeFilter('30d')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${timeFilter === '30d' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}`}
              >
                30d
              </button>
              <button
                onClick={() => setTimeFilter('7d')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${timeFilter === '7d' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}`}
              >
                7d
              </button>
            </div>
          </div>
          <div className="p-5">
            {chartTimeline.length > 0 ? (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartTimeline} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="callsGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.25}/>
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.0}/>
                      </linearGradient>
                      <linearGradient id="successGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.25}/>
                        <stop offset="95%" stopColor="#059669" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis stroke="#64748b" tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '0.75rem', fontSize: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}
                      itemStyle={{ color: '#0f172a', fontWeight: 600 }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px', color: '#334155' }} />
                    <Area type="monotone" dataKey="calls" name="Total Calls" stroke="#2563eb" strokeWidth={2} fillOpacity={1} fill="url(#callsGrad)" />
                    <Area type="monotone" dataKey="success" name="Successful" stroke="#059669" strokeWidth={2} fillOpacity={1} fill="url(#successGrad)" />
                    <Area type="monotone" dataKey="failed" name="Failed" stroke="#e11d48" strokeWidth={2} fill="transparent" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[280px] flex flex-col items-center justify-center text-slate-500 text-xs">
                <BarChart3 className="w-10 h-10 mb-2 text-slate-300" />
                <p className="font-medium text-slate-600">No historical volume data available for selected period.</p>
                <button onClick={handleSync} className="mt-3 px-3 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-2xs">
                  Sync From Audit Logs
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 24-Hour Diurnal Activity */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col">
          <div className="p-5 pb-3 border-b border-slate-100">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-600" />
              24-Hour Invocation Cycle
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Execution density aggregated across hours of the day</p>
          </div>
          <div className="p-5 flex-1 flex flex-col justify-center">
            {data?.hourlyDistribution && data.hourlyDistribution.some(h => h.calls > 0) ? (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.hourlyDistribution} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="hour" stroke="#64748b" tick={{ fontSize: 10, fill: '#475569' }} interval={3} />
                    <YAxis stroke="#64748b" tick={{ fontSize: 10, fill: '#475569' }} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '0.75rem', fontSize: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}
                      itemStyle={{ color: '#0f172a', fontWeight: 600 }}
                    />
                    <Bar dataKey="calls" name="Invocations" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[260px] flex flex-col items-center justify-center text-slate-400 text-xs">
                <Clock className="w-10 h-10 mb-2 text-slate-300" />
                <p className="text-slate-500 font-medium">No 24-hour distribution records yet.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Section: Sortable DataTable with All Major Numbers & Details */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Wrench className="w-5 h-5 text-blue-600" />
              <h3 className="text-base font-bold text-slate-900">
                All Tools Lifetime Metrics & Calculations
              </h3>
              <span className="border border-slate-200 bg-slate-100 text-slate-700 font-mono text-xs font-bold px-2 py-0.5 rounded-full">
                {processedTools.length} {processedTools.length === 1 ? 'Tool' : 'Tools'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Click any column header to sort. Click any row or 'Details' to inspect complete lifetime telemetry.
            </p>
          </div>

          {/* Search & Filters */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="relative min-w-[240px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search tools by name..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-8 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-200/80 text-xs">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${statusFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}`}
              >
                All
              </button>
              <button
                onClick={() => setStatusFilter('healthy')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${statusFilter === 'healthy' ? 'bg-white text-emerald-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}`}
              >
                100% Health
              </button>
              <button
                onClick={() => setStatusFilter('errors')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${statusFilter === 'errors' ? 'bg-white text-rose-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}`}
              >
                Has Errors
              </button>
            </div>
          </div>
        </div>

        <div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-slate-600 font-mono text-[11px] uppercase tracking-wider font-bold">
                  <th 
                    onClick={() => handleSort('toolName')}
                    className="py-3 px-4 cursor-pointer hover:text-slate-900 select-none"
                  >
                    <div className="flex items-center gap-1.5">
                      Tool Name
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('totalCalls')}
                    className="py-3 px-3 cursor-pointer hover:text-slate-900 select-none text-right"
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      Total Calls
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('successCalls')}
                    className="py-3 px-3 cursor-pointer hover:text-slate-900 select-none text-right"
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      Success
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('failedCalls')}
                    className="py-3 px-3 cursor-pointer hover:text-slate-900 select-none text-right"
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      Failures
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('successRate')}
                    className="py-3 px-3 cursor-pointer hover:text-slate-900 select-none text-center"
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      Success Rate
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('avgDurationMs')}
                    className="py-3 px-3 cursor-pointer hover:text-slate-900 select-none text-right"
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      Avg Latency
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th className="py-3 px-3 text-slate-600 text-center font-bold">
                    Min / Max
                  </th>
                  <th 
                    onClick={() => handleSort('lastUsedAt')}
                    className="py-3 px-4 cursor-pointer hover:text-slate-900 select-none text-right"
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      Last Execution
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th className="py-3 px-4 text-center font-bold text-slate-600">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedTools.length > 0 ? (
                  paginatedTools.map((tool) => {
                    return (
                      <tr 
                        key={tool.toolName}
                        onClick={() => setSelectedTool(tool)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                      >
                        {/* Tool Logo & Name */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-200/80 shadow-2xs flex items-center justify-center shrink-0 p-1.5">
                              {getIntegrationIcon(tool.toolName, 'integration', undefined, "w-4 h-4 object-contain")}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors font-mono text-xs">
                                {tool.toolName}
                              </div>
                              <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                                {tool.lastStatus ? (
                                  <span className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded font-semibold ${
                                    tool.lastStatus.toLowerCase().includes('success') || tool.lastStatus.toLowerCase().includes('approved')
                                      ? 'text-emerald-700 bg-emerald-50 border border-emerald-200/60'
                                      : 'text-rose-700 bg-rose-50 border border-rose-200/60'
                                  }`}>
                                    {tool.lastStatus}
                                  </span>
                                ) : (
                                  <span>Active</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Total Calls */}
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 text-sm">
                          {tool.totalCalls.toLocaleString()}
                        </td>

                        {/* Success Calls */}
                        <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700">
                          {tool.successCalls.toLocaleString()}
                        </td>

                        {/* Failed Calls */}
                        <td className="py-3 px-3 text-right font-mono font-bold">
                          {tool.failedCalls > 0 ? (
                            <span className="text-rose-700">{tool.failedCalls.toLocaleString()}</span>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>

                        {/* Success Rate */}
                        <td className="py-3 px-3 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-md font-mono font-bold text-[11px] ${
                              tool.successRate >= 95 
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                                : tool.successRate >= 80
                                ? 'bg-amber-50 text-amber-700 border border-amber-200/70'
                                : 'bg-rose-50 text-rose-700 border border-rose-200/70'
                            }`}>
                              {tool.successRate}%
                            </span>
                          </div>
                        </td>

                        {/* Avg Duration */}
                        <td className="py-3 px-3 text-right font-mono font-medium text-slate-800">
                          <span className={`${tool.avgDurationMs > 2000 ? 'text-amber-700 font-bold' : 'text-slate-800'}`}>
                            {tool.avgDurationMs} ms
                          </span>
                        </td>

                        {/* Min / Max */}
                        <td className="py-3 px-3 text-center font-mono text-[11px] text-slate-500 font-medium">
                          {tool.minDurationMs} - {tool.maxDurationMs} ms
                        </td>

                        {/* Last Invoked */}
                        <td className="py-3 px-4 text-right text-slate-600 text-xs">
                          <div className="text-slate-900 font-semibold">{formatRelativeTime(tool.lastUsedAt)}</div>
                          <div className="text-[10px] text-slate-400">{new Date(tool.lastUsedAt).toLocaleDateString()}</div>
                        </td>

                        {/* Action */}
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTool(tool);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:text-blue-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-2xs transition-all cursor-pointer"
                          >
                            Details
                            <ArrowUpRight className="w-3 h-3 text-slate-400 group-hover:text-blue-600" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500 text-xs">
                      <Wrench className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                      <p className="text-sm font-semibold text-slate-700">No tool metrics found</p>
                      <p className="text-xs text-slate-500 mt-1">
                        {searchQuery ? 'Try clearing your search filters' : 'Execute any tool to populate lifetime metrics'}
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between text-xs text-slate-600">
              <div>
                Showing <strong>{(currentPage - 1) * pageSize + 1}</strong> to <strong>{Math.min(currentPage * pageSize, processedTools.length)}</strong> of <strong>{processedTools.length}</strong> tools
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(p => p - 1)}
                  className="p-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-lg shadow-2xs disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 font-mono font-bold text-slate-800">
                  {currentPage} / {totalPages}
                </span>
                <button
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage(p => p + 1)}
                  className="p-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-lg shadow-2xs disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Deep-Dive Tool Details Modal */}
      {selectedTool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur-xs z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs flex items-center justify-center shrink-0 p-2">
                  {getIntegrationIcon(selectedTool.toolName, 'integration', undefined, "w-5 h-5 object-contain")}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 font-mono">{selectedTool.toolName}</h3>
                  <p className="text-xs text-slate-500">Detailed Lifetime Telemetry & Calculations</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedTool(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 flex-1">
              {/* Storage Notice */}
              <div className="p-3.5 bg-blue-50 border border-blue-200/70 rounded-xl text-blue-900 text-xs flex items-center gap-2.5">
                <HardDrive className="w-4 h-4 shrink-0 text-blue-600" />
                <span>
                  Permanent execution metrics. These counters survive audit log rotations and zero-data retention policies.
                </span>
              </div>

              {/* Numerical Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                  <div className="text-[11px] font-mono text-slate-500 uppercase font-bold">Lifetime Calls</div>
                  <div className="text-2xl font-black text-slate-900 font-mono mt-1">{selectedTool.totalCalls.toLocaleString()}</div>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                  <div className="text-[11px] font-mono text-slate-500 uppercase font-bold">Success Rate</div>
                  <div className="text-2xl font-black text-emerald-600 font-mono mt-1">{selectedTool.successRate}%</div>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                  <div className="text-[11px] font-mono text-slate-500 uppercase font-bold">Avg Latency</div>
                  <div className="text-2xl font-black text-indigo-600 font-mono mt-1">{selectedTool.avgDurationMs} ms</div>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                  <div className="text-[11px] font-mono text-slate-500 uppercase font-bold">Failures</div>
                  <div className="text-2xl font-black text-rose-600 font-mono mt-1">{selectedTool.failedCalls.toLocaleString()}</div>
                </div>
              </div>

              {/* Latency Bounds */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-600 font-medium">Fastest Invocations (Min Latency):</span>
                  <span className="ml-2 font-mono font-bold text-emerald-700">{selectedTool.minDurationMs} ms</span>
                </div>
                <div className="h-4 w-px bg-slate-200" />
                <div>
                  <span className="text-xs text-slate-600 font-medium">Peak Latency (Max Duration):</span>
                  <span className="ml-2 font-mono font-bold text-amber-700">{selectedTool.maxDurationMs} ms</span>
                </div>
              </div>

              {/* Daily breakdown chart for this tool if available */}
              {selectedTool.dailyMetrics && Object.keys(selectedTool.dailyMetrics).length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider font-mono mb-2">Daily Execution Volume</h4>
                  <div className="h-44 w-full bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart 
                        data={Object.entries(selectedTool.dailyMetrics).map(([date, v]) => ({ date, calls: v.calls, success: v.success, failed: v.failed }))}
                        margin={{ top: 5, right: 5, left: -20, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10, fill: '#475569' }} />
                        <YAxis stroke="#64748b" tick={{ fontSize: 10, fill: '#475569' }} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '0.5rem', fontSize: '11px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }} 
                          itemStyle={{ color: '#0f172a', fontWeight: 600 }}
                        />
                        <Bar dataKey="success" name="Success" fill="#059669" stackId="a" radius={[0, 0, 0, 0]} />
                        <Bar dataKey="failed" name="Failed" fill="#e11d48" stackId="a" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Milestones & Timestamps */}
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <span className="text-slate-600 font-medium">First Recorded Execution:</span>
                  <span className="font-mono text-slate-900 font-semibold">
                    {selectedTool.firstUsedAt ? new Date(selectedTool.firstUsedAt).toLocaleString() : 'N/A'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <span className="text-slate-600 font-medium">Most Recent Execution:</span>
                  <span className="font-mono text-slate-900 font-semibold">
                    {selectedTool.lastUsedAt ? new Date(selectedTool.lastUsedAt).toLocaleString() : 'N/A'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <span className="text-slate-600 font-medium">Last Status Result:</span>
                  <span className="font-mono font-bold text-slate-900">
                    {selectedTool.lastStatus || 'Success'}
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 flex justify-end bg-slate-50/80 sticky bottom-0">
              <button
                onClick={() => setSelectedTool(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
