
import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { KeyRound, Plus, ShieldOff, Server, X, Trash2, Edit3, Webhook, Wrench, Network, Check, HelpCircle, Eye, EyeOff, ShieldCheck, Lock, Terminal, RefreshCw, AlertTriangle, AlertCircle, CheckCircle2, Search, ArrowUpDown, Layers, List, RotateCcw, Sparkles, Settings, ExternalLink, Copy, PlayCircle, Filter, ShieldAlert, Clock, Building2 } from 'lucide-react';
import type { VaultSecret } from '../types';
import { googleSignIn } from '../utils/googleOAuth';
import { getIntegrationIcon } from '../utils/icons';
import { GoogleCredentialsModal } from '../components/ui/Modals/GoogleCredentialsModal';
import { PageHeader } from '../components/layout/PageHeader';

type CredentialType = 'api_key' | 'basic_auth' | 'bearer_auth' | 'header_auth' | 'mcp' | 'webhook';

interface VaultNotification {
  type: 'error' | 'warning' | 'success' | 'info';
  title: string;
  message: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export function SandboxVault() {
  const [secrets, setSecrets] = useState<VaultSecret[]>([]);
  const [tools, setTools] = useState<any[]>([]);
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newService, setNewService] = useState('');
  const [newType, setNewType] = useState<CredentialType>('api_key');
  const [refreshingSecretId, setRefreshingSecretId] = useState<string | null>(null);
  const [notification, setNotification] = useState<VaultNotification | null>(null);

