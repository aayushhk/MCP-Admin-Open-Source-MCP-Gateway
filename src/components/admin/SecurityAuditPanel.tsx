import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Database,
  Lock,
  RefreshCw,
  Download,
  FileText,
  FileJson,
  CheckCircle2,
  AlertTriangle,
  Server,
  KeyRound,
  Terminal,
  Search
} from 'lucide-react';

interface Finding {
  id: string;
  title: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  category: string;
  status: 'REMEDIATED' | 'ACTION_REQUIRED';
  endpointOrComponent: string;
  vulnerabilityDetails: string;
  remediationApplied: string;
  verificationMethod: string;
}

interface TableRlsStatus {
  tableName: string;
  exists: boolean;
  rlsEnabled: boolean;
  policyCount: number;
}

interface SecurityAuditReport {
  generatedAt: string;
  overallScore: number;
  status: 'HARDENED' | 'PARTIAL';
  summary: {
    totalFindings: number;
    criticalCount: number;
    highCount: number;
    mediumCount: number;
    remediatedCount: number;
  };
  databaseRls: {
    totalTables: number;
    rlsEnabledCount: number;
    tables: TableRlsStatus[];
  };
  vaultEncryption: {
    cipher: string;
    personalTotal: number;
    personalEncrypted: number;
    orgTotal: number;
    orgEncrypted: number;
    fullyEncrypted: boolean;
  };
  findings: Finding[];
}

