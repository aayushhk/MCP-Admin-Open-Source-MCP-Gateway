import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Key, 
  Lock, 
  Search, 
  Plus, 
  Check, 
  ChevronDown, 
  Shield, 
  ShieldCheck, 
  AlertTriangle, 
  Eye, 
  EyeOff, 
  X, 
  Sparkles, 
  Globe, 
  User, 
  Code,
  Layers,
  Building2
} from 'lucide-react';
import { VaultSecret } from '../../../types';
import { getIntegrationIcon } from '../../../utils/icons';

export type AuthType = 'api_key' | 'bearer' | 'basic' | 'custom_header' | 'oauth' | 'oauth2' | 'none';

export interface AuthValues {
  apiKeyName?: string;
  apiKeyValue?: string;
  bearerToken?: string;
  basicUsername?: string;
  basicPassword?: string;
  customHeaderName?: string;
  customHeaderValue?: string;
  // OAuth 2.1 specific
  oauth2Endpoint?: string;
  oauth2ClientId?: string;
  oauth2ClientSecret?: string;
  oauth2Scopes?: string;
  oauth2Token?: string;
  oauth2DiscoveryUrl?: string;
  oauth2AuthServer?: string;
}

interface CredentialSelectorProps {
  vaultSecrets: VaultSecret[];
  selectedVaultId: string; // 'create-new' or secret.id
  onSelectVaultId: (id: string) => void;
  effectiveIntegrationName: string;
  newCredentialName: string;
  onNewCredentialNameChange: (val: string) => void;
  authType: AuthType;
  onAuthTypeChange: (type: AuthType) => void;
  authValues: AuthValues;
  onAuthValuesChange: (values: AuthValues | ((prev: AuthValues) => AuthValues)) => void;
  isGoogleIntegration?: boolean;
  isMcpIntegration?: boolean;
  onGoogleLogin?: () => void;
  isLoggingIn?: boolean;
  onMcpOAuthLogin?: () => void;
  isOAuthAuthorizing?: boolean;
  endpointUrl?: string;
}

