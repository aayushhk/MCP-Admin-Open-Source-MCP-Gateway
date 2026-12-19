import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import {
  Send,
  Key,
  Plus,
  Trash2,
  Copy,
  Check,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Lock,
  Shield,
} from 'lucide-react';
import { PrivacySettingsTab } from '../components/settings/PrivacySettingsTab';
import { PageHeader } from '../components/layout/PageHeader';

export function SettingsView({
  subView = 'api-keys',
}: {
  subView?: 'api-keys' | 'telegram' | 'privacy';
}) {
  const [activeTab, setActiveTab] = useState<'api-keys' | 'telegram' | 'privacy'>(subView);

  useEffect(() => {
    if (subView) {
      setActiveTab(subView);
    }
  }, [subView]);

  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [oauthClients, setOauthClients] = useState<any[]>([]);
  const [testPhone, setTestPhone] = useState('');
  const [testStatus, setTestStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [newKeyName, setNewKeyName] = useState('');
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);

  const [newOauthName, setNewOauthName] = useState('');
  const [newOauthRedirectUris, setNewOauthRedirectUris] = useState('');
  const [generatedOauth, setGeneratedOauth] = useState<{ clientId: string; clientSecret: string } | null>(null);

  const [copied, setCopied] = useState(false);
  const [botInfo, setBotInfo] = useState<any>(null);
  const [chatCheck, setChatCheck] = useState<any>({});

  const fetchKeys = async () => {
    try {
      const res = await fetch('/api/keys');
      const data = await res.json();
      if (Array.isArray(data)) {
        setApiKeys(data.filter((k: any) => k.name !== 'Internal System Key'));
      } else {
        setApiKeys([]);
      }
    } catch (err) {
      console.error(err);
      setApiKeys([]);
    }
  };

  const fetchOauthClients = async () => {
    try {
      const res = await fetch('/api/oauth-clients');
      const data = await res.json();
      if (Array.isArray(data)) {
        setOauthClients(data);
      } else {
        setOauthClients([]);
      }
    } catch (err) {
      console.error(err);
      setOauthClients([]);
    }
  };

  const fetchBotInfo = async () => {
    try {
      const res = await fetch('/api/telegram/info');
      if (res.ok) {
        const data = await res.json();
        setBotInfo(data);
      }
    } catch {}
  };

  const checkTelegramChat = async (target: string) => {
    if (!target) {
      setChatCheck({});
      return;
    }
    try {
      const res = await fetch('/api/telegram/check-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      if (res.ok) {
        const data = await res.json();
        setChatCheck(data);
      }
    } catch {}
  };

  useEffect(() => {
    fetchKeys();
    fetchOauthClients();
    fetchBotInfo();
  }, []);

  useEffect(() => {
    if (testPhone.trim()) {
      checkTelegramChat(testPhone.trim());
      const interval = setInterval(() => checkTelegramChat(testPhone.trim()), 3000);
      return () => clearInterval(interval);
    } else {
      setChatCheck({});
    }
  }, [testPhone]);

  const handleCreateKey = async () => {
    if (!newKeyName) return;
    try {
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newKeyName }),
      });
      const data = await res.json();
      setGeneratedKey(data.apiKey);
      setNewKeyName('');
      fetchKeys();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteKey = async (id: string) => {
    try {
      await fetch(`/api/keys/${id}`, { method: 'DELETE' });
      fetchKeys();
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateOauthClient = async () => {
    if (!newOauthName) return;
    const redirectUris = newOauthRedirectUris
      .split(',')
      .map((u) => u.trim())
      .filter((u) => u);
    try {
      const res = await fetch('/api/oauth-clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newOauthName, redirectUris }),
      });
      const data = await res.json();
      setGeneratedOauth({ clientId: data.clientId, clientSecret: data.clientSecret });
      setNewOauthName('');
      setNewOauthRedirectUris('');
      fetchOauthClients();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteOauthClient = async (id: string) => {
    try {
      await fetch(`/api/oauth-clients/${id}`, { method: 'DELETE' });
      fetchOauthClients();
    } catch (err) {
      console.error(err);
    }
  };

  const handleCopy = async () => {
    if (generatedKey) {
      try {
        await navigator.clipboard.writeText(generatedKey);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        try {
          const textArea = document.createElement('textarea');
          textArea.value = generatedKey;
          textArea.style.position = 'fixed';
          textArea.style.left = '-999999px';
          textArea.style.top = '-999999px';
          document.body.appendChild(textArea);
          textArea.focus();
          textArea.select();
          document.execCommand('copy');
          textArea.remove();
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch (e) {
          console.error('Failed to copy text: ', e);
        }
      }
    }
  };

  const handleTestTelegram = async () => {
    if (!testPhone) return;
    setTestStatus(null);
    try {
      const res = await fetch('/api/telegram/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: testPhone }),
      });
      const data = await res.json();
      if (res.ok) {
        setTestStatus({ type: 'success', message: 'Message sent successfully!' });
      } else {
        setTestStatus({ type: 'error', message: data.error || 'Failed to send message.' });
      }
    } catch (err) {
      console.error(err);
      setTestStatus({ type: 'error', message: 'Network error occurred.' });
    }
  };

  return (
    <div className="space-y-6 w-full pb-16">
      <PageHeader
        title="Settings"
        description="Manage gateway API keys, OAuth 2.1 client credentials, Telegram approval alerts, and data retention policies."
        badge="Self-Hosted"
        badgeVariant="brand"
      />

      {/* Settings Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100/90 rounded-xl border border-slate-200/80 overflow-x-auto w-full sm:w-fit">
        <button
          onClick={() => setActiveTab('api-keys')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'api-keys'
              ? 'bg-white text-indigo-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Key className="w-3.5 h-3.5 text-slate-500" />
          API Keys &amp; OAuth
        </button>
        <button
          onClick={() => setActiveTab('telegram')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'telegram'
              ? 'bg-white text-indigo-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Send className="w-3.5 h-3.5 text-slate-500" />
          Telegram Alerts
        </button>
        <button
          onClick={() => setActiveTab('privacy')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'privacy'
              ? 'bg-white text-indigo-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Shield className="w-3.5 h-3.5 text-slate-500" />
          Privacy &amp; Retention
        </button>
      </div>

      <div className="pt-2">
        {activeTab === 'api-keys' && (
          <div className="mb-4">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">API Keys &amp; OAuth 2.1 Clients</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Generate gateway API keys and OAuth 2.1 credentials to connect external MCP clients such as ChatGPT, Claude, or custom apps.
            </p>
          </div>
        )}
        {activeTab === 'telegram' && (
          <div className="mb-4">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">Telegram Approval Alerts</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Verify Telegram chat bindings and test human-in-the-loop approval alerts powered by your TELEGRAM_BOT_TOKEN.
            </p>
          </div>
        )}
        {activeTab === 'privacy' && (
          <div className="mb-4">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">Privacy &amp; Data Retention</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure log retention lifetimes, per-category overrides, or enforce zero-data retention.
            </p>
          </div>
        )}
      </div>

      {activeTab === 'privacy' && <PrivacySettingsTab />}

      {activeTab === 'api-keys' && (
        <>
          {/* API Keys Card */}
          <Card className="border-slate-200/60 shadow-sm overflow-hidden">
            <div className="bg-slate-50/50 p-6 md:p-8 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shadow-sm">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900 tracking-tight">API Keys</h3>
                  <p className="text-sm text-slate-500 mt-1">
                    Securely authenticate external applications to trigger workflows and tools via the MCP Gateway.
                  </p>
                </div>
              </div>
            </div>
            <CardContent className="p-6 md:p-8 space-y-8">
              <div className="flex flex-col md:flex-row gap-4 items-start md:items-end p-5 bg-slate-50 rounded-2xl border border-slate-200/60 shadow-sm">
                <div className="flex-1 w-full space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">New Key Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Claude Desktop or Production App"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-sm transition-all"
                  />
                </div>
                <Button
                  variant="primary"
                  onClick={handleCreateKey}
                  disabled={!newKeyName}
                  className="gap-2 h-[46px] w-full md:w-auto px-6 rounded-xl font-bold bg-blue-600 hover:bg-blue-700"
                >
                  <Plus className="w-4 h-4" />
                  Generate Key
                </Button>
              </div>

              {generatedKey && (
                <div className="p-6 bg-emerald-50 border border-emerald-200/80 rounded-2xl shadow-sm relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500"></div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-emerald-900 font-bold text-base tracking-tight flex items-center gap-2">
                        <Check className="w-5 h-5 text-emerald-600" />
                        New API Key Generated
                      </div>
                      <div className="text-emerald-700 text-sm mt-1 mb-4">
                        Please copy this key now. For security reasons, you will not be able to view it again.
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center gap-3 bg-white p-2 rounded-xl border border-emerald-100 shadow-sm">
                    <code className="flex-1 px-3 py-2 bg-slate-50 border border-slate-100 rounded-lg text-slate-800 font-mono text-sm break-all w-full select-all">
                      {generatedKey}
                    </code>
                    <Button
                      variant="secondary"
                      onClick={handleCopy}
                      className="shrink-0 gap-2 w-full sm:w-auto h-10 px-6 rounded-lg font-semibold bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border-none transition-colors"
                    >
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copied ? 'Copied' : 'Copy Key'}
                    </Button>
                  </div>
                </div>
              )}

              <div className="border border-slate-200/80 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-5 py-4 font-semibold text-xs uppercase tracking-wider">Key Details</th>
                      <th className="px-5 py-4 font-semibold text-xs uppercase tracking-wider hidden sm:table-cell">Created</th>
                      <th className="px-5 py-4 font-semibold text-xs uppercase tracking-wider">Prefix</th>
                      <th className="px-5 py-4 font-semibold text-xs uppercase tracking-wider text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {apiKeys.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-5 py-12 text-center text-slate-500">
                          <div className="flex flex-col items-center justify-center gap-3">
                            <div className="w-12 h-12 rounded-full bg-slate-50 flex items-center justify-center border border-slate-100">
                              <Key className="w-5 h-5 text-slate-400" />
                            </div>
                            <div>
                              <p className="font-medium text-slate-700">No active API keys</p>
                              <p className="text-xs text-slate-400 mt-1">Generate a key above to get started.</p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      apiKeys.map((key) => (
                        <tr key={key.id} className="hover:bg-slate-50/50 transition-colors group">
                          <td className="px-5 py-4">
                            <div className="font-semibold text-slate-900">{key.name}</div>
                            <div className="text-[11px] text-slate-400 font-mono mt-1 sm:hidden">
                              {new Date(key.createdAt).toLocaleDateString()}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-slate-500 hidden sm:table-cell">
                            {new Date(key.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-5 py-4">
                            <code className="text-xs font-mono bg-slate-100 text-slate-600 px-2 py-1 rounded border border-slate-200">
                              {key.keyHash.substring(0, 12)}...
                            </code>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <Button
                              variant="ghost"
                              onClick={() => handleDeleteKey(key.id)}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50 p-2 h-auto opacity-70 group-hover:opacity-100 transition-opacity rounded-lg"
                              title="Revoke Key"
                              aria-label={`Revoke ${key.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* OAuth Credentials Card */}
          <Card className="border-slate-200/60 shadow-sm overflow-hidden">
            <div className="bg-slate-50/50 p-6 md:p-8 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shadow-sm">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900 tracking-tight">OAuth 2.1 Credentials</h3>
                  <p className="text-sm text-slate-500 mt-1">
                    Generate Client ID and Client Secret for integrating external AI apps with your MCP server using OAuth 2.1 + PKCE.
                  </p>
                </div>
              </div>
            </div>
            <CardContent className="p-6 md:p-8 space-y-8">
              <div className="flex flex-col md:flex-row gap-4 items-start md:items-end p-5 bg-slate-50 rounded-2xl border border-slate-200/60 shadow-sm flex-wrap">
                <div className="flex-1 min-w-[200px] space-y-2 w-full">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">App Name</label>
                  <input
                    type="text"
                    placeholder="e.g. ChatGPT Connector"
                    value={newOauthName}
                    onChange={(e) => setNewOauthName(e.target.value)}
                    className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 shadow-sm transition-all"
                  />
                </div>
                <div className="flex-1 min-w-[200px] space-y-2 w-full">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">Redirect URIs (comma separated)</label>
                  <input
                    type="text"
                    placeholder="https://chatgpt.com/connector_platform_oauth_redirect"
                    value={newOauthRedirectUris}
                    onChange={(e) => setNewOauthRedirectUris(e.target.value)}
                    className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 shadow-sm transition-all"
                  />
                </div>
                <Button
                  variant="primary"
                  onClick={handleCreateOauthClient}
                  disabled={!newOauthName}
                  className="gap-2 bg-indigo-600 hover:bg-indigo-700 h-[46px] w-full md:w-auto px-6 rounded-xl font-bold shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Generate Credentials
                </Button>
              </div>

              {generatedOauth && (
                <div className="p-6 bg-emerald-50 border border-emerald-200/80 rounded-2xl shadow-sm relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500"></div>
                  <div className="text-emerald-900 font-bold text-base tracking-tight flex items-center gap-2 mb-1">
                    <Check className="w-5 h-5 text-emerald-600" />
                    OAuth Credentials Generated
                  </div>
                  <div className="text-emerald-700 text-sm mb-5">
                    Please copy the Client Secret now. You will not be able to view it again.
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row items-center gap-3 bg-white p-2 rounded-xl border border-emerald-100 shadow-sm">
                      <span className="text-xs font-bold text-emerald-800 w-full sm:w-28 pl-2 sm:pl-3 uppercase tracking-wider">Client ID</span>
                      <code className="flex-1 px-3 py-2 bg-slate-50 border border-slate-100 rounded-lg text-slate-800 font-mono text-sm break-all w-full select-all">
                        {generatedOauth.clientId}
                      </code>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          try {
                            navigator.clipboard.writeText(generatedOauth.clientId);
                          } catch {
                            const textArea = document.createElement('textarea');
                            textArea.value = generatedOauth.clientId;
                            document.body.appendChild(textArea);
                            textArea.select();
                            document.execCommand('copy');
                            textArea.remove();
                          }
                        }}
                        className="shrink-0 gap-2 w-full sm:w-auto h-10 px-5 rounded-lg font-semibold bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border-none transition-colors"
                      >
                        <Copy className="w-4 h-4" /> Copy
                      </Button>
                    </div>
                    <div className="flex flex-col sm:flex-row items-center gap-3 bg-white p-2 rounded-xl border border-emerald-100 shadow-sm">
                      <span className="text-xs font-bold text-emerald-800 w-full sm:w-28 pl-2 sm:pl-3 uppercase tracking-wider">Client Secret</span>
                      <code className="flex-1 px-3 py-2 bg-slate-50 border border-slate-100 rounded-lg text-slate-800 font-mono text-sm break-all w-full select-all">
                        {generatedOauth.clientSecret}
                      </code>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          try {
                            navigator.clipboard.writeText(generatedOauth.clientSecret);
                          } catch {
                            const textArea = document.createElement('textarea');
                            textArea.value = generatedOauth.clientSecret;
                            document.body.appendChild(textArea);
                            textArea.select();
                            document.execCommand('copy');
                            textArea.remove();
                          }
                        }}
                        className="shrink-0 gap-2 w-full sm:w-auto h-10 px-5 rounded-lg font-semibold bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border-none transition-colors"
                      >
                        <Copy className="w-4 h-4" /> Copy
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              <div className="border border-slate-200/80 rounded-2xl overflow-x-auto shadow-sm">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-5 py-4 font-semibold text-xs uppercase tracking-wider">App Name</th>
                      <th className="px-5 py-4 font-semibold text-xs uppercase tracking-wider">Client ID</th>
                      <th className="px-5 py-4 font-semibold text-xs uppercase tracking-wider hidden sm:table-cell">Created</th>
                      <th className="px-5 py-4 font-semibold text-xs uppercase tracking-wider text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {oauthClients.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-5 py-12 text-center text-slate-500">
                          <div className="flex flex-col items-center justify-center gap-3">
                            <div className="w-12 h-12 rounded-full bg-slate-50 flex items-center justify-center border border-slate-100">
                              <Lock className="w-5 h-5 text-slate-400" />
                            </div>
                            <div>
                              <p className="font-medium text-slate-700">No active OAuth clients</p>
                              <p className="text-xs text-slate-400 mt-1">Generate credentials above to integrate.</p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      oauthClients.map((client) => (
                        <tr key={client.id} className="hover:bg-slate-50/50 transition-colors group">
                          <td className="px-5 py-4">
                            <div className="font-semibold text-slate-900">{client.name}</div>
                            <div className="text-[11px] text-slate-400 font-mono mt-1 sm:hidden">
                              {new Date(client.createdAt).toLocaleDateString()}
                            </div>
                          </td>
                          <td className="px-5 py-4 font-mono text-slate-500 text-xs">
                            <code className="bg-slate-100 px-2 py-1 rounded border border-slate-200">
                              {client.clientId.substring(0, 16)}...
                            </code>
                          </td>
                          <td className="px-5 py-4 text-slate-500 hidden sm:table-cell">
                            {new Date(client.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <Button
                              variant="ghost"
                              onClick={() => handleDeleteOauthClient(client.id)}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50 p-2 h-auto opacity-70 group-hover:opacity-100 transition-opacity rounded-lg"
                              title="Delete Client"
                              aria-label={`Delete ${client.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {activeTab === 'telegram' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <CardTitle className="flex items-center gap-2">
                <Send className="w-5 h-5 text-purple-600" />
                Telegram Testing &amp; Bot Integration
              </CardTitle>
              {botInfo && botInfo.configured && (
                <a
                  href={botInfo.helloUrl || (botInfo.botUsername ? `https://t.me/${botInfo.botUsername}?start=hello` : '#')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs rounded-lg flex items-center gap-1.5 shadow-sm transition-all"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Open Bot in Telegram (Hello)</span>
                  <ExternalLink className="w-3 h-3 opacity-80" />
                </a>
              )}
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Test sending a message or verify if a Telegram Username / Chat ID is active and ready for approval notifications.
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex flex-col sm:flex-row gap-4 sm:items-end">
              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-700">Telegram Username / Chat ID</label>
                  {chatCheck.active !== undefined && (
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                        chatCheck.active
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-rose-100 text-rose-800 border border-rose-200'
                      }`}
                    >
                      {chatCheck.active ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          Chat ID Active ({chatCheck.chatId})
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                          Chat ID Inactive / Expired
                        </>
                      )}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="e.g. @username or 123456789"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                />
              </div>
              <Button
                variant="primary"
                onClick={handleTestTelegram}
                disabled={!testPhone}
                className="gap-2 bg-purple-600 hover:bg-purple-700"
              >
                <Send className="w-4 h-4" />
                Send Test Message
              </Button>
            </div>

            {chatCheck.error && !chatCheck.active && testPhone && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{chatCheck.error}</span>
                </div>
                {botInfo && (
                  <a
                    href={botInfo.helloUrl || (botInfo.botUsername ? `https://t.me/${botInfo.botUsername}?start=hello` : '#')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2 py-1 bg-amber-600 text-white rounded text-[11px] font-bold shrink-0 hover:bg-amber-700 transition-colors"
                  >
                    Send Hello in Telegram
                  </a>
                )}
              </div>
            )}

            {testStatus && (
              <div
                className={`p-4 border rounded-lg space-y-2 ${
                  testStatus.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <div className="font-medium text-sm">{testStatus.type === 'success' ? 'Success' : 'Error'}</div>
                <div className="text-xs">{testStatus.message}</div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