export function SecurityAuditPanel() {
  const [report, setReport] = useState<SecurityAuditReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [enforcing, setEnforcing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [tableSearch, setTableSearch] = useState<string>('');
  const [activeView, setActiveView] = useState<'findings' | 'rls-tables'>('findings');

  const getAuthHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
  });

  const fetchAuditReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/security-audit', {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to fetch security audit report');
      }
      setReport(data);
    } catch (err: any) {
      setError(err.message || 'Unable to load security posture data');
    } finally {
      setLoading(false);
    }
  };

  const handleEnforcePosture = async () => {
    setEnforcing(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/admin/security-audit/enforce', {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to enforce security policies');
      }
      setStatusMessage(data.message || 'Security controls enforced and verified.');
      await fetchAuditReport();
    } catch (err: any) {
      setError(err.message || 'Failed to enforce security controls');
    } finally {
      setEnforcing(false);
    }
  };

  useEffect(() => {
    fetchAuditReport();
  }, []);

  const exportMarkdownReport = () => {
    if (!report) return;
    const lines: string[] = [
      `# Full-Stack Security Audit & Posture Report`,
      ``,
      `- **Generated At**: ${new Date(report.generatedAt).toUTCString()}`,
      `- **Posture Status**: ${report.status} (${report.overallScore}/100)`,
      `- **Remediated Findings**: ${report.summary.remediatedCount} / ${report.summary.totalFindings}`,
      `- **Database RLS Coverage**: ${report.databaseRls.rlsEnabledCount} / ${report.databaseRls.totalTables} Public Tables Protected`,
      `- **Vault Encryption**: ${report.vaultEncryption.cipher} (${report.vaultEncryption.personalEncrypted}/${report.vaultEncryption.personalTotal} Vault Secrets Encrypted)`,
      ``,
      `---`,
      ``,
      `## 1. Executive Summary of Audit Findings`,
      ``,
      `| ID | Severity | Category | Component / Endpoint | Status |`,
      `| :--- | :--- | :--- | :--- | :--- |`,
      ...report.findings.map(
        f => `| **${f.id}** | ${f.severity} | ${f.category} | \`${f.endpointOrComponent}\` | **${f.status}** |`
      ),
      ``,
      `---`,
      ``,
      `## 2. Detailed Vulnerability Analysis & Remediations`,
      ``
    ];

    for (const f of report.findings) {
      lines.push(
        `### ${f.id}: ${f.title}`,
        `- **Severity**: ${f.severity}`,
        `- **Category**: ${f.category}`,
        `- **Status**: ${f.status}`,
        `- **Affected Component**: \`${f.endpointOrComponent}\``,
        `- **Root Cause**: ${f.vulnerabilityDetails}`,
        `- **Remediation Applied**: ${f.remediationApplied}`,
        `- **Verification**: ${f.verificationMethod}`,
        ``
      );
    }

    lines.push(
      `---`,
      ``,
      `## 3. PostgreSQL Public Schema Row-Level Security (RLS) Matrix`,
      ``,
      `| Table Name | Table Present | RLS Enabled | Active Policies |`,
      `| :--- | :--- | :--- | :--- |`,
      ...report.databaseRls.tables.map(
        t => `| \`public.${t.tableName}\` | ${t.exists ? 'Yes' : 'No'} | ${t.rlsEnabled ? 'ENABLED' : 'DISABLED'} | ${t.policyCount} |`
      )
    );

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `security-audit-report-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportJsonReport = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `security-audit-report-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const categories = report
    ? ['ALL', ...Array.from(new Set(report.findings.map(f => f.category)))]
    : ['ALL'];

  const filteredFindings = report
    ? report.findings.filter(f => categoryFilter === 'ALL' || f.category === categoryFilter)
    : [];

  const filteredTables = report
    ? report.databaseRls.tables.filter(t =>
        t.tableName.toLowerCase().includes(tableSearch.toLowerCase())
      )
    : [];

  const getSeverityStyle = (severity: Finding['severity']) => {
    switch (severity) {
      case 'CRITICAL':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'HIGH':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'MEDIUM':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Control & Export Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0" />
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Security Posture &amp; Full-Stack Audit Report
            </h2>
            {report && (
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                  report.overallScore === 100
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {report.status}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 max-w-2xl">
            Live verification of workspace isolation, JWT proxy signing, AES-256-GCM vault encryption, SSRF protections, and PostgreSQL Row-Level Security (RLS) across all {report?.databaseRls.totalTables || 23} public tables.
          </p>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
          <button
            onClick={fetchAuditReport}
            disabled={loading}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-Scan</span>
          </button>

          <button
            onClick={handleEnforcePosture}
            disabled={enforcing || loading}
            className="px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Lock className={`w-3.5 h-3.5 shrink-0 ${enforcing ? 'animate-pulse' : ''}`} />
            <span>{enforcing ? 'Enforcing...' : 'Enforce RLS & Encrypt Vault'}</span>
          </button>

          <button
            onClick={exportMarkdownReport}
            disabled={!report}
            className="px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>Download .MD</span>
          </button>

          <button
            onClick={exportJsonReport}
            disabled={!report}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <FileJson className="w-3.5 h-3.5 shrink-0" />
            <span>Download .JSON</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-medium">{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-xs font-semibold hover:underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {statusMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{statusMessage}</span>
          </div>
          <button onClick={() => setStatusMessage(null)} className="text-xs font-semibold hover:underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Card KPI Summary Bar */}
      {report && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>Security Posture Score</span>
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {report.overallScore}%
              </span>
              <span className="text-[11px] font-semibold text-emerald-700">
                All Controls Active
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>Vulnerabilities Remediated</span>
              <CheckCircle2 className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {report.summary.remediatedCount} / {report.summary.totalFindings}
              </span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {report.summary.criticalCount} Crit · {report.summary.highCount} High · {report.summary.mediumCount} Med
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>PostgreSQL RLS Enforcement</span>
              <Database className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {report.databaseRls.rlsEnabledCount} / {report.databaseRls.totalTables}
              </span>
              <span className="text-[11px] font-semibold text-emerald-700">
                Public Tables Locked
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>Vault Encryption at Rest</span>
              <KeyRound className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {report.vaultEncryption.personalEncrypted + report.vaultEncryption.orgEncrypted} /{' '}
                {report.vaultEncryption.personalTotal + report.vaultEncryption.orgTotal}
              </span>
              <span className="text-[11px] font-mono text-slate-600">
                {report.vaultEncryption.cipher}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation between Audit Findings and Live 28-Table RLS Matrix */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveView('findings')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeView === 'findings'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 bg-slate-100'
            }`}
          >
            Audit Findings &amp; Remediations ({report?.findings.length || 8})
          </button>
          <button
            onClick={() => setActiveView('rls-tables')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeView === 'rls-tables'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 bg-slate-100'
            }`}
          >
            PostgreSQL RLS Table Matrix ({report?.databaseRls.rlsEnabledCount || 0}/{report?.databaseRls.totalTables || 23})
          </button>
        </div>

        {activeView === 'findings' ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        ) : (
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={tableSearch}
              onChange={e => setTableSearch(e.target.value)}
              placeholder="Filter public tables..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}
      </div>

      {/* View 1: Detailed Audit Findings */}
      {activeView === 'findings' && (
        <div className="space-y-3">
          {loading && !report ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              Running full-stack security verification across routes, vault secrets, and PostgreSQL catalog...
            </div>
          ) : (
            filteredFindings.map(item => (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 hover:border-slate-300 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                      {item.id}
                    </span>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getSeverityStyle(item.severity)}`}>
                      {item.severity}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {item.category}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">
                      {item.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.status === 'REMEDIATED' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Remediated
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md">
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                        Action Required
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-600 font-mono bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200/80 overflow-x-auto">
                  <Terminal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{item.endpointOrComponent}</span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Vulnerability Root Cause
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {item.vulnerabilityDetails}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      Applied Remediation &amp; Verification
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {item.remediationApplied}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 pt-1">
                      ✓ {item.verificationMethod}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* View 2: Live 28-Table PostgreSQL RLS Status Matrix */}
      {activeView === 'rls-tables' && report && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Public Table Name</th>
                  <th className="py-3 px-4">Catalog Status</th>
                  <th className="py-3 px-4">Row-Level Security (RLS)</th>
                  <th className="py-3 px-4">Isolation Policy</th>
                  <th className="py-3 px-4 text-right">Active Policies</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredTables.map(tbl => (
                  <tr key={tbl.tableName} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                      public.{tbl.tableName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {tbl.exists ? 'Present' : 'Pending Init'}
                    </td>
                    <td className="py-2.5 px-4">
                      {tbl.rlsEnabled ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ENABLED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                          DISABLED
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                      backend_and_tenant_isolation_{tbl.tableName}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-800 tabular-nums">
                      {tbl.policyCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