export const parseVaultService = (serviceStr: string): { type: string; cleanName: string; typeLabel: string; badgeClass: string } => {
  let type = 'api_key';
  let cleanName = (serviceStr || '').trim();

  if (cleanName.startsWith('mcp:')) {
    type = 'mcp';
    cleanName = cleanName.substring(4);
  } else if (cleanName.startsWith('oauth2:') || cleanName.startsWith('oauth2_1:') || cleanName.startsWith('oauth:')) {
    type = 'oauth2';
    cleanName = cleanName.replace(/^oauth(2(_1)?)?:/, '');
  } else if (cleanName.startsWith('basic_auth:')) {
    type = 'basic_auth';
    cleanName = cleanName.substring(11);
  } else if (cleanName.startsWith('bearer_auth:')) {
    type = 'bearer_auth';
    cleanName = cleanName.substring(12);
  } else if (cleanName.startsWith('header_auth:')) {
    type = 'header_auth';
    cleanName = cleanName.substring(12);
  } else if (cleanName.startsWith('api_key:')) {
    type = 'api_key';
    cleanName = cleanName.substring(8);
  } else if (cleanName.startsWith('webhook:')) {
    type = 'webhook';
    cleanName = cleanName.substring(8);
  }

  const isGoogle = cleanName.toLowerCase().includes('google') ||
    cleanName.toLowerCase().includes('sheet') ||
    cleanName.toLowerCase().includes('drive') ||
    cleanName.toLowerCase().includes('calendar') ||
    cleanName.toLowerCase().includes('gmail') ||
    cleanName.toLowerCase().includes('doc') ||
    cleanName.toLowerCase().includes('task');

  if (isGoogle && type === 'api_key') {
    type = 'oauth';
  }

  let typeLabel = 'API KEY';
  let badgeClass = 'bg-slate-100 text-slate-700 border-slate-200';

  if (type === 'bearer_auth') {
    typeLabel = 'BEARER TOKEN';
    badgeClass = 'bg-blue-50 text-blue-700 border-blue-200';
  } else if (type === 'basic_auth') {
    typeLabel = 'BASIC AUTH';
    badgeClass = 'bg-purple-50 text-purple-700 border-purple-200';
  } else if (type === 'header_auth') {
    typeLabel = 'HEADER AUTH';
    badgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
  } else if (type === 'oauth2') {
    typeLabel = 'OAUTH 2.1';
    badgeClass = 'bg-amber-100 text-amber-900 border-amber-300 font-bold';
  } else if (type === 'oauth') {
    typeLabel = 'GOOGLE OAUTH';
    badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (type === 'mcp') {
    typeLabel = 'MCP SERVER';
    badgeClass = 'bg-indigo-50 text-indigo-700 border-indigo-200';
  } else if (type === 'webhook') {
    typeLabel = 'WEBHOOK';
    badgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
  }

  return { type, cleanName: cleanName || 'Unnamed Credential', typeLabel, badgeClass };
};

export const CredentialSelector: React.FC<CredentialSelectorProps> = ({
  vaultSecrets,
  selectedVaultId,
  onSelectVaultId,
  effectiveIntegrationName,
  newCredentialName,
  onNewCredentialNameChange,
  authType,
  onAuthTypeChange,
  authValues,
  onAuthValuesChange,
  isGoogleIntegration = false,
  isMcpIntegration = false,
  onGoogleLogin,
  isLoggingIn = false,
  onMcpOAuthLogin,
  isOAuthAuthorizing = false,
  endpointUrl,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSecretValue, setShowSecretValue] = useState(false);
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [oauthErrorMsg, setOauthErrorMsg] = useState<string | null>(null);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // 1-Click Interactive OAuth 2.1 Login via Popup
  const handleStartOAuthPopup = async () => {
    const targetUrl = (authValues.oauth2Endpoint || endpointUrl || '').trim();
    if (!targetUrl) {
      setOauthErrorMsg('Please enter the MCP Server Endpoint URL in the field above first.');
      return;
    }

    setIsAuthorizing(true);
    setOauthErrorMsg(null);

    try {
      const res = await fetch('/api/tools/mcp/oauth-start-pkce', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          url: targetUrl,
          redirectUri: `${window.location.origin}/oauth/callback`
        })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({ error: 'Failed to initiate OAuth login' }));
        throw new Error(errJson.error || `HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!data.authUrl) {
        throw new Error('No authorization URL returned from server.');
      }

      // Open popup
      const width = 600;
      const height = 750;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;
      const popup = window.open(
        data.authUrl,
        'mcp_oauth_popup',
        `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,status=no,resizable=yes`
      );

      let checkTimer: any = null;
      const cleanup = () => {
        if (checkTimer) clearInterval(checkTimer);
        window.removeEventListener('message', handleMessage);
      };

      // Listen for postMessage from popup callback
      const handleMessage = (event: MessageEvent) => {
        if (event.data?.type === 'MCP_OAUTH_SUCCESS' && event.data.token) {
          cleanup();
          setIsAuthorizing(false);
          setOauthErrorMsg(null);
          onAuthValuesChange(prev => ({
            ...prev,
            oauth2Token: event.data.token,
            bearerToken: event.data.token,
            oauth2Endpoint: targetUrl,
            oauth2Scopes: data.scope || prev.oauth2Scopes || ''
          }));
        } else if (event.data?.type === 'MCP_OAUTH_ERROR' || (event.data?.type === 'MCP_OAUTH_CODE' && event.data?.error)) {
          cleanup();
          setIsAuthorizing(false);
          setOauthErrorMsg(`Login failed: ${event.data.error || 'User denied authorization'}`);
        }
      };

      window.addEventListener('message', handleMessage);

      // Check if user manually closed popup
      checkTimer = setInterval(() => {
        if (popup && popup.closed) {
          cleanup();
          setIsAuthorizing(false);
        }
      }, 1000);

      setTimeout(() => {
        clearInterval(checkTimer);
        window.removeEventListener('message', handleMessage);
        setIsAuthorizing(false);
      }, 5 * 60 * 1000);

    } catch (err: any) {
      console.error('OAuth popup error:', err);
      setOauthErrorMsg(err.message || 'Failed to open OAuth login');
      setIsAuthorizing(false);
    }
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const selectedSecret = useMemo(() => {
    if (selectedVaultId === 'create-new') return null;
    return vaultSecrets.find(s => s.id === selectedVaultId) || null;
  }, [vaultSecrets, selectedVaultId]);

  // Grouping & Filtering
  const groupedSecrets = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const integrationLower = effectiveIntegrationName.toLowerCase().trim();

    const filtered = vaultSecrets.filter(secret => {
      if (!query) return true;
      const { cleanName, typeLabel } = parseVaultService(secret.service);
      return (
        cleanName.toLowerCase().includes(query) ||
        secret.service.toLowerCase().includes(query) ||
        typeLabel.toLowerCase().includes(query) ||
        (secret.keyPrefix && secret.keyPrefix.toLowerCase().includes(query))
      );
    });

    const recommended: VaultSecret[] = [];
    const googleWorkspace: VaultSecret[] = [];
    const aiServices: VaultSecret[] = [];
    const mcpServers: VaultSecret[] = [];
    const developerTools: VaultSecret[] = [];
    const otherCredentials: VaultSecret[] = [];

    const aiKeywords = ['openai', 'chatgpt', 'anthropic', 'claude', 'gemini', 'perplexity', 'mistral', 'groq', 'cohere', 'elevenlabs', 'firecrawl', 'exa'];
    const googleKeywords = ['google', 'gmail', 'sheet', 'drive', 'calendar', 'doc', 'task', 'contact'];
    const devKeywords = ['github', 'gitlab', 'discord', 'telegram', 'slack', 'jira', 'linear', 'trello', 'asana', 'wordpress', 'elementor', 'supabase', 'stripe', 'hubspot', 'salesforce'];

    for (const secret of filtered) {
      const { cleanName } = parseVaultService(secret.service);
      const sName = cleanName.toLowerCase();
      const rawService = secret.service.toLowerCase();

      // Check if recommended for current integration
      const isMatch = integrationLower && (
        sName.includes(integrationLower) ||
        integrationLower.includes(sName) ||
        rawService.includes(integrationLower)
      );

      if (isMatch) {
        recommended.push(secret);
        continue;
      }

      if (rawService.startsWith('mcp:') || sName.includes('mcp') || isMcpIntegration && (rawService.startsWith('bearer_auth:') || rawService.startsWith('header_auth:'))) {
        mcpServers.push(secret);
      } else if (googleKeywords.some(k => sName.includes(k) || rawService.includes(k))) {
        googleWorkspace.push(secret);
      } else if (aiKeywords.some(k => sName.includes(k) || rawService.includes(k))) {
        aiServices.push(secret);
      } else if (devKeywords.some(k => sName.includes(k) || rawService.includes(k))) {
        developerTools.push(secret);
      } else {
        otherCredentials.push(secret);
      }
    }

    const groups: { name: string; isRecommended?: boolean; secrets: VaultSecret[] }[] = [];

    if (recommended.length > 0) {
      groups.push({
        name: `Recommended for ${effectiveIntegrationName}`,
        isRecommended: true,
        secrets: recommended
      });
    }
    if (aiServices.length > 0) {
      groups.push({ name: 'AI & LLM Providers', secrets: aiServices });
    }
    if (googleWorkspace.length > 0) {
      groups.push({ name: 'Google Workspace', secrets: googleWorkspace });
    }
    if (mcpServers.length > 0) {
      groups.push({ name: 'MCP Servers & Connectors', secrets: mcpServers });
    }
    if (developerTools.length > 0) {
      groups.push({ name: 'Developer & Cloud Services', secrets: developerTools });
    }
    if (otherCredentials.length > 0) {
      groups.push({ name: 'Other Vault Credentials', secrets: otherCredentials });
    }

    return groups;
  }, [vaultSecrets, searchQuery, effectiveIntegrationName, isMcpIntegration]);

  const selectedSecretParsed = selectedSecret ? parseVaultService(selectedSecret.service) : null;

  return (
    <div className="space-y-3 font-sans">
      <div className="flex items-center justify-between">
        <label className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
          <Lock className="w-4 h-4 text-purple-600" />
          <span>Connection Credential</span>
        </label>
        {vaultSecrets.length > 0 && selectedVaultId !== 'create-new' && (
          <button
            type="button"
            onClick={() => onSelectVaultId('create-new')}
            className="text-xs font-semibold text-purple-700 hover:text-purple-900 flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create New Connection</span>
          </button>
        )}
      </div>

      {/* Main Selector Trigger / Dropdown Anchor */}
      <div className="relative" ref={dropdownRef}>
        {selectedSecret && selectedSecretParsed ? (
          /* Attached Existing Credential Card */
          <div className="border border-purple-200/90 bg-gradient-to-r from-purple-50/60 to-indigo-50/40 rounded-xl p-3.5 shadow-2xs transition-all hover:border-purple-300">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white border border-purple-200 shadow-2xs flex items-center justify-center shrink-0 overflow-hidden p-2">
                  {getIntegrationIcon(selectedSecretParsed.cleanName, selectedSecretParsed.type, undefined, "w-6 h-6 object-contain")}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-bold text-slate-900 truncate">
                      {selectedSecretParsed.cleanName}
                    </h4>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${selectedSecretParsed.badgeClass}`}>
                      {selectedSecretParsed.typeLabel}
                    </span>
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded font-bold border border-emerald-200 flex items-center gap-1">
                      <Check className="w-3 h-3 text-emerald-600" />
                      Active
                    </span>
                    {selectedSecret.isOrgLinked && (
                      <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded font-bold border border-indigo-200 flex items-center gap-1">
                        <Building2 className="w-3 h-3 text-indigo-600" />
                        {selectedSecret.orgName || 'Org Secret'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                    {selectedSecret.keyPrefix && (
                      <span className="font-mono text-[11px] text-slate-600 bg-white/80 px-1.5 py-0.5 rounded border border-slate-200/60">
                        {selectedSecret.keyPrefix}
                      </span>
                    )}
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 text-[11px]">Vault resolved server-side</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsOpen(!isOpen)}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                >
                  <span>Switch</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Create New Connection Trigger */
          <div 
            onClick={() => setIsOpen(!isOpen)}
            className="w-full px-3.5 py-2.5 bg-white border border-slate-300 hover:border-purple-400 rounded-xl flex items-center justify-between text-left cursor-pointer transition-colors shadow-2xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-purple-50 border border-purple-200 flex items-center justify-center shrink-0 text-purple-600">
                <Plus className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900">Create New Connection</p>
                <p className="text-[11px] text-slate-500 truncate">Configure new authentication type and secret values</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {vaultSecrets.length > 0 && (
                <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                  {vaultSecrets.length} in Vault
                </span>
              )}
              <ChevronDown className="w-4 h-4 text-slate-400" />
            </div>
          </div>
        )}

        {/* Dropdown Menu (Organized, Grouped, Searchable with Icons) */}
        {isOpen && (
          <div className="absolute left-0 right-0 top-full mt-2 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Search Bar */}
            <div className="p-3 border-b border-slate-100 bg-slate-50/50">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search credentials by name, service, type, or prefix..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* List of Options */}
            <div className="max-h-72 overflow-y-auto p-2 space-y-2">
              {/* Option 1: Create New Connection */}
              <div
                onClick={() => {
                  onSelectVaultId('create-new');
                  setIsOpen(false);
                }}
                className={`p-2.5 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  selectedVaultId === 'create-new'
                    ? 'bg-purple-50/80 border border-purple-200'
                    : 'hover:bg-slate-50 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <Plus className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">Create New Connection</span>
                      <span className="text-[10px] font-semibold text-purple-700 bg-purple-100/70 px-1.5 py-0.5 rounded">
                        New
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      Select authentication type and enter fresh credentials
                    </p>
                  </div>
                </div>
                {selectedVaultId === 'create-new' && (
                  <div className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </div>
                )}
              </div>

              {/* Divider if we have secrets */}
              {vaultSecrets.length > 0 && (
                <div className="border-t border-slate-100 my-1" />
              )}

              {/* Grouped Vault Secrets */}
              {groupedSecrets.length === 0 && searchQuery ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No saved credentials found matching "{searchQuery}"
                </div>
              ) : (
                groupedSecrets.map((group) => (
                  <div key={group.name} className="space-y-1">
                    {/* Group Header */}
                    <div className="px-2.5 pt-2 pb-1 flex items-center justify-between">
                      <span className={`text-[10px] font-bold uppercase tracking-wider ${
                        group.isRecommended ? 'text-purple-700' : 'text-slate-400'
                      }`}>
                        {group.name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 rounded">
                        {group.secrets.length}
                      </span>
                    </div>

                    {/* Group Items */}
                    {group.secrets.map((secret) => {
                      const { cleanName, type, typeLabel, badgeClass } = parseVaultService(secret.service);
                      const isSelected = selectedVaultId === secret.id;

                      return (
                        <div
                          key={secret.id}
                          onClick={() => {
                            onSelectVaultId(secret.id);
                            setIsOpen(false);
                          }}
                          className={`p-2.5 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-purple-50/80 border border-purple-200'
                              : 'hover:bg-slate-50 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0 overflow-hidden p-1.5 shadow-2xs">
                              {getIntegrationIcon(cleanName, type, undefined, "w-5 h-5 object-contain")}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {cleanName}
                                </span>
                                <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border uppercase tracking-wider ${badgeClass}`}>
                                  {typeLabel}
                                </span>
                                <span className="text-[9px] bg-emerald-50 text-emerald-700 px-1.5 py-0.2 rounded font-bold border border-emerald-200 flex items-center gap-0.5">
                                  <Check className="w-2.5 h-2.5 text-emerald-600" />
                                  Active
                                </span>
                                {secret.isOrgLinked && (
                                  <span className="text-[9px] bg-indigo-50 text-indigo-700 px-1.5 py-0.2 rounded font-bold border border-indigo-200 flex items-center gap-0.5">
                                    <Building2 className="w-2.5 h-2.5 text-indigo-600" />
                                    {secret.orgName || 'Org'}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                                {secret.keyPrefix && (
                                  <span className="font-mono text-[10px] text-slate-600 bg-slate-100 px-1 rounded">
                                    {secret.keyPrefix}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {isSelected && (
                            <div className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Dropdown Footer */}
            <div className="p-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span className="flex items-center gap-1">
                <Lock className="w-3 h-3 text-purple-600" />
                <span>AES-256 Encrypted Vault</span>
              </span>
              <span className="font-mono text-slate-400">{vaultSecrets.length} total credentials</span>
            </div>
          </div>
        )}
      </div>

      {/* When "Create New Connection" is selected: Render Auth Type Selector & Values ONLY for Remote MCP / custom integrations */}
      {selectedVaultId === 'create-new' && isMcpIntegration && (
        <div className="p-4 bg-slate-900 text-slate-100 rounded-2xl border border-slate-800 space-y-4 shadow-sm animate-in fade-in duration-150">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-purple-400" />
              <span>Authentication Type</span>
            </span>
            <span className="text-[10px] font-mono bg-slate-800 text-slate-300 px-2 py-0.5 rounded border border-slate-700">
              Encrypted in Vault
            </span>
          </div>

          {/* Authentication Type Selector (Styled Buttons / Select) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onAuthTypeChange('api_key')}
              className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                authType === 'api_key'
                  ? 'bg-purple-600/20 border-purple-500 text-white shadow-2xs ring-1 ring-purple-500/50'
                  : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Key className="w-4 h-4 text-purple-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold leading-none">API Key</div>
                <div className="text-[10px] text-slate-400 mt-1">Header or param</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onAuthTypeChange('bearer')}
              className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                authType === 'bearer'
                  ? 'bg-blue-600/20 border-blue-500 text-white shadow-2xs ring-1 ring-blue-500/50'
                  : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Shield className="w-4 h-4 text-blue-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold leading-none">Bearer Token</div>
                <div className="text-[10px] text-slate-400 mt-1">Authorization Bearer</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onAuthTypeChange('basic')}
              className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                authType === 'basic'
                  ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-2xs ring-1 ring-indigo-500/50'
                  : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <User className="w-4 h-4 text-indigo-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold leading-none">Basic Auth</div>
                <div className="text-[10px] text-slate-400 mt-1">User & Password</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onAuthTypeChange('custom_header')}
              className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                authType === 'custom_header'
                  ? 'bg-amber-600/20 border-amber-500 text-white shadow-2xs ring-1 ring-amber-500/50'
                  : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Code className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold leading-none">Custom Header</div>
                <div className="text-[10px] text-slate-400 mt-1">Custom name/value</div>
              </div>
            </button>

            {/* OAuth 2.1 Auto-discovered */}
            <button
              type="button"
              onClick={() => onAuthTypeChange('oauth2')}
              className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                authType === 'oauth2'
                  ? 'bg-amber-500/20 border-amber-500 text-white shadow-2xs ring-1 ring-amber-500/50'
                  : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <div className="w-4 h-4 text-amber-400 shrink-0 flex items-center justify-center font-bold text-sm">
                ⭐
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold leading-none flex items-center gap-1">
                  <span>OAuth 2.1</span>
                  <span className="text-[8px] bg-amber-400/20 text-amber-300 px-1 py-0.2 rounded font-semibold uppercase">MCP</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1">Auto-discovered</div>
              </div>
            </button>

            {isGoogleIntegration && (
              <button
                type="button"
                onClick={() => onAuthTypeChange('oauth')}
                className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                  authType === 'oauth'
                    ? 'bg-emerald-600/20 border-emerald-500 text-white shadow-2xs ring-1 ring-emerald-500/50'
                    : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <div className="w-4 h-4 shrink-0">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-full h-full">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                  </svg>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-none">Google Sign-In</div>
                  <div className="text-[10px] text-slate-400 mt-1">OAuth 2.0</div>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => onAuthTypeChange('none')}
              className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                authType === 'none'
                  ? 'bg-slate-700 border-slate-500 text-white shadow-2xs ring-1 ring-slate-400/50'
                  : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Globe className="w-4 h-4 text-slate-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold leading-none">No Auth</div>
                <div className="text-[10px] text-slate-400 mt-1">Public access</div>
              </div>
            </button>
          </div>

          {/* Credential Name / Identifier */}
          {authType !== 'none' && (
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-bold text-slate-300">Credential Name / Label</label>
              <input
                type="text"
                value={newCredentialName}
                onChange={(e) => onNewCredentialNameChange(e.target.value)}
                placeholder={`e.g. ${effectiveIntegrationName} account`}
                className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-400"
              />
            </div>
          )}

          {/* Authentication Value Inputs */}
          {authType === 'api_key' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Header / Key Name</label>
                <input
                  type="text"
                  value={authValues.apiKeyName || 'X-API-Key'}
                  onChange={(e) => onAuthValuesChange(prev => ({ ...prev, apiKeyName: e.target.value }))}
                  placeholder="X-API-Key or Authorization"
                  className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-purple-400"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">API Key Value</label>
                <div className="relative">
                  <input
                    type={showSecretValue ? 'text' : 'password'}
                    value={authValues.apiKeyValue || ''}
                    onChange={(e) => onAuthValuesChange(prev => ({ ...prev, apiKeyValue: e.target.value }))}
                    placeholder="api_key_..."
                    className="w-full px-3.5 py-2 pr-10 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-purple-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecretValue(!showSecretValue)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                  >
                    {showSecretValue ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {authType === 'bearer' && (
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-bold text-slate-300">Bearer Token</label>
              <div className="relative">
                <input
                  type={showSecretValue ? 'text' : 'password'}
                  value={authValues.bearerToken || ''}
                  onChange={(e) => onAuthValuesChange(prev => ({ ...prev, bearerToken: e.target.value }))}
                  placeholder="Bearer token (e.g. eyJhbGciOi... or token_live_...)"
                  className="w-full px-3.5 py-2 pr-10 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-purple-400"
                />
                <button
                  type="button"
                  onClick={() => setShowSecretValue(!showSecretValue)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                >
                  {showSecretValue ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          {authType === 'basic' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Username</label>
                <input
                  type="text"
                  value={authValues.basicUsername || ''}
                  onChange={(e) => onAuthValuesChange(prev => ({ ...prev, basicUsername: e.target.value }))}
                  placeholder="Username / Account"
                  className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-400"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Password / Secret</label>
                <div className="relative">
                  <input
                    type={showSecretValue ? 'text' : 'password'}
                    value={authValues.basicPassword || ''}
                    onChange={(e) => onAuthValuesChange(prev => ({ ...prev, basicPassword: e.target.value }))}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2 pr-10 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecretValue(!showSecretValue)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                  >
                    {showSecretValue ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {authType === 'custom_header' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Header Name</label>
                <input
                  type="text"
                  value={authValues.customHeaderName || ''}
                  onChange={(e) => onAuthValuesChange(prev => ({ ...prev, customHeaderName: e.target.value }))}
                  placeholder="X-Custom-Auth"
                  className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-purple-400"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Header Value</label>
                <div className="relative">
                  <input
                    type={showSecretValue ? 'text' : 'password'}
                    value={authValues.customHeaderValue || ''}
                    onChange={(e) => onAuthValuesChange(prev => ({ ...prev, customHeaderValue: e.target.value }))}
                    placeholder="secret-token-value"
                    className="w-full px-3.5 py-2 pr-10 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-purple-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecretValue(!showSecretValue)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                  >
                    {showSecretValue ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {authType === 'oauth2' && (
            <div className="pt-2 animate-in fade-in duration-200 space-y-2.5">
              {authValues.oauth2Token ? (
                <div className="p-4 bg-emerald-950/40 border border-emerald-500/50 rounded-2xl flex items-center justify-between gap-3 shadow-inner">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold text-base shrink-0">
                      ✓
                    </div>
                    <div>
                      <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                        <span>Connected via OAuth 2.1</span>
                        <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-semibold px-2 py-0.5 rounded">
                          Active
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Authenticated & credentials stored securely in Vault
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onAuthValuesChange(prev => ({ ...prev, oauth2Token: '', bearerToken: '' }));
                    }}
                    className="px-3 py-1.5 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 border border-rose-900/40 rounded-xl transition-colors cursor-pointer shrink-0 font-medium"
                  >
                    Disconnect
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl space-y-2 text-xs text-slate-300">
                    <div className="font-semibold text-amber-400 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      OAuth 2.1 Interactive Authentication
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Uses the server endpoint URL configured below. Ensure your remote server has registered this exact Redirect URI:
                    </p>
                    <div className="flex items-center justify-between text-[11px] bg-slate-900 border border-slate-800 rounded-lg p-2 font-mono">
                      <span className="text-slate-300 truncate mr-2">{typeof window !== 'undefined' ? `${window.location.origin}/oauth/callback` : '/oauth/callback'}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          if (typeof navigator !== 'undefined' && navigator.clipboard) {
                            navigator.clipboard.writeText(`${window.location.origin}/oauth/callback`);
                            setCopiedCallback(true);
                            setTimeout(() => setCopiedCallback(false), 2000);
                          }
                        }}
                        className="text-[10px] text-amber-400 hover:text-amber-300 shrink-0 font-sans cursor-pointer px-2 py-0.5 rounded bg-slate-800 border border-slate-700 transition-colors font-medium"
                      >
                        {copiedCallback ? 'Copied!' : 'Copy Redirect URI'}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onMcpOAuthLogin || handleStartOAuthPopup}
                    disabled={isOAuthAuthorizing || isAuthorizing}
                    className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    {(isOAuthAuthorizing || isAuthorizing) ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                        <span>Opening OAuth Popup...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-slate-950" />
                        <span>Log In with OAuth 2.1</span>
                      </>
                    )}
                  </button>

                  {oauthErrorMsg && (
                    <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-xl text-xs text-rose-300 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{oauthErrorMsg}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {authType === 'oauth' && onGoogleLogin && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onGoogleLogin}
                disabled={isLoggingIn}
                className="w-full py-2.5 px-4 bg-white text-slate-800 hover:bg-slate-100 rounded-xl text-xs font-bold flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer"
              >
                <div className="w-4 h-4 shrink-0">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-full h-full">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                  </svg>
                </div>
                <span>{isLoggingIn ? 'Connecting to Google...' : 'Sign in with Google'}</span>
              </button>
            </div>
          )}

          {/* Encryption Note */}
          <div className="flex items-start gap-2 pt-1 border-t border-slate-800/80 text-[11px] text-slate-400">
            <Lock className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
            <span>
              Saved in your encrypted Vault. The secret value will be resolved server-side.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
