import React, { useState, useEffect } from 'react';
import { Shield, CheckCircle2, AlertCircle, Lock, Server, ArrowRight, Loader2, ExternalLink, Layers } from 'lucide-react';

interface OAuthContextInfo {
  valid: boolean;
  error?: string;
  clientId?: string;
  clientName?: string;
  clientLogo?: string;
  clientUri?: string;
  redirectUri?: string;
  redirectHost?: string;
  scopes?: string[];
  isCimd?: boolean;
}

interface McpServerOption {
  id: string;
  name: string;
  config?: { isDeployed?: boolean };
}

export function OAuthAuthorizeView() {
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const clientId = params.get('client_id') || '';
  const redirectUri = params.get('redirect_uri') || '';
  const responseType = params.get('response_type') || 'code';
  const codeChallenge = params.get('code_challenge') || '';
  const codeChallengeMethod = params.get('code_challenge_method') || 'S256';
  const state = params.get('state') || '';
  const scope = params.get('scope') || 'mcp:tools';
  const resource = params.get('resource') || '';
  const requestedServerId = params.get('server_id') || 'master';

  const [ctx, setCtx] = useState<OAuthContextInfo | null>(null);
  const [loadingCtx, setLoadingCtx] = useState(true);

  const [servers, setServers] = useState<McpServerOption[]>([]);
  const [selectedServerId, setSelectedServerId] = useState<string>(requestedServerId || 'master');
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  useEffect(() => {
    const query = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: responseType,
      code_challenge: codeChallenge,
      code_challenge_method: codeChallengeMethod,
      scope,
      resource,
    });

    fetch(`/api/oauth/authorize/context?${query.toString()}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({ valid: false, error: 'Failed to validate authorization request.' }));
        setCtx(data);
      })
      .catch(() => {
        setCtx({ valid: false, error: 'Unable to reach authorization server. Please retry.' });
      })
      .finally(() => setLoadingCtx(false));
  }, [clientId, redirectUri, responseType, codeChallenge, codeChallengeMethod, scope, resource]);

  useEffect(() => {
    fetch('/api/mcp')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setServers(data);
        }
      })
      .catch(() => {});
  }, []);

  const handleApprove = async () => {
    if (!ctx?.valid) return;
    setApproving(true);
    setApproveError(null);
    try {
      const res = await fetch('/api/oauth/authorize/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
          state,
          scope,
          resource,
          server_id: selectedServerId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.redirectUrl) {
        setApproveError(data.error || 'Failed to authorize connection. Please try again.');
        setApproving(false);
        return;
      }
      window.location.href = data.redirectUrl;
    } catch (err: any) {
      setApproveError(err?.message || 'Network error while approving authorization.');
      setApproving(false);
    }
  };

  const handleDeny = () => {
    if (!ctx?.valid || !ctx.redirectUri) {
      window.location.href = '/';
      return;
    }
    try {
      const denyUrl = new URL(ctx.redirectUri);
      denyUrl.searchParams.set('error', 'access_denied');
      denyUrl.searchParams.set('error_description', 'The user declined the authorization request.');
      if (state) denyUrl.searchParams.set('state', state);
      window.location.href = denyUrl.toString();
    } catch {
      window.location.href = '/';
    }
  };

  const clientDisplayName = ctx?.clientName || 'MCP Client';
  const scopesList = ctx?.scopes && ctx.scopes.length > 0 ? ctx.scopes : ['mcp:tools'];

  const describeScope = (s: string): string => {
    switch (s) {
      case 'mcp:tools':
        return 'Discover and run tools exposed by your MCP Gateway';
      case 'mcp:read':
        return 'Read schemas, prompts, and resources from your workspace';
      case 'mcp:write':
        return 'Execute write actions through your connected integrations';
      case 'offline_access':
        return 'Stay connected automatically with refresh tokens';
      default:
        return `Access permission: ${s}`;
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-6 pb-5 border-b border-slate-800 bg-slate-900/90">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
                <Shield className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-base font-bold text-white leading-tight">MCP Admin</h1>
                <p className="text-xs text-slate-400">OAuth 2.1 Authorization</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
              <Lock className="w-3 h-3" />
              PKCE S256
            </span>
          </div>

          {!loadingCtx && ctx?.valid && (
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
              <p className="text-sm text-slate-200">
                <span className="font-semibold text-white">{clientDisplayName}</span> wants to connect to your{' '}
                <span className="font-semibold text-indigo-400">MCP Admin</span> workspace.
              </p>
              {ctx.redirectHost && (
                <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                  Redirects to <span className="font-mono text-slate-300">{ctx.redirectHost}</span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-6">
          {loadingCtx ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-400 text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
              <span>Verifying OAuth 2.1 request...</span>
            </div>
          ) : !ctx?.valid ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-red-200">Invalid Authorization Request</h2>
                  <p className="text-xs text-red-300/90 mt-1 leading-relaxed">
                    {ctx?.error || 'Missing or invalid OAuth 2.1 parameters. Please initiate the connection from ChatGPT, Claude, or your MCP client.'}
                  </p>
                </div>
              </div>
              <a
                href="/"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white transition-colors"
              >
                Return to MCP Admin
              </a>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Server className="w-3.5 h-3.5 text-indigo-400" />
                  Select MCP Workspace to Connect
                </label>
                <select
                  value={selectedServerId}
                  onChange={(e) => setSelectedServerId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="master">Master Gateway (All Connected Tools)</option>
                  {servers.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      {srv.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Layers className="w-3.5 h-3.5 text-indigo-400" />
                  Permissions requested by {clientDisplayName}
                </p>
                <ul className="space-y-2 rounded-xl bg-slate-950/60 border border-slate-800 p-3.5">
                  {scopesList.map((sc) => (
                    <li key={sc} className="flex items-start gap-2.5 text-xs text-slate-300">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{describeScope(sc)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {approveError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3.5 text-xs text-red-200 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{approveError}</span>
                </div>
              )}

              <div className="flex flex-col gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={approving}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {approving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Connecting to {clientDisplayName}...</span>
                    </>
                  ) : (
                    <>
                      <span>Authorize &amp; Connect to {clientDisplayName}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDeny}
                  disabled={approving}
                  className="w-full py-2 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-800 bg-slate-950/50 flex items-center justify-between text-[11px] text-slate-500">
          <span>Protected by OAuth 2.1 + PKCE</span>
          <span>Self-Hosted Open Source</span>
        </div>
      </div>
    </div>
  );
}
