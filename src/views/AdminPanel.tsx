import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import {
  Database,
  Shield,
  AlertTriangle,
  Check,
  ShieldCheck,
  Boxes,
} from 'lucide-react';
import { ActivepiecesManager } from '../components/admin/ActivepiecesManager';
import { SecurityAuditPanel } from '../components/admin/SecurityAuditPanel';
import { PageHeader } from '../components/layout/PageHeader';

export function AdminPanel() {
  const [activeTab, setActiveTab] = useState<'security-audit' | 'activepieces' | 'retention'>('security-audit');

  const [logRetentionDays, setLogRetentionDays] = useState<string>('never');
  const [retentionSuccess, setRetentionSuccess] = useState<string | null>(null);
  const [retentionError, setRetentionError] = useState<string | null>(null);
  const [isRetentionSubmitting, setIsRetentionSubmitting] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/admin/settings');
      if (res.ok) {
        const data = await res.json();
        if (data.log_retention_days) {
          setLogRetentionDays(data.log_retention_days);
        }
      }
    } catch (e) {
      console.error('Error fetching settings:', e);
    }
  };

  const handleUpdateRetention = async (e: React.FormEvent) => {
    e.preventDefault();
    setRetentionSuccess(null);
    setRetentionError(null);
    setIsRetentionSubmitting(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'log_retention_days', value: logRetentionDays }),
      });
      const data = await res.json();
      if (res.ok) {
        setRetentionSuccess('Updated global log retention policy.');
      } else {
        setRetentionError(data.error || 'Failed to update settings');
      }
    } catch {
      setRetentionError('Network error updating settings');
    } finally {
      setIsRetentionSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      <PageHeader
        title="System"
        description="Inspect security posture, manage Activepieces connector packages, and configure global log retention."
        badge="Self-Hosted"
        badgeVariant="brand"
        icon={<Shield className="w-5 h-5 text-indigo-600" />}
      />

      {/* System Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100/90 rounded-xl border border-slate-200/80 overflow-x-auto w-full sm:w-fit">
        <button
          onClick={() => setActiveTab('security-audit')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'security-audit'
              ? 'bg-white text-indigo-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          Security Audit
        </button>

        <button
          onClick={() => setActiveTab('activepieces')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'activepieces'
              ? 'bg-white text-indigo-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Boxes className="w-3.5 h-3.5 text-violet-600" />
          Activepieces Store
        </button>

        <button
          onClick={() => setActiveTab('retention')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'retention'
              ? 'bg-white text-indigo-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Database className="w-3.5 h-3.5 text-indigo-600" />
          Log Retention
        </button>
      </div>

      {activeTab === 'security-audit' && <SecurityAuditPanel />}

      {activeTab === 'activepieces' && <ActivepiecesManager />}

      {activeTab === 'retention' && (
        <Card className="border-slate-200 shadow-sm max-w-xl">
          <CardHeader className="bg-slate-50/50 border-b border-slate-100">
            <CardTitle className="text-base font-semibold flex items-center gap-2 text-slate-900">
              <Database className="w-5 h-5 text-indigo-600" />
              Global Log Retention Policy
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={handleUpdateRetention} className="space-y-4">
              {retentionError && (
                <div className="p-3 bg-rose-50 border border-rose-100 rounded-lg text-rose-700 text-xs flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                  <span>{retentionError}</span>
                </div>
              )}
              {retentionSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-lg text-emerald-700 text-xs flex items-start gap-1.5">
                  <Check className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
                  <span>{retentionSuccess}</span>
                </div>
              )}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Auto-clear audit &amp; MCP logs</label>
                <select
                  value={logRetentionDays}
                  onChange={(e) => setLogRetentionDays(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-semibold"
                >
                  <option value="never">Never (Keep Forever)</option>
                  <option value="7">After 7 days</option>
                  <option value="15">After 15 days</option>
                  <option value="30">After 30 days</option>
                </select>
              </div>
              <Button
                type="submit"
                disabled={isRetentionSubmitting}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2 justify-center font-bold cursor-pointer transition-colors"
              >
                {isRetentionSubmitting ? 'Saving...' : 'Update Retention'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