  // Testing all & single credentials states
  const [isTestingAll, setIsTestingAll] = useState(false);
  const [testingSecretId, setTestingSecretId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, {
    status: 'valid' | 'expired' | 'invalid' | 'refreshed';
    message: string;
    isGoogle: boolean;
    canRefresh: boolean;
    requiresReAuth?: boolean;
    testedAt: string;
    tokenPrefix?: string;
    email?: string;
  }>>({});
  const [testSummary, setTestSummary] = useState<{
    total: number;
    validCount: number;
    expiredCount: number;
    invalidCount: number;
    refreshedCount: number;
  } | null>(null);
  const [showOnlyIssues, setShowOnlyIssues] = useState(false);

  // Re-enter Credential Modal state
  const [reEnterSecretModal, setReEnterSecretModal] = useState<{
    secret: VaultSecret;
    initialReason?: string;
  } | null>(null);
  const [reEnterAuthData, setReEnterAuthData] = useState<any>({});
  const [showReEnterSecret, setShowReEnterSecret] = useState(false);
  const [isReEntering, setIsReEntering] = useState(false);
  const [reEnterError, setReEnterError] = useState<string | null>(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name-asc' | 'name-desc' | 'status'>('newest');
  const [viewMode, setViewMode] = useState<'grouped' | 'list'>('grouped');
  
  // Dynamic fields for Add Form
  const [newAuthData, setNewAuthData] = useState<any>({});
  
  // Edit states
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editService, setEditService] = useState('');
  const [editType, setEditType] = useState<CredentialType>('api_key');
  const [editAuthData, setEditAuthData] = useState<any>({});
  // Add editBlockedApiKeys state
  const [editBlockedApiKeys, setEditBlockedApiKeys] = useState<string[]>([]);

  // Secret visibility
  const [showNewSecret, setShowNewSecret] = useState(false);
  const [showEditSecret, setShowEditSecret] = useState(false);

  // Google OAuth Config State (read-only from environment)
  const [googleConfig, setGoogleConfig] = useState<{
    configured: boolean;
    inVault: boolean;
    clientId: string;
    maskedClientId: string;
    hasSecret: boolean;
    source: string;
    isDeletedClient: boolean;
  } | null>(null);
  const [showGoogleModal, setShowGoogleModal] = useState(false);

  // Auto-dismiss notification after 10s if not error with action
  useEffect(() => {
    if (notification && !notification.action) {
      const timer = setTimeout(() => {
        setNotification(null);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  const fetchDependencies = async () => {
    const headers = {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` };
    try {
      const [toolsRes, keysRes] = await Promise.all([
        fetch('/api/tools', { headers }),
        fetch('/api/keys', { headers })
      ]);
      if (toolsRes.ok) {
        const data = await toolsRes.json();
        setTools(Array.isArray(data) ? data : []);
      }
      if (keysRes.ok) {
        const data = await keysRes.json();
        setApiKeys(Array.isArray(data) ? data.filter((k: any) => k.name !== 'Internal System Key') : []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchSecrets = async () => {
    try {
      const res = await fetch('/api/vault', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setSecrets(data);
      } else {
        setSecrets([]);
      }
    } catch (error) {
      console.error(error);
      setSecrets([]);
    }
  };

  const fetchGoogleConfig = async () => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('githubToken') || '';
      const username = localStorage.getItem('githubUsername') || 'user';
      const res = await fetch('/api/auth/google/config', {
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'x-user-id': username
        }
      });
      if (res.ok) {
        const data = await res.json();
        setGoogleConfig(data);
      }
    } catch (e) {
      console.error('Failed to fetch google oauth config:', e);
    }
  };

  useEffect(() => {
    fetchSecrets();
    fetchDependencies();
    fetchGoogleConfig();
  }, []);

  const getGoogleScopesForApp = (serviceName?: string): string[] => {
    const s = (serviceName || '').toLowerCase();
    if (s.includes('sheet')) return ['https://www.googleapis.com/auth/spreadsheets'];
    if (s.includes('drive')) return ['https://www.googleapis.com/auth/drive.file'];
    if (s.includes('calendar')) return ['https://www.googleapis.com/auth/calendar.events'];
    if (s.includes('gmail')) return ['https://www.googleapis.com/auth/gmail.modify'];
    if (s.includes('doc')) return ['https://www.googleapis.com/auth/documents'];
    if (s.includes('task')) return ['https://www.googleapis.com/auth/tasks'];
    if (s.includes('contact')) return ['https://www.googleapis.com/auth/contacts'];
    return ['openid', 'profile', 'email'];
  };

  const launchGoogleOfflineAuth = async (secretId?: string, serviceName?: string) => {
    try {
      if (secretId) setRefreshingSecretId(secretId);

      const username = localStorage.getItem('githubUsername') || 'user';
      const redirectUri = `${window.location.origin}/api/auth/google/callback`;
      const stateObj = {
        mode: 'vault',
        service: serviceName || 'bearer_auth:Google',
        secretId: secretId || undefined,
        userId: username,
        redirect_uri: redirectUri,
        timestamp: Date.now()
      };
      const stateStr = encodeURIComponent(JSON.stringify(stateObj));

      // Granular, service-specific offline scopes (one-by-one connection)
      const specificAppScopes = getGoogleScopesForApp(serviceName);
      const scopes = Array.from(new Set(['openid', 'profile', 'email', ...specificAppScopes])).join(' ');

      const res = await fetch(`/api/auth/google/url?access_type=offline&prompt=consent&scope=${encodeURIComponent(scopes)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${stateStr}`);
      const data = await res.json();
      if (!data.url) {
        throw new Error(data.error || 'Failed to generate Google offline authorization URL. Please verify GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set in environment.');
      }

      // Open popup window for authorization code exchange
      const width = 580;
      const height = 700;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;
      const popup = window.open(
        data.url,
        'google_oauth_offline_vault',
        `width=${width},height=${height},left=${left},top=${top},status=no,resizable=yes,scrollbars=yes`
      );

      if (!popup) {
        setNotification({
          type: 'error',
          title: 'Popup Window Blocked',
          message: 'Your browser blocked the Google authentication popup. Please allow popups for this site and try again.'
        });
        return;
      }

      const handleMessage = (event: MessageEvent) => {
        if (event.data?.type === 'GOOGLE_VAULT_LINK_SUCCESS' || event.data?.type === 'OAUTH_AUTH_SUCCESS') {
          window.removeEventListener('message', handleMessage);
          fetchSecrets();
          setNotification({
            type: 'success',
            title: 'Google Account Linked Permanently',
            message: 'Your Google credential now includes offline access and refreshes automatically behind the scenes forever!'
          });
        }
      };

      window.addEventListener('message', handleMessage);
    } catch (err: any) {
      console.error('Failed to launch Google offline auth:', err);
      setNotification({
        type: 'error',
        title: 'Authentication Error',
        message: err.message || 'Failed to connect Google account.'
      });
    } finally {
      if (secretId) setRefreshingSecretId(null);
    }
  };

  const handleRefreshGoogleToken = async (secretId: string, serviceName: string) => {
    try {
      setRefreshingSecretId(secretId);
      const headers = { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
      };

      // 1. Try silent background refresh / upgrade first via stored refresh token
      const refreshRes = await fetch(`/api/vault/${secretId}/enable-forever-access`, {
        method: 'POST',
        headers
      });

      const refreshData = await refreshRes.json();
      if (refreshData.success) {
        await fetchSecrets();
        setNotification({
          type: 'success',
          title: refreshData.upgraded ? 'Forever Access Active' : 'Refreshed Silently',
          message: refreshData.message || 'Google access token was refreshed and perpetual offline refresh active.'
        });
        return;
      }

      // 2. If requires re-auth (e.g. no offline refresh token found), launch Google Offline OAuth popup
      await launchGoogleOfflineAuth(secretId, serviceName);
    } catch (err: any) {
      console.error('Failed to refresh Google token:', err);
      await launchGoogleOfflineAuth(secretId, serviceName);
    } finally {
      setRefreshingSecretId(null);
    }
  };

  const handleTestAllCredentials = async () => {
    try {
      setIsTestingAll(true);
      const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
      };
      const res = await fetch('/api/vault/test-all', {
        method: 'POST',
        headers
      });
      if (!res.ok) throw new Error('Failed to run batch credential test');
      const data = await res.json();
      
      const newResults: Record<string, any> = {};
      if (Array.isArray(data.results)) {
        for (const item of data.results) {
          newResults[item.id] = item;
        }
      }
      setTestResults(newResults);
      setTestSummary({
        total: data.total,
        validCount: data.validCount,
        expiredCount: data.expiredCount,
        invalidCount: data.invalidCount,
        refreshedCount: data.refreshedCount
      });

      await fetchSecrets();

      const issueCount = (data.expiredCount || 0) + (data.invalidCount || 0);
      if (issueCount === 0) {
        setNotification({
          type: 'success',
          title: 'All Credentials Valid',
          message: `All ${data.total} credentials verified successfully and are active.`
        });
      } else {
        setNotification({
          type: 'warning',
          title: 'Credentials Requiring Attention',
          message: `Tested ${data.total} credentials: found ${data.expiredCount} expired and ${data.invalidCount} invalid. You can refresh Google tokens or re-enter credentials below.`
        });
      }
    } catch (err: any) {
      console.error('Batch credential test error:', err);
      setNotification({
        type: 'error',
        title: 'Testing Failed',
        message: err.message || 'Failed to verify credentials.'
      });
    } finally {
      setIsTestingAll(false);
    }
  };

  const handleTestSingleCredential = async (secretId: string) => {
    try {
      setTestingSecretId(secretId);
      const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
      };
      const res = await fetch(`/api/vault/${secretId}/test`, {
        method: 'POST',
        headers
      });
      if (!res.ok) throw new Error('Failed to test credential');
      const result = await res.json();
      
      setTestResults(prev => ({ ...prev, [secretId]: result }));
      
      if (testSummary) {
        setTestSummary(prev => {
          if (!prev) return null;
          const allMap = { ...testResults, [secretId]: result };
          const resultsArr = Object.values(allMap);
          return {
            total: prev.total,
            validCount: resultsArr.filter(r => r.status === 'valid' || r.status === 'refreshed').length,
            expiredCount: resultsArr.filter(r => r.status === 'expired').length,
            invalidCount: resultsArr.filter(r => r.status === 'invalid').length,
            refreshedCount: resultsArr.filter(r => r.status === 'refreshed').length,
          };
        });
      }

      await fetchSecrets();

      if (result.status === 'valid' || result.status === 'refreshed') {
        setNotification({
          type: 'success',
          title: 'Credential Valid',
          message: result.message || 'Credential verified successfully.'
        });
      } else {
        setNotification({
          type: 'warning',
          title: result.status === 'expired' ? 'Credential Expired' : 'Credential Invalid',
          message: result.message || 'Verification failed. Please update or refresh this credential.'
        });
      }
    } catch (err: any) {
      console.error('Single credential test error:', err);
      setNotification({
        type: 'error',
        title: 'Test Failed',
        message: err.message || 'Failed to test credential.'
      });
    } finally {
      setTestingSecretId(null);
    }
  };

  const handleOpenReEnterModal = async (secret: VaultSecret, initialReason?: string) => {
    setReEnterSecretModal({ secret, initialReason });
    setReEnterAuthData({});
    setReEnterError(null);
    setShowReEnterSecret(false);
    const { type } = parseService(secret.service || '');
    try {
      const res = await fetch(`/api/vault/${secret.id}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        }
      });
      if (res.ok) {
        const d = await res.json();
        if (d.isJsonObject && d.fields && Object.keys(d.fields).length > 0) {
          setReEnterAuthData({
            ...d.fields,
            _isCustomJson: true,
            _jsonKeys: Object.keys(d.fields)
          });
        } else if (type === 'basic_auth' && d.rawValue) {
          try {
            const decoded = atob(d.rawValue);
            const idx = decoded.indexOf(':');
            if (idx !== -1) {
              setReEnterAuthData({
                username: decoded.slice(0, idx),
                password: decoded.slice(idx + 1)
              });
            }
          } catch (_) {}
        } else {
          setReEnterAuthData({
            token: d.rawValue ?? d.fields?.token ?? '',
            _isPlainString: true
          });
        }
      }
    } catch (_) {}
  };

  const handleSaveAndReTest = async () => {
    if (!reEnterSecretModal) return;
    const { secret } = reEnterSecretModal;
    const { type } = parseService(secret.service || '');
    
    const secretValue = buildSecretValue(type, reEnterAuthData);
    if (!secretValue) {
      setReEnterError('Please enter a new credential value before saving.');
      return;
    }

    try {
      setIsReEntering(true);
      setReEnterError(null);
      const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
      };

      // 1. Update secret in vault
      const updateRes = await fetch(`/api/vault/${secret.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          secretValue,
          status: 'ACTIVE'
        })
      });

      if (!updateRes.ok) throw new Error('Failed to update credential in vault');

      // 2. Immediately test the new credential
      const testRes = await fetch(`/api/vault/${secret.id}/test`, {
        method: 'POST',
        headers
      });

      const testResult = await testRes.json();
      setTestResults(prev => ({ ...prev, [secret.id]: testResult }));
      await fetchSecrets();

      if (testResult.status === 'valid' || testResult.status === 'refreshed') {
        setReEnterSecretModal(null);
        setNotification({
          type: 'success',
          title: 'Credential Updated & Verified',
          message: `Your updated ${parseService(secret.service).name} credential is now active and verified.`
        });
      } else {
        setReEnterError(`Saved, but verification test failed: ${testResult.message}`);
      }
    } catch (err: any) {
      console.error('Save & Re-test error:', err);
      setReEnterError(err.message || 'Failed to update and test credential.');
    } finally {
      setIsReEntering(false);
    }
  };

  const handleEnableForeverAccessAll = async () => {
    const googleSecretsNeedingForever = secrets.filter(s => {
      const isGoogle = s.service.toLowerCase().includes('google') || s.service.toLowerCase().includes('gmail') || s.service.toLowerCase().includes('sheet') || s.service.toLowerCase().includes('drive') || s.service.toLowerCase().includes('calendar') || s.service.toLowerCase().includes('doc') || s.service.toLowerCase().includes('task');
      return isGoogle && (!s.hasRefreshToken && !s.autoRefreshes);
    });

    if (googleSecretsNeedingForever.length === 0) {
      setNotification({
        type: 'info',
        title: 'Forever Access Active',
        message: 'All Google credentials in your vault already have Forever Access (offline refresh enabled).'
      });
      return;
    }

    setNotification({
      type: 'info',
      title: 'Enabling Forever Access...',
      message: `Linking persistent offline refresh to ${googleSecretsNeedingForever.length} Google credential(s).`
    });

    for (const sec of googleSecretsNeedingForever) {
      await handleRefreshGoogleToken(sec.id, sec.service);
      await handleTestSingleCredential(sec.id);
    }
  };

  const handleRefreshAllExpiredGoogle = async () => {
    const expiredGoogleSecrets = secrets.filter(s => {
      const isGoogle = s.service.toLowerCase().includes('google') || s.service.toLowerCase().includes('gmail') || s.service.toLowerCase().includes('sheet') || s.service.toLowerCase().includes('drive') || s.service.toLowerCase().includes('calendar') || s.service.toLowerCase().includes('doc');
      const isExpired = s.isExpired || testResults[s.id]?.status === 'expired';
      return isGoogle && isExpired;
    });

    if (expiredGoogleSecrets.length === 0) {
      setNotification({
        type: 'info',
        title: 'No Expired Google Tokens',
        message: 'All Google credentials in your vault are currently active.'
      });
      return;
    }

    setNotification({
      type: 'info',
      title: 'Refreshing Google Tokens...',
      message: `Attempting to refresh ${expiredGoogleSecrets.length} expired Google credential(s).`
    });

    for (const sec of expiredGoogleSecrets) {
      await handleRefreshGoogleToken(sec.id, sec.service);
      await handleTestSingleCredential(sec.id);
    }

    setNotification({
      type: 'success',
      title: 'Google Refresh Completed',
      message: 'Finished refreshing Google credentials.'
    });
  };

  const buildSecretValue = (type: CredentialType, data: any) => {
    if (data?._isCustomJson && Array.isArray(data._jsonKeys) && data._jsonKeys.length > 0) {
      const obj: Record<string, any> = {};
      for (const k of data._jsonKeys) {
        const val = data[k];
        obj[k] = typeof val === 'string' ? val.trim() : (val ?? '');
      }
      return JSON.stringify(obj);
    }
    if (data?._isPlainString) {
      return (data.token || '').trim();
    }
    if (type === 'basic_auth') {
      return btoa(`${(data.username || '').trim()}:${(data.password || '').trim()}`);
    } else if (type === 'bearer_auth' || type === 'webhook' || type === 'mcp') {
      return (data.token || '').trim();
    } else if (type === 'header_auth' || type === 'api_key') {
      return JSON.stringify({ name: (data.name || '').trim(), value: (data.value || '').trim() });
    }
    return '';
  };

  const handleAddSecret = async () => {
    if (!newService) return;
    const secretValue = buildSecretValue(newType, newAuthData);
    if (!secretValue) return;

    try {
      const prefixedService = `${newType}:${newService.trim()}`;
      await fetch('/api/vault', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` 
        },
        body: JSON.stringify({ service: prefixedService, secretValue })
      });
      setShowAddForm(false);
      setNewService('');
      setNewAuthData({});
      setNewType('api_key');
      fetchSecrets();
    } catch (error) {
      console.error(error);
    }
  };

  const parseService = (serviceStr: string): { type: CredentialType, name: string } => {
    if (serviceStr.startsWith('mcp:')) return { type: 'mcp', name: serviceStr.substring(4) };
    if (serviceStr.startsWith('basic_auth:')) return { type: 'basic_auth', name: serviceStr.substring(11) };
    if (serviceStr.startsWith('bearer_auth:')) return { type: 'bearer_auth', name: serviceStr.substring(12) };
    if (serviceStr.startsWith('header_auth:')) return { type: 'header_auth', name: serviceStr.substring(12) };
    if (serviceStr.startsWith('api_key:')) return { type: 'api_key', name: serviceStr.substring(8) };
    if (serviceStr.startsWith('webhook:')) return { type: 'webhook', name: serviceStr.substring(8) };
    return { type: 'api_key', name: serviceStr };
  };

  const getToolGroupForSecret = (secret: VaultSecret) => {
    // 1. Direct link to an installed tool config
    const linked = tools.filter(t => t.config?.vaultSecretId === secret.id || t.vaultSecretId === secret.id);
    if (linked.length > 0) {
      const firstTool = linked[0];
      const logoUrl = firstTool.config?.mcpConfig?.logoUrl || firstTool.config?.mcpConfig?.logo;
      return {
        id: firstTool.id || firstTool.name,
        name: linked.map(t => t.name).join(' & '),
        iconType: firstTool.type || firstTool.config?.type || 'tool',
        logoUrl,
        isInstalledTool: true,
      };
    }

    const { name, type } = parseService(secret.service || '');
    const lowerName = name.toLowerCase();

    // 2. Check installed tools matching name
    const matchedTool = tools.find(t => lowerName.includes(t.name.toLowerCase()) || t.name.toLowerCase().includes(lowerName));
    if (matchedTool) {
      const logoUrl = matchedTool.config?.mcpConfig?.logoUrl || matchedTool.config?.mcpConfig?.logo;
      return {
        id: matchedTool.id || matchedTool.name,
        name: matchedTool.name,
        iconType: matchedTool.type || matchedTool.config?.type || 'tool',
        logoUrl,
        isInstalledTool: true,
      };
    }

    // 3. Known services
    if (lowerName.includes('sheet')) return { id: 'google_sheets', name: 'Google Sheets', iconType: 'google', isInstalledTool: false };
    if (lowerName.includes('gmail')) return { id: 'gmail', name: 'Gmail', iconType: 'google', isInstalledTool: false };
    if (lowerName.includes('drive')) return { id: 'google_drive', name: 'Google Drive', iconType: 'google', isInstalledTool: false };
    if (lowerName.includes('calendar')) return { id: 'google_calendar', name: 'Google Calendar', iconType: 'google', isInstalledTool: false };
    if (lowerName.includes('doc')) return { id: 'google_docs', name: 'Google Docs', iconType: 'google', isInstalledTool: false };
    if (lowerName.includes('task')) return { id: 'google_tasks', name: 'Google Tasks', iconType: 'google', isInstalledTool: false };
    if (lowerName.includes('stripe')) return { id: 'stripe', name: 'Stripe API', iconType: 'stripe', isInstalledTool: false };
    if (lowerName.includes('github')) return { id: 'github', name: 'GitHub Integration', iconType: 'github', isInstalledTool: false };
    if (lowerName.includes('wordpress')) return { id: 'wordpress', name: 'WordPress', iconType: 'wordpress', isInstalledTool: false };
    if (lowerName.includes('slack')) return { id: 'slack', name: 'Slack Integration', iconType: 'slack', isInstalledTool: false };

    // 4. Default to credential name or type
    return {
      id: `standalone_${name}`,
      name: name || (type === 'mcp' ? 'MCP Server Tool' : type === 'webhook' ? 'Custom Webhook' : 'General Credentials'),
      iconType: type,
      isInstalledTool: false,
    };
  };

  const filteredSecrets = useMemo(() => {
    return secrets.filter(secret => {
      if (showOnlyIssues) {
        const testRes = testResults[secret.id];
        const hasIssue = (testRes && (testRes.status === 'expired' || testRes.status === 'invalid')) ||
          secret.isExpired ||
          secret.status === 'REVOKED';
        if (!hasIssue) return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const { name, type } = parseService(secret.service || '');
      const group = getToolGroupForSecret(secret);
      const linkedTools = tools.filter(t => t.config?.vaultSecretId === secret.id || t.vaultSecretId === secret.id).map(t => t.name).join(' ');

      return (
        name.toLowerCase().includes(q) ||
        secret.service.toLowerCase().includes(q) ||
        type.toLowerCase().includes(q) ||
        (secret.keyPrefix && secret.keyPrefix.toLowerCase().includes(q)) ||
        group.name.toLowerCase().includes(q) ||
        linkedTools.toLowerCase().includes(q) ||
        (secret.isExpired && 'expired'.includes(q)) ||
        (!secret.isExpired && 'active'.includes(q))
      );
    });
  }, [secrets, searchQuery, tools, showOnlyIssues, testResults]);

  const sortedSecrets = useMemo(() => {
    return [...filteredSecrets].sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.addedAt || 0).getTime() - new Date(a.addedAt || 0).getTime();
      }
      if (sortBy === 'oldest') {
        return new Date(a.addedAt || 0).getTime() - new Date(b.addedAt || 0).getTime();
      }
      if (sortBy === 'name-asc') {
        const nameA = parseService(a.service || '').name.toLowerCase();
        const nameB = parseService(b.service || '').name.toLowerCase();
        return nameA.localeCompare(nameB);
      }
      if (sortBy === 'name-desc') {
        const nameA = parseService(a.service || '').name.toLowerCase();
        const nameB = parseService(b.service || '').name.toLowerCase();
        return nameB.localeCompare(nameA);
      }
      if (sortBy === 'status') {
        // Expired first, then Active, then Revoked
        const getRank = (s: VaultSecret) => {
          if (s.isExpired) return 0;
          if (s.status !== 'REVOKED') return 1;
          return 2;
        };
        return getRank(a) - getRank(b);
      }
      return 0;
    });
  }, [filteredSecrets, sortBy]);

  const groupedSecrets = useMemo(() => {
    const groupsMap = new Map<string, {
      groupKey: string;
      toolName: string;
      iconType?: string;
      logoUrl?: string;
      isInstalledTool: boolean;
      secrets: VaultSecret[];
      hasExpired: boolean;
    }>();

    for (const secret of sortedSecrets) {
      const groupInfo = getToolGroupForSecret(secret);
      const key = groupInfo.name;
      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          groupKey: key,
          toolName: groupInfo.name,
          iconType: groupInfo.iconType,
          logoUrl: (groupInfo as any).logoUrl,
          isInstalledTool: groupInfo.isInstalledTool,
          secrets: [],
          hasExpired: false
        });
      }
      const g = groupsMap.get(key)!;
      g.secrets.push(secret);
      if (secret.isExpired) {
        g.hasExpired = true;
      }
    }

    return Array.from(groupsMap.values());
  }, [sortedSecrets, tools]);

  const handleStartEdit = async (secret: VaultSecret) => {
    setEditingId(secret.id);
    const { type, name } = parseService(secret.service || '');
    setEditService(name);
    setEditType(type);
    setEditAuthData({});
    setEditBlockedApiKeys(secret.blockedApiKeys || []);
    setShowEditSecret(false);

    try {
      const res = await fetch(`/api/vault/${secret.id}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        }
      });
      if (res.ok) {
        const d = await res.json();
        if (d.isJsonObject && d.fields && Object.keys(d.fields).length > 0) {
          setEditAuthData({
            ...d.fields,
            _isCustomJson: true,
            _jsonKeys: Object.keys(d.fields)
          });
        } else if (type === 'basic_auth' && d.rawValue) {
          try {
            const decoded = atob(d.rawValue);
            const idx = decoded.indexOf(':');
            if (idx !== -1) {
              setEditAuthData({
                username: decoded.slice(0, idx),
                password: decoded.slice(idx + 1)
              });
            }
          } catch (_) {}
        } else {
          setEditAuthData({
            token: d.rawValue ?? d.fields?.token ?? '',
            _isPlainString: true
          });
        }
      }
    } catch (err) {
      console.error('Failed to load stored secret fields for editing:', err);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editService.trim()) return;
    try {
      const prefixedService = `${editType}:${editService.trim()}`;
      const body: any = { service: prefixedService, blockedApiKeys: editBlockedApiKeys };
      
      // Only update secretValue if fields were actually populated/edited
      const hasEdits = Object.entries(editAuthData).some(([k, v]) => !k.startsWith('_') && v !== undefined && v !== '');
      if (hasEdits) {
        body.secretValue = buildSecretValue(editType, editAuthData);
      }

      await fetch(`/api/vault/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify(body)
      });
      setEditingId(null);
      fetchSecrets();
    } catch (error) {
      console.error(error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/vault/${id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({ status: 'DELETED' })
      });
      if (res.ok) {
        setSecrets(prev => prev.filter(s => s.id !== id));
      }
      fetchSecrets();
    } catch (error) {
      console.error(error);
    }
  };

  const renderAuthFields = (type: CredentialType, data: any, setData: (data: any) => void, showSecret: boolean, setShowSecret: (s: boolean) => void, isEdit = false) => {
    const updateField = (field: string, value: string) => setData({ ...data, [field]: value });

    if (isEdit && data?._isCustomJson && Array.isArray(data._jsonKeys) && data._jsonKeys.length > 0) {
      const sensitivePatterns = ['password', 'pass', 'secret', 'token', 'key', 'value'];
      return (
        <>
          {data._jsonKeys.map((fieldKey: string) => {
            const lowerKey = fieldKey.toLowerCase();
            const isSensitive = sensitivePatterns.some(p => lowerKey.includes(p)) && !lowerKey.includes('name') && !lowerKey.includes('user') && !lowerKey.includes('host') && !lowerKey.includes('port') && !lowerKey.includes('sid') && !lowerKey.includes('url') && !lowerKey.includes('email');
            const label = fieldKey.replace(/_/g, ' ');
            const rawVal = data[fieldKey];
            const strVal = typeof rawVal === 'object' && rawVal !== null ? JSON.stringify(rawVal) : String(rawVal ?? '');

            return (
              <div key={fieldKey} className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex justify-between items-center">
                  <span>{label}</span>
                  {isSensitive && (
                    <button type="button" onClick={() => setShowSecret(!showSecret)} className="text-purple-600 hover:text-purple-800 font-normal lowercase flex items-center gap-0.5 text-[10px]">
                      {showSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      {showSecret ? 'hide' : 'show'}
                    </button>
                  )}
                </label>
                <input
                  type={isSensitive && !showSecret ? 'password' : 'text'}
                  value={strVal}
                  onChange={(e) => updateField(fieldKey, e.target.value)}
                  placeholder={`Enter ${label}...`}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 font-mono"
                />
              </div>
            );
          })}
        </>
      );
    }

    if (isEdit && data?._isPlainString) {
      return (
        <div className="space-y-1.5 col-span-2">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex justify-between items-center">
            <span>{type === 'bearer_auth' ? 'Bearer Token' : type === 'api_key' ? 'API Key / Token' : 'Secret Value'}</span>
            <button type="button" onClick={() => setShowSecret(!showSecret)} className="text-purple-600 hover:text-purple-800 font-normal lowercase flex items-center gap-0.5 text-[10px]">
              {showSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              {showSecret ? 'hide' : 'show'}
            </button>
          </label>
          <input
            type={showSecret ? "text" : "password"}
            value={data.token || ''}
            onChange={(e) => updateField('token', e.target.value)}
            placeholder="Paste API key or token here..."
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 font-mono"
          />
        </div>
      );
    }
    
    if (type === 'basic_auth') {
      return (
        <>
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700">Username</label>
            <input type="text" value={data.username || ''} onChange={(e) => updateField('username', e.target.value)} placeholder={isEdit ? "(unchanged)" : "Username"} className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 font-mono" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex justify-between items-center">
              <span>Password</span>
              <button type="button" onClick={() => setShowSecret(!showSecret)} className="text-purple-600 hover:text-purple-800 font-normal lowercase flex items-center gap-0.5 text-[10px]">
                {showSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                {showSecret ? 'hide' : 'show'}
              </button>
            </label>
            <input type={showSecret ? "text" : "password"} value={data.password || ''} onChange={(e) => updateField('password', e.target.value)} placeholder={isEdit ? "(unchanged)" : "Password"} className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 font-mono" />
          </div>
        </>
      );
    }

    if (type === 'header_auth' || type === 'api_key') {
      return (
        <>
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700">{type === 'header_auth' ? 'Header Name' : 'Key Name'}</label>
            <input type="text" value={data.name || ''} onChange={(e) => updateField('name', e.target.value)} placeholder={isEdit ? "(unchanged)" : type === 'header_auth' ? 'e.g. X-Api-Key' : 'e.g. api_key'} className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 font-mono" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex justify-between items-center">
              <span>{type === 'header_auth' ? 'Header Value' : 'Key Value'}</span>
              <button type="button" onClick={() => setShowSecret(!showSecret)} className="text-purple-600 hover:text-purple-800 font-normal lowercase flex items-center gap-0.5 text-[10px]">
                {showSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                {showSecret ? 'hide' : 'show'}
              </button>
            </label>
            <input type={showSecret ? "text" : "password"} value={data.value || ''} onChange={(e) => updateField('value', e.target.value)} placeholder={isEdit ? "(unchanged)" : "Value..."} className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 font-mono" />
          </div>
        </>
      );
    }

    // Default for bearer_auth, webhook, mcp
    return (
      <div className="space-y-1.5 col-span-2 md:col-span-1">
        <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex justify-between items-center">
          <span>{type === 'bearer_auth' ? 'Bearer Token' : 'API Secret Value'}</span>
          <button type="button" onClick={() => setShowSecret(!showSecret)} className="text-purple-600 hover:text-purple-800 font-normal lowercase flex items-center gap-0.5 text-[10px]">
            {showSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            {showSecret ? 'hide' : 'show'}
          </button>
        </label>
        <input type={showSecret ? "text" : "password"} value={data.token || ''} onChange={(e) => updateField('token', e.target.value)} placeholder={isEdit ? "(unchanged)" : "Paste token here..."} className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 font-mono" />
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security Vault"
        description="Encrypted storage for external service keys. Tools reference keys by name while OAuth tokens refresh automatically behind the scenes."
        badge={`${secrets.length} Credentials`}
        actions={
          !showAddForm && (
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <button 
                onClick={() => setShowGoogleModal(true)}
                className="flex items-center justify-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 text-xs font-semibold rounded-lg shadow-xs transition-colors shrink-0 cursor-pointer"
                title="Configure Google Cloud OAuth 2.0 Web Client ID & Secret in your Vault"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"/>
                  <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.6h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.9z"/>
                  <path fill="#FBBC05" d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3 0-.8.1-1.6.4-2.3L1.9 7.3C.7 9.7 0 12.3 0 15.2s.7 5.5 1.9 7.9l3.7-2.9z"/>
                  <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16c1.8 3.7 5.6 7 10.1 7z"/>
                </svg>
                <span>Google OAuth App</span>
                {googleConfig?.inVault ? (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-emerald-200" title="Configured in Vault" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-amber-500 ring-2 ring-amber-200" title="Setup Required in Vault" />
                )}
              </button>
              <button 
                onClick={handleTestAllCredentials}
                disabled={isTestingAll || secrets.length === 0}
                className="flex items-center justify-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 text-xs font-semibold rounded-lg shadow-xs transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                title="Test all credentials against live service APIs to verify validity and token expiration"
              >
                <PlayCircle className={`w-4 h-4 text-indigo-600 ${isTestingAll ? 'animate-spin' : ''}`} />
                <span>{isTestingAll ? 'Testing All...' : 'Test All Credentials'}</span>
              </button>
              <button 
                onClick={() => setShowAddForm(true)}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Credential
              </button>
            </div>
          )
        }
      />

      {showAddForm && (
        <Card className="border-purple-200 shadow-md bg-purple-50/40 rounded-2xl overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between p-4 sm:p-5 border-b border-purple-100 bg-white/60">
            <CardTitle className="text-purple-950 text-sm font-bold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-purple-600" />
              Store New Credential in Vault
            </CardTitle>
            <button onClick={() => setShowAddForm(false)} className="text-slate-400 hover:text-slate-600 p-1">
              <X className="w-4 h-4" />
            </button>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
              <div className="space-y-1.5 md:col-span-1">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700">Type</label>
                <select
                  value={newType}
                  onChange={(e) => { setNewType(e.target.value as CredentialType); setNewAuthData({}); }}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                >
                  <option value="basic_auth">Basic Auth</option>
                  <option value="header_auth">Header Auth</option>
                  <option value="bearer_auth">Bearer Auth</option>
                  <option value="api_key">API Key</option>
                  <option value="webhook">Webhook</option>
                  <option value="mcp">MCP Credential</option>
                </select>
              </div>
              <div className="space-y-1.5 md:col-span-1">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700">Identifier Name</label>
                <input 
                  type="text" 
                  placeholder="e.g. Stripe API Key"
                  value={newService}
                  onChange={(e) => setNewService(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                />
              </div>
              {renderAuthFields(newType, newAuthData, setNewAuthData, showNewSecret, setShowNewSecret, false)}
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-purple-100">
              <button 
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-all"
              >
                Cancel
              </button>
              <button 
                onClick={handleAddSecret}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-xl shadow transition-all"
              >
                Save Credential
              </button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Notification Toast / Modal Pop */}
      {notification && (
        <div className="fixed inset-x-0 top-6 z-50 flex justify-center px-4 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-200">
          <div className={`pointer-events-auto max-w-lg w-full p-4 rounded-2xl shadow-2xl border flex items-start gap-3.5 backdrop-blur-md ${
            notification.type === 'warning' 
              ? 'bg-amber-50/95 border-amber-300 text-amber-950 shadow-amber-500/10'
              : notification.type === 'error'
                ? 'bg-rose-50/95 border-rose-300 text-rose-950 shadow-rose-500/10'
                : 'bg-emerald-50/95 border-emerald-300 text-emerald-950 shadow-emerald-500/10'
          }`}>
            <div className={`p-2.5 rounded-xl shrink-0 ${
              notification.type === 'warning' 
                ? 'bg-amber-100 text-amber-700' 
                : notification.type === 'error' 
                  ? 'bg-rose-100 text-rose-700' 
                  : 'bg-emerald-100 text-emerald-700'
            }`}>
              {notification.type === 'warning' ? (
                <AlertTriangle className="w-5 h-5" />
              ) : notification.type === 'error' ? (
                <AlertCircle className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
            </div>
            <div className="flex-1 text-xs pt-0.5">
              <h4 className="font-bold text-sm leading-tight text-slate-900">{notification.title}</h4>
              <p className="mt-1 text-slate-600 leading-relaxed">{notification.message}</p>
              {notification.action && (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => {
                      const act = notification.action?.onClick;
                      setNotification(null);
                      act?.();
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer ${
                      notification.type === 'warning'
                        ? 'bg-amber-600 text-white hover:bg-amber-700 shadow-amber-600/20'
                        : 'bg-rose-600 text-white hover:bg-rose-700 shadow-rose-600/20'
                    }`}
                  >
                    {notification.action.label}
                  </button>
                  <button
                    onClick={() => setNotification(null)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
            <button 
              onClick={() => setNotification(null)} 
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 shrink-0 transition-colors"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Credential Verification Report Banner */}
      {testSummary && (
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-5 shadow-lg border border-slate-700/60 animate-in fade-in slide-in-from-top-2">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className={`p-2.5 rounded-xl shrink-0 ${
                testSummary.expiredCount + testSummary.invalidCount === 0
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
              }`}>
                {testSummary.expiredCount + testSummary.invalidCount === 0 ? (
                  <ShieldCheck className="w-6 h-6" />
                ) : (
                  <AlertTriangle className="w-6 h-6" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-black tracking-tight">Credential Verification Report</h3>
                  <span className="text-[10px] font-mono bg-white/10 px-2 py-0.5 rounded text-slate-300 font-bold">
                    Tested Live
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  {testSummary.expiredCount + testSummary.invalidCount === 0
                    ? `All ${testSummary.total} credentials verified successfully and are ready for execution across your tools and agents.`
                    : `Identified ${testSummary.expiredCount} expired and ${testSummary.invalidCount} invalid credential(s). Remediation actions are available below.`}
                </p>

                {/* Metric Badges */}
                <div className="flex items-center gap-2 mt-3 flex-wrap">
                  <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white/10 text-white flex items-center gap-1.5 border border-white/10">
                    <span>Total:</span>
                    <strong>{testSummary.total}</strong>
                  </span>
                  <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Valid:</span>
                    <strong>{testSummary.validCount}</strong>
                  </span>
                  {testSummary.expiredCount > 0 && (
                    <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      <span>Expired:</span>
                      <strong>{testSummary.expiredCount}</strong>
                    </span>
                  )}
                  {testSummary.invalidCount > 0 && (
                    <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                      <span>Invalid:</span>
                      <strong>{testSummary.invalidCount}</strong>
                    </span>
                  )}
                  {testSummary.refreshedCount > 0 && (
                    <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                      <span>Auto-Refreshed:</span>
                      <strong>{testSummary.refreshedCount}</strong>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0 self-end md:self-center">
              {testSummary.expiredCount + testSummary.invalidCount > 0 && (
                <button
                  onClick={() => setShowOnlyIssues(!showOnlyIssues)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    showOnlyIssues
                      ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                      : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>{showOnlyIssues ? 'Showing Issues Only' : `Filter Issues (${testSummary.expiredCount + testSummary.invalidCount})`}</span>
                </button>
              )}

              {secrets.some(s => (s.service.toLowerCase().includes('google') || s.service.toLowerCase().includes('sheet') || s.service.toLowerCase().includes('drive') || s.service.toLowerCase().includes('gmail') || s.service.toLowerCase().includes('calendar') || s.service.toLowerCase().includes('doc') || s.service.toLowerCase().includes('task')) && (!s.hasRefreshToken && !s.autoRefreshes)) && (
                <button
                  onClick={handleEnableForeverAccessAll}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white transition-all shadow-md shadow-purple-600/30 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Enable Forever Access</span>
                </button>
              )}

              {secrets.some(s => (s.service.toLowerCase().includes('google') || s.service.toLowerCase().includes('sheet') || s.service.toLowerCase().includes('drive') || s.service.toLowerCase().includes('gmail') || s.service.toLowerCase().includes('calendar') || s.service.toLowerCase().includes('doc') || s.service.toLowerCase().includes('task')) && (s.isExpired || testResults[s.id]?.status === 'expired')) && (
                <button
                  onClick={handleRefreshAllExpiredGoogle}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white transition-all shadow-md shadow-purple-600/20 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh All Google Tokens</span>
                </button>
              )}

              <button
                onClick={() => { setTestSummary(null); setShowOnlyIssues(false); }}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
                title="Dismiss report"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="w-full">
        <Card className="w-full shadow-sm border-slate-200/80 rounded-2xl overflow-hidden bg-white">
          <CardHeader className="border-b border-slate-100 py-4 px-5 bg-slate-50/50">
            <CardTitle className="text-slate-800 text-sm font-bold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-purple-600" />
                Active Vault Credentials
              </span>
              <div className="flex items-center gap-2">
                {secrets.some(s => s.isExpired) && (
                  <span className="flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    {secrets.filter(s => s.isExpired).length} Expired
                  </span>
                )}
                <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700">
                  {secrets.length} items
                </span>
              </div>
            </CardTitle>
          </CardHeader>

          {/* Search, Filter & View Controls Toolbar */}
          <div className="p-4 border-b border-slate-100 bg-white flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by tool name, credential identifier, type, or status..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400 transition-all"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sort & View Mode Controls */}
            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              {/* Sort Selector */}
              <div className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100/70 border border-slate-200 rounded-xl px-2.5 py-1.5 transition-colors">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer pr-1"
                >
                  <option value="newest">Sort: Newest Added</option>
                  <option value="oldest">Sort: Oldest Added</option>
                  <option value="status">Sort: Expired First</option>
                  <option value="name-asc">Sort: Name (A-Z)</option>
                  <option value="name-desc">Sort: Name (Z-A)</option>
                </select>
              </div>

              {/* View Mode Toggle: Grouped by Tool vs Flat List */}
              <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                <button
                  onClick={() => setViewMode('grouped')}
                  title="Group credentials by tool"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    viewMode === 'grouped'
                      ? 'bg-white text-purple-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Grouped by Tool</span>
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  title="View as continuous list"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    viewMode === 'list'
                      ? 'bg-white text-purple-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>All Keys</span>
                </button>
              </div>
            </div>
          </div>

          <CardContent className="p-0">
            {/* Empty Vault State */}
            {secrets.length === 0 && (
              <div className="p-12 text-center text-slate-500">
                <KeyRound className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p className="font-bold text-slate-800 text-sm">No credentials added yet.</p>
                <p className="text-xs text-slate-500 mt-1">Credentials stored in the vault will be isolated from agent context.</p>
              </div>
            )}

            {/* No Search Results State */}
            {secrets.length > 0 && filteredSecrets.length === 0 && (
              <div className="p-10 text-center text-slate-500">
                <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="font-bold text-slate-800 text-sm">No matching credentials found</p>
                <p className="text-xs text-slate-500 mt-1">No vault items match your search &ldquo;{searchQuery}&rdquo;</p>
                <button
                  onClick={() => setSearchQuery('')}
                  className="mt-3 px-3 py-1.5 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-lg border border-purple-200 transition-colors cursor-pointer"
                >
                  Clear Search Filter
                </button>
              </div>
            )}

            {/* Grouped by Tool View */}
            {viewMode === 'grouped' && groupedSecrets.length > 0 && (
              <div className="divide-y divide-slate-200/80">
                {groupedSecrets.map((group) => (
                  <div key={group.groupKey} className="overflow-hidden">
                    {/* Tool Group Header */}
                    <div className="bg-slate-50/80 px-5 py-3 border-b border-slate-100 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-white border border-slate-200/80 shadow-xs flex items-center justify-center shrink-0 overflow-hidden p-1">
                          {getIntegrationIcon(group.toolName, group.iconType, group.logoUrl, "w-4 h-4 object-contain")}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-slate-900 tracking-tight">{group.toolName}</span>
                          {group.isInstalledTool && (
                            <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded font-bold border border-indigo-200/60 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-indigo-600" />
                              Active Tool
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {group.hasExpired && (
                          <span className="flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200">
                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                            Needs Refresh
                          </span>
                        )}
                        <span className="text-[11px] font-mono font-bold text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                          {group.secrets.length} {group.secrets.length === 1 ? 'key' : 'keys'}
                        </span>
                      </div>
                    </div>

                    {/* Group Secrets Rows */}
                    <div className="divide-y divide-slate-100">
                      {group.secrets.map((secret) => {
                        const isEditing = editingId === secret.id;
                        const { type, name } = parseService(secret.service || '');

                        return (
                          <div key={secret.id} className="p-5 hover:bg-slate-50/50 transition-colors">
                            {isEditing ? (
                              <div className="space-y-4">
                                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                                  <Edit3 className="w-4 h-4 text-purple-600" />
                                  <span className="text-xs font-bold text-slate-800">Edit Vault Credential</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
                                  <div className="space-y-1.5 md:col-span-1">
                                    <label className="text-xs font-bold uppercase tracking-wider text-slate-700">Type</label>
                                    <select
                                      value={editType}
                                      onChange={(e) => { setEditType(e.target.value as CredentialType); setEditAuthData({}); }}
                                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                                    >
                                      <option value="basic_auth">Basic Auth</option>
                                      <option value="header_auth">Header Auth</option>
                                      <option value="bearer_auth">Bearer Auth</option>
                                      <option value="api_key">API Key</option>
                                      <option value="webhook">Webhook</option>
                                      <option value="mcp">MCP Credential</option>
                                    </select>
                                  </div>
                                  <div className="space-y-1.5 md:col-span-1">
                                    <label className="text-xs font-bold uppercase tracking-wider text-slate-700">Name</label>
                                    <input 
                                      type="text"
                                      value={editService}
                                      onChange={(e) => setEditService(e.target.value)}
                                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                                    />
                                  </div>
                                  {renderAuthFields(editType, editAuthData, setEditAuthData, showEditSecret, setShowEditSecret, true)}
                                  <div className="md:col-span-4 mt-2">
                                    <label className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2 block">API Key Access Rules</label>
                                    <div className="space-y-2 border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                                      {apiKeys.length === 0 ? (
                                        <div className="text-xs text-slate-500">No API keys generated on the platform yet.</div>
                                      ) : (
                                        apiKeys.map(k => {
                                          const isBlocked = editBlockedApiKeys.includes(k.id);
                                          return (
                                            <div key={k.id} className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-100">
                                              <div className="flex items-center gap-2">
                                                <KeyRound className="w-4 h-4 text-slate-400" />
                                                <span className="text-sm font-semibold text-slate-700">{k.name}</span>
                                              </div>
                                              <button
                                                onClick={() => {
                                                  if (isBlocked) {
                                                    setEditBlockedApiKeys(editBlockedApiKeys.filter(id => id !== k.id));
                                                  } else {
                                                    setEditBlockedApiKeys([...editBlockedApiKeys, k.id]);
                                                  }
                                                }}
                                                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                                                  isBlocked 
                                                    ? 'bg-rose-100 text-rose-700 hover:bg-rose-200 border border-rose-200' 
                                                    : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 border border-emerald-200'
                                                }`}
                                              >
                                                {isBlocked ? 'Blocked' : 'Allowed'}
                                              </button>
                                            </div>
                                          );
                                        })
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                  <button onClick={() => setEditingId(null)} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg">Cancel</button>
                                  <button onClick={() => handleSaveEdit(secret.id)} className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-lg shadow">Save Changes</button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-start gap-4">
                                  <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-center shrink-0 overflow-hidden p-2 mt-0.5">
                                    {getIntegrationIcon(name || secret.service, type, undefined, "w-5 h-5 object-contain")}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <h3 className="font-bold text-slate-900 font-mono text-sm">{name}</h3>
                                    </div>
                                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                                      <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                                        {type.replace('_', ' ')}
                                      </span>

                                      {/* Testing in Progress Pill */}
                                      {testingSecretId === secret.id ? (
                                        <div className="flex items-center gap-1 text-[11px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 font-bold">
                                          <RefreshCw className="w-3 h-3 animate-spin text-blue-600" />
                                          <span>Verifying...</span>
                                        </div>
                                      ) : testResults[secret.id] ? (
                                        // Verified Test Result Badges
                                        testResults[secret.id].status === 'valid' ? (
                                          <div className="flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 font-bold">
                                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                            <span>Verified Active</span>
                                          </div>
                                        ) : testResults[secret.id].status === 'refreshed' ? (
                                          <div className="flex items-center gap-1 text-[11px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200 font-bold">
                                            <Sparkles className="w-3 h-3 text-purple-600" />
                                            <span>Auto-Refreshed</span>
                                          </div>
                                        ) : testResults[secret.id].status === 'expired' ? (
                                          <div className="flex items-center gap-1 text-[11px] text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md border border-amber-300 font-bold">
                                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                                            <span>Expired</span>
                                          </div>
                                        ) : (
                                          <div className="flex items-center gap-1 text-[11px] text-rose-800 bg-rose-100 px-2 py-0.5 rounded-md border border-rose-300 font-bold">
                                            <AlertCircle className="w-3 h-3 text-rose-600" />
                                            <span>Invalid</span>
                                          </div>
                                        )
                                      ) : (
                                        // Standard Fallback Status Badges
                                        secret.status === 'REVOKED' ? (
                                          <div className="flex items-center gap-1 text-[11px] text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200 font-bold">
                                            <AlertCircle className="w-3 h-3 text-rose-600" />
                                            <span>Revoked</span>
                                          </div>
                                        ) : secret.isExpired ? (
                                          <div className="flex items-center gap-1 text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 font-bold">
                                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                                            <span>Expired</span>
                                          </div>
                                        ) : (
                                          <div className="flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 font-bold">
                                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                            <span>Active</span>
                                          </div>
                                        )
                                      )}

                                      {/* Auto-Refresh / Forever Access Badge */}
                                      {(secret.autoRefreshes || secret.hasRefreshToken) ? (
                                        <div className="flex items-center gap-1 text-[11px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200 font-semibold" title="Perpetual offline refresh token active — never expires.">
                                          <Sparkles className="w-3 h-3 text-purple-600" />
                                          <span>Forever Access</span>
                                        </div>
                                      ) : ((secret.service.toLowerCase().includes('google') || secret.service.toLowerCase().includes('sheet') || secret.service.toLowerCase().includes('drive') || secret.service.toLowerCase().includes('calendar') || secret.service.toLowerCase().includes('gmail') || secret.service.toLowerCase().includes('doc') || secret.service.toLowerCase().includes('task')) && (
                                        <div className="flex items-center gap-1 text-[11px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 font-medium" title="Temporary 1-hour access token without offline refresh token.">
                                          <Clock className="w-3 h-3 text-amber-600" />
                                          <span>1-Hr Temporary</span>
                                        </div>
                                      ))}
                                    </div>

                                    {/* Test Result Diagnostic Callout */}
                                    {testResults[secret.id]?.message && (
                                      <div className={`mt-2.5 text-xs rounded-xl px-3 py-1.5 flex items-start gap-1.5 border font-mono ${
                                        testResults[secret.id].status === 'valid'
                                          ? 'bg-emerald-50/70 border-emerald-200/80 text-emerald-800'
                                          : testResults[secret.id].status === 'refreshed'
                                            ? 'bg-purple-50/70 border-purple-200/80 text-purple-800'
                                            : testResults[secret.id].status === 'expired'
                                              ? 'bg-amber-50 border-amber-200 text-amber-900'
                                              : 'bg-rose-50 border-rose-200 text-rose-900'
                                      }`}>
                                        <span className="font-sans font-bold shrink-0">Diagnosis:</span>
                                        <span className="break-all">{testResults[secret.id].message}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                                  {/* Test Single Credential Button */}
                                  <button
                                    onClick={() => handleTestSingleCredential(secret.id)}
                                    disabled={testingSecretId === secret.id || isTestingAll}
                                    title="Verify this credential live against the provider API"
                                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-xl border border-slate-200 hover:border-slate-300 transition-all cursor-pointer disabled:opacity-50 shadow-xs"
                                  >
                                    <PlayCircle className={`w-3.5 h-3.5 text-purple-600 ${testingSecretId === secret.id ? 'animate-spin' : ''}`} />
                                    <span>{testingSecretId === secret.id ? 'Testing...' : 'Test'}</span>
                                  </button>

                                  {/* Remediation for Google Credential */}
                                  {(secret.service.toLowerCase().includes('google') || secret.service.toLowerCase().includes('sheet') || secret.service.toLowerCase().includes('drive') || secret.service.toLowerCase().includes('calendar') || secret.service.toLowerCase().includes('gmail') || secret.service.toLowerCase().includes('doc') || secret.service.toLowerCase().includes('task')) ? (
                                    (!secret.hasRefreshToken && !secret.autoRefreshes) ? (
                                      <button
                                        onClick={async () => {
                                          await handleRefreshGoogleToken(secret.id, secret.service);
                                          await handleTestSingleCredential(secret.id);
                                        }}
                                        disabled={refreshingSecretId === secret.id}
                                        title="Enable permanent forever access via offline refresh"
                                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer disabled:opacity-50 shadow-xs text-purple-900 bg-purple-100 hover:bg-purple-200 border-purple-300"
                                      >
                                        <Sparkles className={`w-3.5 h-3.5 ${refreshingSecretId === secret.id ? 'animate-spin text-purple-700' : 'text-purple-700'}`} />
                                        <span>{refreshingSecretId === secret.id ? 'Upgrading...' : 'Enable Forever Access'}</span>
                                      </button>
                                    ) : (
                                      (secret.isExpired || testResults[secret.id]?.status === 'expired' || testResults[secret.id]?.status === 'invalid' || testResults[secret.id]?.canRefresh) && (
                                        <button
                                          onClick={async () => {
                                            await handleRefreshGoogleToken(secret.id, secret.service);
                                            await handleTestSingleCredential(secret.id);
                                          }}
                                          disabled={refreshingSecretId === secret.id}
                                          title="Refresh Google access token using stored refresh token or OAuth consent"
                                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer disabled:opacity-50 shadow-xs text-amber-900 bg-amber-100 hover:bg-amber-200 border-amber-300"
                                        >
                                          <RefreshCw className={`w-3.5 h-3.5 ${refreshingSecretId === secret.id ? 'animate-spin text-current' : 'text-current'}`} />
                                          <span>{refreshingSecretId === secret.id ? 'Refreshing...' : 'Refresh Token'}</span>
                                        </button>
                                      )
                                    )
                                  ) : (
                                    // Remediation for Non-Google Credential: Re-enter Credential Modal
                                    (secret.isExpired || testResults[secret.id]?.status === 'expired' || testResults[secret.id]?.status === 'invalid' || secret.status === 'REVOKED') && (
                                      <button
                                        onClick={() => handleOpenReEnterModal(secret, testResults[secret.id]?.message)}
                                        title="Re-enter updated API key or credentials"
                                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer shadow-xs text-rose-800 bg-rose-50 hover:bg-rose-100 border-rose-200"
                                      >
                                        <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                                        <span>Re-enter Credential</span>
                                      </button>
                                    )
                                  )}

                                  <button onClick={() => handleStartEdit(secret)} className="p-2 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-xl transition-colors" title="Edit Credential">
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button onClick={() => handleDelete(secret.id)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors" title="Delete Credential">
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Flat List View */}
            {viewMode === 'list' && sortedSecrets.length > 0 && (
              <div className="divide-y divide-slate-100">
                {sortedSecrets.map((secret) => {
                  const isEditing = editingId === secret.id;
                  const { type, name } = parseService(secret.service || '');

                  return (
                    <div key={secret.id} className="p-5 hover:bg-slate-50/50 transition-colors">
                      {isEditing ? (
                        <div className="space-y-4">
                          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                            <Edit3 className="w-4 h-4 text-purple-600" />
                            <span className="text-xs font-bold text-slate-800">Edit Vault Credential</span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
                            <div className="space-y-1.5 md:col-span-1">
                              <label className="text-xs font-bold uppercase tracking-wider text-slate-700">Type</label>
                              <select
                                value={editType}
                                onChange={(e) => { setEditType(e.target.value as CredentialType); setEditAuthData({}); }}
                                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                              >
                                <option value="basic_auth">Basic Auth</option>
                                <option value="header_auth">Header Auth</option>
                                <option value="bearer_auth">Bearer Auth</option>
                                <option value="api_key">API Key</option>
                                <option value="webhook">Webhook</option>
                                <option value="mcp">MCP Credential</option>
                              </select>
                            </div>
                            <div className="space-y-1.5 md:col-span-1">
                              <label className="text-xs font-bold uppercase tracking-wider text-slate-700">Name</label>
                              <input 
                                type="text"
                                value={editService}
                                onChange={(e) => setEditService(e.target.value)}
                                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                              />
                            </div>
                            {renderAuthFields(editType, editAuthData, setEditAuthData, showEditSecret, setShowEditSecret, true)}
                            <div className="md:col-span-4 mt-2">
                              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2 block">API Key Access Rules</label>
                              <div className="space-y-2 border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                                {apiKeys.length === 0 ? (
                                  <div className="text-xs text-slate-500">No API keys generated on the platform yet.</div>
                                ) : (
                                  apiKeys.map(k => {
                                    const isBlocked = editBlockedApiKeys.includes(k.id);
                                    return (
                                      <div key={k.id} className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-100">
                                        <div className="flex items-center gap-2">
                                          <KeyRound className="w-4 h-4 text-slate-400" />
                                          <span className="text-sm font-semibold text-slate-700">{k.name}</span>
                                        </div>
                                        <button
                                          onClick={() => {
                                            if (isBlocked) {
                                              setEditBlockedApiKeys(editBlockedApiKeys.filter(id => id !== k.id));
                                            } else {
                                              setEditBlockedApiKeys([...editBlockedApiKeys, k.id]);
                                            }
                                          }}
                                          className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                                            isBlocked 
                                              ? 'bg-rose-100 text-rose-700 hover:bg-rose-200 border border-rose-200' 
                                              : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 border border-emerald-200'
                                          }`}
                                        >
                                          {isBlocked ? 'Blocked' : 'Allowed'}
                                        </button>
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                            <button onClick={() => setEditingId(null)} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg">Cancel</button>
                            <button onClick={() => handleSaveEdit(secret.id)} className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-lg shadow">Save Changes</button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-4">
                            <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-center shrink-0 overflow-hidden p-2 mt-0.5">
                              {getIntegrationIcon(name || secret.service, type, undefined, "w-5 h-5 object-contain")}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <h3 className="font-bold text-slate-900 font-mono text-sm">{name}</h3>
                              </div>
                              <div className="flex items-center gap-2 mt-1 flex-wrap">
                                <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                                  {type.replace('_', ' ')}
                                </span>

                                {/* Testing in Progress Pill */}
                                {testingSecretId === secret.id ? (
                                  <div className="flex items-center gap-1 text-[11px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 font-bold">
                                    <RefreshCw className="w-3 h-3 animate-spin text-blue-600" />
                                    <span>Verifying...</span>
                                  </div>
                                ) : testResults[secret.id] ? (
                                  // Verified Test Result Badges
                                  testResults[secret.id].status === 'valid' ? (
                                    <div className="flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 font-bold">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                      <span>Verified Active</span>
                                    </div>
                                  ) : testResults[secret.id].status === 'refreshed' ? (
                                    <div className="flex items-center gap-1 text-[11px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200 font-bold">
                                      <Sparkles className="w-3 h-3 text-purple-600" />
                                      <span>Auto-Refreshed</span>
                                    </div>
                                  ) : testResults[secret.id].status === 'expired' ? (
                                    <div className="flex items-center gap-1 text-[11px] text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md border border-amber-300 font-bold">
                                      <AlertTriangle className="w-3 h-3 text-amber-600" />
                                      <span>Expired</span>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1 text-[11px] text-rose-800 bg-rose-100 px-2 py-0.5 rounded-md border border-rose-300 font-bold">
                                      <AlertCircle className="w-3 h-3 text-rose-600" />
                                      <span>Invalid</span>
                                    </div>
                                  )
                                ) : (
                                  // Standard Fallback Status Badges
                                  secret.status === 'REVOKED' ? (
                                    <div className="flex items-center gap-1 text-[11px] text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200 font-bold">
                                      <AlertCircle className="w-3 h-3 text-rose-600" />
                                      <span>Revoked</span>
                                    </div>
                                  ) : secret.isExpired ? (
                                    <div className="flex items-center gap-1 text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 font-bold">
                                      <AlertTriangle className="w-3 h-3 text-amber-600" />
                                      <span>Expired</span>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 font-bold">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                      <span>Active</span>
                                    </div>
                                  )
                                )}

                                {/* Auto-Refresh / Forever Access Badge */}
                                {(secret.autoRefreshes || secret.hasRefreshToken) ? (
                                  <div className="flex items-center gap-1 text-[11px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200 font-semibold" title="Perpetual offline refresh token active — never expires.">
                                    <Sparkles className="w-3 h-3 text-purple-600" />
                                    <span>Forever Access</span>
                                  </div>
                                ) : ((secret.service.toLowerCase().includes('google') || secret.service.toLowerCase().includes('sheet') || secret.service.toLowerCase().includes('drive') || secret.service.toLowerCase().includes('calendar') || secret.service.toLowerCase().includes('gmail') || secret.service.toLowerCase().includes('doc') || secret.service.toLowerCase().includes('task')) && (
                                  <div className="flex items-center gap-1 text-[11px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 font-medium" title="Temporary 1-hour access token without offline refresh token.">
                                    <Clock className="w-3 h-3 text-amber-600" />
                                    <span>1-Hr Temporary</span>
                                  </div>
                                ))}
                              </div>

                              {/* Test Result Diagnostic Callout */}
                              {testResults[secret.id]?.message && (
                                <div className={`mt-2.5 text-xs rounded-xl px-3 py-1.5 flex items-start gap-1.5 border font-mono ${
                                  testResults[secret.id].status === 'valid'
                                    ? 'bg-emerald-50/70 border-emerald-200/80 text-emerald-800'
                                    : testResults[secret.id].status === 'refreshed'
                                      ? 'bg-purple-50/70 border-purple-200/80 text-purple-800'
                                      : testResults[secret.id].status === 'expired'
                                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                                        : 'bg-rose-50 border-rose-200 text-rose-900'
                                }`}>
                                  <span className="font-sans font-bold shrink-0">Diagnosis:</span>
                                  <span className="break-all">{testResults[secret.id].message}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                            {/* Test Single Credential Button */}
                            <button
                              onClick={() => handleTestSingleCredential(secret.id)}
                              disabled={testingSecretId === secret.id || isTestingAll}
                              title="Verify this credential live against the provider API"
                              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-xl border border-slate-200 hover:border-slate-300 transition-all cursor-pointer disabled:opacity-50 shadow-xs"
                            >
                              <PlayCircle className={`w-3.5 h-3.5 text-purple-600 ${testingSecretId === secret.id ? 'animate-spin' : ''}`} />
                              <span>{testingSecretId === secret.id ? 'Testing...' : 'Test'}</span>
                            </button>

                            {/* Remediation for Google Credential */}
                            {(secret.service.toLowerCase().includes('google') || secret.service.toLowerCase().includes('sheet') || secret.service.toLowerCase().includes('drive') || secret.service.toLowerCase().includes('calendar') || secret.service.toLowerCase().includes('gmail') || secret.service.toLowerCase().includes('doc') || secret.service.toLowerCase().includes('task')) ? (
                              (!secret.hasRefreshToken && !secret.autoRefreshes) ? (
                                <button
                                  onClick={async () => {
                                    await handleRefreshGoogleToken(secret.id, secret.service);
                                    await handleTestSingleCredential(secret.id);
                                  }}
                                  disabled={refreshingSecretId === secret.id}
                                  title="Enable permanent forever access via offline refresh"
                                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer disabled:opacity-50 shadow-xs text-purple-900 bg-purple-100 hover:bg-purple-200 border-purple-300"
                                >
                                  <Sparkles className={`w-3.5 h-3.5 ${refreshingSecretId === secret.id ? 'animate-spin text-purple-700' : 'text-purple-700'}`} />
                                  <span>{refreshingSecretId === secret.id ? 'Upgrading...' : 'Enable Forever Access'}</span>
                                </button>
                              ) : (
                                (secret.isExpired || testResults[secret.id]?.status === 'expired' || testResults[secret.id]?.status === 'invalid' || testResults[secret.id]?.canRefresh) && (
                                  <button
                                    onClick={async () => {
                                      await handleRefreshGoogleToken(secret.id, secret.service);
                                      await handleTestSingleCredential(secret.id);
                                    }}
                                    disabled={refreshingSecretId === secret.id}
                                    title="Refresh Google access token using stored refresh token or OAuth consent"
                                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer disabled:opacity-50 shadow-xs text-amber-900 bg-amber-100 hover:bg-amber-200 border-amber-300"
                                  >
                                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingSecretId === secret.id ? 'animate-spin text-current' : 'text-current'}`} />
                                    <span>{refreshingSecretId === secret.id ? 'Refreshing...' : 'Refresh Token'}</span>
                                  </button>
                                )
                              )
                            ) : (
                              // Remediation for Non-Google Credential: Re-enter Credential Modal
                              (secret.isExpired || testResults[secret.id]?.status === 'expired' || testResults[secret.id]?.status === 'invalid' || secret.status === 'REVOKED') && (
                                <button
                                  onClick={() => handleOpenReEnterModal(secret, testResults[secret.id]?.message)}
                                  title="Re-enter updated API key or credentials"
                                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer shadow-xs text-rose-800 bg-rose-50 hover:bg-rose-100 border-rose-200"
                                >
                                  <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                                  <span>Re-enter Credential</span>
                                </button>
                              )
                            )}

                            <button onClick={() => handleStartEdit(secret)} className="p-2 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-xl transition-colors" title="Edit Credential">
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleDelete(secret.id)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors" title="Delete Credential">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Re-enter Credential Modal */}
      {reEnterSecretModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-100 text-purple-700">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-sm">Update & Re-enter Credential</h3>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">{reEnterSecretModal.secret.service}</p>
                </div>
              </div>
              <button
                onClick={() => setReEnterSecretModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {reEnterSecretModal.initialReason && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">Verification Issue Detected:</span>
                    <span className="font-mono text-[11px] break-all">{reEnterSecretModal.initialReason}</span>
                  </div>
                </div>
              )}

              {reEnterError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">Update Error:</span>
                    <span className="text-[11px] break-all">{reEnterError}</span>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {renderAuthFields(
                  parseService(reEnterSecretModal.secret.service).type,
                  reEnterAuthData,
                  setReEnterAuthData,
                  showReEnterSecret,
                  setShowReEnterSecret,
                  true
                )}
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-end gap-2">
              <button
                onClick={() => setReEnterSecretModal(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveAndReTest}
                disabled={isReEntering}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 rounded-xl shadow-md shadow-purple-600/20 transition-all disabled:opacity-50 cursor-pointer"
              >
                {isReEntering ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Verifying & Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save & Verify Now</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Google Cloud OAuth Credentials Modal */}
      <GoogleCredentialsModal
        isOpen={showGoogleModal}
        onClose={() => setShowGoogleModal(false)}
        onSuccess={() => {
          fetchSecrets();
          fetchGoogleConfig();
        }}
      />
    </div>
  );
}

