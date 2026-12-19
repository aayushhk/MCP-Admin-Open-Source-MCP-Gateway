import React, { useState, useEffect, useMemo, useRef } from 'react';
import { X, Blocks, Server, Bot, User, Database, ArrowRight, Shield, ShieldCheck, FileJson, Link, Trash2, Mail, LayoutTemplate, Activity, FileText, Image as ImageIcon, Map, Search, Video, FileAudio, Users, Briefcase, Zap, Key, KeyRound, RefreshCw, Calendar, Clock, Globe, Lock, MessageSquare, Plus, Check, Play, Upload, MessageCircle, GitBranch, Github, Code, Network, Boxes, Layers, Box, Webhook, Workflow, Fingerprint, Sparkles, CheckCircle2, ShieldAlert, ChevronDown, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Button } from '../Button';
import { initGoogleOAuth, googleSignIn, clearGoogleOAuthSession, getCurrentGoogleUser } from '../../../utils/googleOAuth';
import { INTEGRATIONS_REGISTRY, getIntegrationConfig } from '../../../data/integrationsRegistry';
import { getIntegrationIcon } from '../../../utils/icons';
import { normalizeMcpConfig, parseAllMcpServers, MCP_PRESETS, McpServerEntry, checkDisallowedMcpServer, autoDetectMcpCredentials } from '../../../utils/mcpToolHelper';
import { CredentialSelector, AuthType, AuthValues } from './CredentialSelector';
import { GoogleCredentialsModal } from './GoogleCredentialsModal';
import { VaultSecret } from '../../../types';

interface IntegrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBack: () => void;
  onConnect?: (integrationName: string, credentials: any, vaultSecretId?: string) => void;
  integrationName?: string;
  initialCategory?: string;
}

const GALLERY_INTEGRATIONS = INTEGRATIONS_REGISTRY.map(i => ({
  name: i.name,
  category: i.category,
  description: i.description,
  icon: i.icon
}));

const BASE_INTEGRATION_CONFIGS: Record<string, any> = {
  "Import server.json (MCP)": {
    icon: () => React.createElement("img", { src: "https://img.icons8.com/color/48/000000/json.png", className: "w-5 h-5", alt: "JSON" }),
    color: "text-orange-500",
    bg: "bg-orange-50",
    border: "border-orange-100",
    fields: [
      { id: "serverJson", label: "server.json Content", type: "textarea", help: "Paste the contents of a Model Context Protocol server.json file." }
    ],
    credentialType: "None",
    instructions: "Paste your remote MCP server configuration. Note: Local commands (npm, npx, git, uvx, etc.) are disabled for security. Only remote HTTP/SSE endpoints are allowed.",
    tools: [
      "Discovers and proxies all remote MCP tools defined by the server"
    ]
  },

  "Custom Connector (MCP)": {
    icon: () => React.createElement("img", { src: "https://img.icons8.com/color/48/000000/server.png", className: "w-5 h-5", alt: "MCP" }),
    color: "text-purple-500",
    bg: "bg-purple-50",
    border: "border-purple-100",
    fields: [
      { id: "url", label: "MCP Server Endpoint URL", type: "text", placeholder: "https://.../mcp or https://.../sse", help: "Streamable HTTP or SSE endpoint URL" },
      { id: "transportType", label: "Transport Type", type: "select", options: [{label: "Streamable HTTP (Recommended)", value: "http"}, {label: "SSE (Server-Sent Events)", value: "sse"}, {label: "Stateless HTTP (JSON-RPC POST)", value: "http"}], help: "Streamable HTTP is recommended for MCP with OAuth 2.1" }
    ],
    credentialType: "Vault",
    instructions: "Enter the remote MCP server URL (e.g. https://mcp.company.internal/sse).",
    tools: ["Discovers and proxy all remote MCP tools"]
  },
  "MCP Client Tool": {
    icon: () => React.createElement("img", { src: "https://img.icons8.com/color/48/000000/server.png", className: "w-5 h-5", alt: "MCP" }),
    color: "text-purple-500",
    bg: "bg-purple-50",
    border: "border-purple-100",
    fields: [
      { id: "transportType", label: "Server Transport", type: "select", options: [{label: "Streamable HTTP (Recommended)", value: "http"}, {label: "Server Sent Events (SSE)", value: "sse"}, {label: "Stateless HTTP (JSON-RPC POST)", value: "http"}], help: "" },
      { id: "url", label: "MCP Endpoint URL", type: "text", help: "" },
      { id: "authType", label: "Authentication", type: "select", options: [{label: "OAuth 2.1 (Auto-discovered)", value: "oauth2"}, {label: "Bearer Auth", value: "bearer"}, {label: "None", value: "none"}], help: "" },
      { id: "bearerToken", label: "Credential for Bearer Auth", type: "password", help: "", condition: (data: any) => data.authType === "bearer" }
    ],
    credentialType: "None",
    instructions: "Connect to a remote MCP server. The proxy will discover all tools automatically.",
    tools: [
      "Discovers and proxy all remote MCP tools"
    ]
  }
};

const INTEGRATION_CONFIGS: Record<string, any> = { ...BASE_INTEGRATION_CONFIGS };
for (const item of INTEGRATIONS_REGISTRY) {
  const conf = getIntegrationConfig(item.id);
  INTEGRATION_CONFIGS[item.name] = conf;
  INTEGRATION_CONFIGS[item.id] = conf;
  if (item.type) INTEGRATION_CONFIGS[item.type] = conf;
}

export function IntegrationModal({ isOpen, onClose, onBack, onConnect, integrationName, initialCategory }: IntegrationModalProps) {
  const [selectedIntegrationName, setSelectedIntegrationName] = useState<string | null>(integrationName || null);
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory || 'All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [activeTab, setActiveTab] = useState<'configure' | 'tools' | 'about'>('configure');
  const [connectorMode, setConnectorMode] = useState<'manual' | 'ide'>('manual');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [name, setName] = useState('');
  const [formData, setFormData] = useState<Record<string, string>>({});

  const [isTesting, setIsTesting] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const isConnectingRef = useRef(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [discoveredTools, setDiscoveredTools] = useState<any[]>([]);
  const [testSuccess, setTestSuccess] = useState(false);
  const [vaultSecrets, setVaultSecrets] = useState<VaultSecret[]>([]);
  const [selectedVaultId, setSelectedVaultId] = useState<string>('create-new');

  // Unified Credential & Authentication State
  const [authType, setAuthType] = useState<AuthType>('api_key');
  const [authValues, setAuthValues] = useState<AuthValues>({
    apiKeyName: 'X-API-Key',
    apiKeyValue: '',
    bearerToken: '',
    basicUsername: '',
    basicPassword: '',
    customHeaderName: 'X-Custom-Auth',
    customHeaderValue: ''
  });

  // Remote MCP Authentication State (fallback aliases)
  const [mcpAuthType, setMcpAuthType] = useState<'none' | 'bearer' | 'api_key' | 'basic' | 'vault'>('none');
  const [mcpBearerToken, setMcpBearerToken] = useState<string>('');
  const [mcpApiKeyName, setMcpApiKeyName] = useState<string>('X-API-Key');
  const [mcpApiKeyValue, setMcpApiKeyValue] = useState<string>('');
  const [mcpBasicUsername, setMcpBasicUsername] = useState<string>('');
  const [mcpBasicPassword, setMcpBasicPassword] = useState<string>('');
  const [showSecretValue, setShowSecretValue] = useState<boolean>(false);
  const [isOAuthAuthorizing, setIsOAuthAuthorizing] = useState<boolean>(false);
  
  const [newCredentialName, setNewCredentialName] = useState('');
  const [dynamicTools, setDynamicTools] = useState<any[] | null>(null);
  const [isLoadingTools, setIsLoadingTools] = useState(false);

  const [isFormView, setIsFormView] = useState(true);
  const [isImportingOpenAPI, setIsImportingOpenAPI] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [activeServerKey, setActiveServerKey] = useState<string>('');
  const [importAllServers, setImportAllServers] = useState<boolean>(false);
  const [showPresetsMenu, setShowPresetsMenu] = useState<boolean>(false);
  const [showGoogleCredentialsModal, setShowGoogleCredentialsModal] = useState<boolean>(false);
  const [pendingGoogleLogin, setPendingGoogleLogin] = useState<{ appName?: string; scopes?: string[] } | null>(null);

  // Dynamic installed integrations from database (Activepieces & custom)
  const [installedIntegrations, setInstalledIntegrations] = useState<any[]>([]);

  const fetchInstalledIntegrations = async () => {
    try {
      const res = await fetch('/api/integrations-apps?includeUninstalled=true', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        setInstalledIntegrations(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to fetch installed integrations in modal:', err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchInstalledIntegrations();
    }
    const handler = () => fetchInstalledIntegrations();
    window.addEventListener('integrations-updated', handler);
    return () => window.removeEventListener('integrations-updated', handler);
  }, [isOpen]);

  // Merge static registry with installed integrations from database
  const allGalleryItems = useMemo(() => {
    const uninstalledNames = new Set<string>();
    installedIntegrations.forEach(i => {
      const cfg = (i.mcpConfig as any) || {};
      if (cfg.uninstalled === true) {
        if (i.name) uninstalledNames.add(i.name.toLowerCase());
        if (i.id) uninstalledNames.add(i.id.toLowerCase());
        if (i.type) {
          uninstalledNames.add(i.type.toLowerCase());
          uninstalledNames.add(i.type.replace('@activepieces/piece-', '').toLowerCase());
        }
      }
    });

    const baseItems = GALLERY_INTEGRATIONS.filter(i => {
      const nameLower = (i.name || '').toLowerCase();
      const typeLower = ((i as any).type || '').toLowerCase();
      return !uninstalledNames.has(nameLower) && !uninstalledNames.has(typeLower);
    });
    const existingNames = new Set(baseItems.map(i => i.name.toLowerCase()));

    for (const item of installedIntegrations) {
      const cfg = (item.mcpConfig as any) || {};
      if (cfg.uninstalled === true) continue;

      if (!existingNames.has(item.name.toLowerCase())) {
        baseItems.push({
          name: item.name,
          category: item.category || 'Productivity',
          description: item.description || `${item.name} integration`,
          icon: () => getIntegrationIcon(item.name, item.type || 'activepieces', cfg.logoUrl || cfg.logo),
          isInstalledPiece: true,
          pieceData: item
        } as any);
      }
    }
    return baseItems;
  }, [installedIntegrations]);

  // Sync selected integration state when modal opens
  useEffect(() => {
    if (isOpen) {
      if (integrationName) {
        setSelectedIntegrationName(integrationName);
      } else {
        setSelectedIntegrationName(null);
        if (initialCategory) {
          setSelectedCategory(initialCategory);
        }
      }
    }
  }, [isOpen, integrationName, initialCategory]);

  const effectiveIntegrationName = selectedIntegrationName || integrationName || '';

  interface PermissionLevel {
    id: string;
    label: string;
    description: string;
    scopes: string[];
    tier: 'read' | 'write' | 'full';
  }

  interface GoogleToolScopeConfig {
    name: string;
    levels: PermissionLevel[];
  }

  const GOOGLE_APP_PERMISSIONS: Record<string, GoogleToolScopeConfig> = {
    'Google Calendar': {
      name: 'Google Calendar',
      levels: [
        {
          id: 'cal_read',
          label: 'Read-Only (View Events)',
          description: 'View events, calendars, and schedules on your Google Calendar without making changes.',
          scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
          tier: 'read'
        },
        {
          id: 'cal_write',
          label: 'Write / Events CRUD (Create & Edit)',
          description: 'Create, edit, reschedule, and delete events on your Google Calendar.',
          scopes: ['https://www.googleapis.com/auth/calendar.events'],
          tier: 'write'
        },
        {
          id: 'cal_full',
          label: 'Full Calendar Access',
          description: 'Full administrative access to manage, share, and delete entire calendars.',
          scopes: ['https://www.googleapis.com/auth/calendar'],
          tier: 'full'
        }
      ]
    },
    'Gmail': {
      name: 'Gmail',
      levels: [
        {
          id: 'gmail_read',
          label: 'Read-Only (View Inbox)',
          description: 'Search, read, and summarize email threads and messages.',
          scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
          tier: 'read'
        },
        {
          id: 'gmail_send',
          label: 'Send Only (Draft & Send)',
          description: 'Compose and send transactional or workflow emails on your behalf.',
          scopes: ['https://www.googleapis.com/auth/gmail.send'],
          tier: 'write'
        },
        {
          id: 'gmail_modify',
          label: 'Modify (Labels & Trash)',
          description: 'Organize inbox, star emails, manage custom labels, and archive messages.',
          scopes: ['https://www.googleapis.com/auth/gmail.modify'],
          tier: 'full'
        }
      ]
    },
    'Google Drive': {
      name: 'Google Drive',
      levels: [
        {
          id: 'drive_read',
          label: 'Read-Only (View Files)',
          description: 'View and download documents, sheets, and files stored in your Drive.',
          scopes: ['https://www.googleapis.com/auth/drive.readonly'],
          tier: 'read'
        },
        {
          id: 'drive_file',
          label: 'App Files CRUD (Scoped)',
          description: 'Create, edit, and manage only the files created or opened by this application.',
          scopes: ['https://www.googleapis.com/auth/drive.file'],
          tier: 'write'
        },
        {
          id: 'drive_full',
          label: 'Full Drive Management',
          description: 'Full CRUD across all folders and preexisting files throughout your entire Drive.',
          scopes: ['https://www.googleapis.com/auth/drive'],
          tier: 'full'
        }
      ]
    },
    'Google Sheets': {
      name: 'Google Sheets',
      levels: [
        {
          id: 'sheets_read',
          label: 'Read-Only (View Data)',
          description: 'Read rows, table columns, and view spreadsheet contents.',
          scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
          tier: 'read'
        },
        {
          id: 'sheets_crud',
          label: 'Full Sheets CRUD (Read & Write)',
          description: 'Create spreadsheets, append rows, update cell formulas, and delete records.',
          scopes: ['https://www.googleapis.com/auth/spreadsheets'],
          tier: 'write'
        }
      ]
    },
    'Google Docs': {
      name: 'Google Docs',
      levels: [
        {
          id: 'docs_read',
          label: 'Read-Only (View Docs)',
          description: 'Read and parse Google Docs content and summaries.',
          scopes: ['https://www.googleapis.com/auth/documents.readonly'],
          tier: 'read'
        },
        {
          id: 'docs_crud',
          label: 'Full Docs CRUD (Create & Edit)',
          description: 'Create formatted Google Docs, append generated notes, and modify document content.',
          scopes: ['https://www.googleapis.com/auth/documents'],
          tier: 'write'
        }
      ]
    },
    'Google Tasks': {
      name: 'Google Tasks',
      levels: [
        {
          id: 'tasks_read',
          label: 'Read-Only (View Tasks)',
          description: 'View your task lists, deadlines, and pending action items.',
          scopes: ['https://www.googleapis.com/auth/tasks.readonly'],
          tier: 'read'
        },
        {
          id: 'tasks_crud',
          label: 'Full Tasks CRUD (Create & Complete)',
          description: 'Create new tasks, organize task lists, and check off completed items.',
          scopes: ['https://www.googleapis.com/auth/tasks'],
          tier: 'write'
        }
      ]
    },
    'Google Contacts': {
      name: 'Google Contacts',
      levels: [
        {
          id: 'contacts_read',
          label: 'Read-Only (View Contacts)',
          description: 'Look up email addresses, phone numbers, and profile details for your contacts.',
          scopes: ['https://www.googleapis.com/auth/contacts.readonly'],
          tier: 'read'
        },
        {
          id: 'contacts_crud',
          label: 'Full Contacts CRUD (Create & Edit)',
          description: 'Add new contacts, update contact information, and organize contact groups.',
          scopes: ['https://www.googleapis.com/auth/contacts'],
          tier: 'write'
        }
      ]
    }
  };

  // Canonical default scopes per Google application (single non-conflicting scope set)
  const GOOGLE_APP_SCOPES: Record<string, { name: string; scopes: string[] }> = {
    'Google Calendar': {
      name: 'Google Calendar',
      scopes: ['https://www.googleapis.com/auth/calendar.events']
    },
    'Gmail': {
      name: 'Gmail',
      scopes: ['https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/gmail.readonly']
    },
    'Google Sheets': {
      name: 'Google Sheets',
      scopes: ['https://www.googleapis.com/auth/spreadsheets']
    },
    'Google Drive': {
      name: 'Google Drive',
      scopes: ['https://www.googleapis.com/auth/drive.file']
    },
    'Google Docs': {
      name: 'Google Docs',
      scopes: ['https://www.googleapis.com/auth/documents']
    },
    'Google Tasks': {
      name: 'Google Tasks',
      scopes: ['https://www.googleapis.com/auth/tasks']
    },
    'Google Contacts': {
      name: 'Google Contacts',
      scopes: ['https://www.googleapis.com/auth/contacts']
    }
  };

  // Helper to test if a requested permission is covered by already granted scopes
  const isScopeSatisfied = (requiredScope: string, granted: string[]): boolean => {
    if (granted.includes(requiredScope)) return true;
    if (requiredScope.includes('contacts.readonly') && granted.includes('https://www.googleapis.com/auth/contacts')) return true;
    if (requiredScope.includes('tasks.readonly') && granted.includes('https://www.googleapis.com/auth/tasks')) return true;
    if (requiredScope.includes('spreadsheets.readonly') && granted.includes('https://www.googleapis.com/auth/spreadsheets')) return true;
    if (requiredScope.includes('documents.readonly') && granted.includes('https://www.googleapis.com/auth/documents')) return true;
    if ((requiredScope.includes('calendar.readonly') || requiredScope.includes('calendar.events')) && granted.includes('https://www.googleapis.com/auth/calendar')) return true;
    if ((requiredScope.includes('drive.readonly') || requiredScope.includes('drive.file')) && granted.includes('https://www.googleapis.com/auth/drive')) return true;
    if ((requiredScope.includes('gmail.readonly') || requiredScope.includes('gmail.send')) && (granted.includes('https://www.googleapis.com/auth/gmail.modify') || granted.includes('https://mail.google.com/'))) return true;
    return false;
  };

  // Auth state
  const [needsAuth, setNeedsAuth] = useState(false);
  const [useManualInput, setUseManualInput] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [grantedScopes, setGrantedScopes] = useState<string[]>([]);
  const [isFetchingScopes, setIsFetchingScopes] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    if (token && ['Google Sheets', 'Google Drive', 'Google Calendar', 'Google Docs', 'Google Tasks', 'Google Contacts', 'Gmail'].includes(effectiveIntegrationName)) {
      setIsFetchingScopes(true);
      fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${token}`)
        .then(res => res.json())
        .then(data => {
          if (!active) return;
          if (data && typeof data.scope === 'string') {
            setGrantedScopes(data.scope.split(' '));
          } else {
            setGrantedScopes([]);
          }
        })
        .catch(() => {
          if (active) setGrantedScopes([]);
        })
        .finally(() => {
          if (active) setIsFetchingScopes(false);
        });
    } else {
      setGrantedScopes([]);
    }
    return () => { active = false; };
  }, [token, effectiveIntegrationName]);

  const currentAppScopeConfig = GOOGLE_APP_SCOPES[effectiveIntegrationName];
  const currentAppPermissions = GOOGLE_APP_PERMISSIONS[effectiveIntegrationName];
  const isGoogleService = ['Google Sheets', 'Google Drive', 'Google Calendar', 'Google Docs', 'Google Tasks', 'Google Contacts', 'Gmail'].includes(effectiveIntegrationName);
  const fullAccessLevel = currentAppPermissions?.levels?.slice(-1)[0];
  const fullAccessScopes = fullAccessLevel?.scopes || currentAppScopeConfig?.scopes || [];
  const isFullAccessGranted = fullAccessScopes.length > 0 && fullAccessScopes.every(s => isScopeSatisfied(s, grantedScopes));
  const isAnyAccessGranted = currentAppPermissions
    ? currentAppPermissions.levels.some(l => l.scopes.some(s => isScopeSatisfied(s, grantedScopes)))
    : (currentAppScopeConfig ? currentAppScopeConfig.scopes.some(s => isScopeSatisfied(s, grantedScopes)) : false);
  const isRequiredPermissionGranted = isFullAccessGranted;

  const grantedApps = Object.keys(GOOGLE_APP_SCOPES).filter(appName => 
    GOOGLE_APP_SCOPES[appName].scopes.some(s => isScopeSatisfied(s, grantedScopes))
  );

  const nonGrantedApps = Object.keys(GOOGLE_APP_SCOPES).filter(appName => 
    !GOOGLE_APP_SCOPES[appName].scopes.some(s => isScopeSatisfied(s, grantedScopes))
  );

  useEffect(() => {
    if (['Google Sheets', 'Google Drive', 'Google Calendar', 'Google Docs', 'Google Tasks', 'Google Contacts', 'Gmail'].includes(effectiveIntegrationName)) {
      const fbUser = getCurrentGoogleUser();
      if (fbUser) {
        setUser(fbUser);
      }
      const unsubscribe = initGoogleOAuth(
        (user, token) => {
          setUser(user);
          setToken(token);
          setNeedsAuth(!token);
          if (token) {
            setFormData(prev => ({ ...prev, token: token }));
          }
        },
        () => {
          setUser(null);
          setToken(null);
          setNeedsAuth(true);
        }
      );
      return () => unsubscribe();
    }
  }, [effectiveIntegrationName]);

  const handleGoogleLogin = async (targetAppName?: string, specificScopes?: string[]) => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const appToGrant = targetAppName || effectiveIntegrationName;
      const scopesToRequest = specificScopes || GOOGLE_APP_SCOPES[appToGrant]?.scopes;

      // Check if user has Google OAuth App credentials in Vault first
      try {
        const token = localStorage.getItem('token') || localStorage.getItem('githubToken') || '';
        const username = localStorage.getItem('githubUsername') || 'user';
        const configRes = await fetch('/api/auth/google/config', {
          headers: {
            'Authorization': token ? `Bearer ${token}` : '',
            'x-user-id': username
          }
        });
        if (configRes.ok) {
          const configData = await configRes.json();
          if (!configData.configured || configData.isDeletedClient) {
            setPendingGoogleLogin({ appName: appToGrant, scopes: scopesToRequest });
            setShowGoogleCredentialsModal(true);
            setIsLoggingIn(false);
            return;
          }
        }
      } catch (checkErr) {
        console.warn('Failed to pre-check Google OAuth config:', checkErr);
      }

      const result = await googleSignIn({
        scopes: scopesToRequest,
        forceConsent: false,
        loginHint: user?.email || undefined,
        service: `bearer_auth:${appToGrant}`
      });
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
        setFormData(prev => ({ ...prev, token: result.accessToken }));

        // Automatically update the matching vault secret in the background if one exists
        if (selectedVaultId && selectedVaultId !== 'create-new') {
          fetch(`/api/vault/${selectedVaultId}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
            },
            body: JSON.stringify({ secretValue: result.accessToken })
          }).catch(e => console.error('Failed to auto-update vault secret:', e));
        }
      }
    } catch (err: any) {
      console.error('Login failed:', err);
      if (err?.requiresGoogleSetup || err?.message?.includes('not configured in your Vault') || err?.message?.includes('GOOGLE_CLIENT_ID')) {
        setPendingGoogleLogin({ appName: targetAppName || effectiveIntegrationName, scopes: specificScopes });
        setShowGoogleCredentialsModal(true);
      } else if (err?.code === 'auth/popup-closed-by-user') {
        setAuthError('Authentication popup was closed before completing sign-in.');
      } else if (err?.code === 'auth/popup-blocked') {
        setAuthError('Sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
      } else if (err?.code === 'auth/cancelled-popup-request') {
        setAuthError('A sign-in request is already in progress. Please try again.');
      } else if (err?.code === 'auth/invalid-credential' || err?.message?.includes('client secret is invalid')) {
        setAuthError('Google Client Secret is invalid. Click "Configure Google Client ID & Secret" to update your Vault credentials.');
      } else if (err?.message?.includes('malformed') || err?.message?.includes('401')) {
        setAuthError('Google OAuth Error: The request was rejected by Google. Ensure this API is enabled in your Google Cloud Console and your account is added to OAuth Test Users.');
      } else {
        setAuthError(err?.message || 'Google authentication failed');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleMcpOAuthLogin = async () => {
    const targetUrl = (formData.url || authValues.oauth2Endpoint || (detectedServers.find(s => s.key === activeServerKey)?.url) || (detectedServers[0]?.url) || '').trim();
    if (!targetUrl) {
      setTestError('Please enter the MCP Server Endpoint URL in the form first.');
      return;
    }
    setIsOAuthAuthorizing(true);
    setTestError(null);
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
      if (!data.authUrl) throw new Error('No authorization URL returned from server.');

      const width = 600;
      const height = 750;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;
      const popup = window.open(data.authUrl, 'mcp_oauth_popup', `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,status=no,resizable=yes`);

      let checkTimer: any = null;
      const cleanup = () => {
        if (checkTimer) clearInterval(checkTimer);
        window.removeEventListener('message', handleMessage);
      };

      const handleMessage = async (event: MessageEvent) => {
        if (event.data?.type === 'MCP_OAUTH_SUCCESS' && event.data.token) {
          cleanup();
          const newTok = event.data.token;
          setIsOAuthAuthorizing(false);
          setAuthType('oauth2');
          setMcpAuthType('oauth2' as any);
          setAuthValues(prev => ({
            ...prev,
            oauth2Token: newTok,
            bearerToken: newTok,
            oauth2Endpoint: targetUrl,
            oauth2Scopes: data.scope || prev.oauth2Scopes || ''
          }));
          setFormData(prev => ({ ...prev, url: prev.url || targetUrl, token: newTok, authorization: newTok, bearerToken: newTok }));
          setTestError(null);

          // Automatically verify connection and discover tools with the newly obtained OAuth 2.1 token
          try {
            setIsTesting(true);
            const mcpConfig = normalizeMcpConfig({
              url: targetUrl,
              transportType: formData.transportType || 'http',
              bearerToken: newTok
            });
            mcpConfig.headers = { ...(mcpConfig.headers || {}), 'Authorization': `Bearer ${newTok}` };
            const connRes = await fetch('/api/tools/mcp-inspector/connect', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
              },
              body: JSON.stringify({ mcpConfig })
            });
            const connData = await connRes.json().catch(() => ({}));
            if (connRes.ok && Array.isArray(connData.tools)) {
              setDiscoveredTools(connData.tools);
              setTestSuccess(true);
            }
          } catch (_) {
            // Leave manual Test button available if auto-discovery of tools fails
          } finally {
            setIsTesting(false);
          }
        } else if (event.data?.type === 'MCP_OAUTH_ERROR' || (event.data?.type === 'MCP_OAUTH_CODE' && event.data?.error)) {
          cleanup();
          setIsOAuthAuthorizing(false);
          setTestError(`Login failed: ${event.data.error || 'User denied authorization'}`);
        }
      };
      window.addEventListener('message', handleMessage);

      checkTimer = setInterval(() => {
        if (popup && popup.closed) {
          cleanup();
          setIsOAuthAuthorizing(false);
        }
      }, 1000);
    } catch (err: any) {
      setIsOAuthAuthorizing(false);
      setTestError(err.message || 'Failed to start OAuth login');
    }
  };

  const normName = (effectiveIntegrationName || '').toLowerCase().trim();
  const isCustomConnector = 
    effectiveIntegrationName === 'Custom Connector (MCP)' ||
    effectiveIntegrationName === 'MCP Client Tool' ||
    normName === 'custom-mcp' ||
    normName === 'custom_mcp' ||
    normName === 'mcp' ||
    normName.includes('mcp') ||
    normName.includes('custom connector');

  const isImportServerJson = 
    effectiveIntegrationName === 'Import server.json (MCP)' || 
    normName === 'import-server-json' || 
    normName === 'import_server_json' ||
    normName.includes('server.json');

  const isAnyMcpTool = isCustomConnector || isImportServerJson;

  const detectedServers = useMemo(() => {
    if (!isImportServerJson || !formData.serverJson) return [];
    return parseAllMcpServers(formData.serverJson);
  }, [isImportServerJson, formData.serverJson]);

  const applyAutoDetectedMcpCredentials = (targetServer?: McpServerEntry, jsonContent?: string) => {
    const jsonStr = jsonContent !== undefined ? jsonContent : formData.serverJson;
    const srv = targetServer || (detectedServers.find(s => s.key === activeServerKey) || detectedServers[0]);
    if (!srv && !jsonStr) return;
    
    const detected = autoDetectMcpCredentials(srv, jsonStr);
    
    if (detected.endpointUrl) {
      setFormData(prev => ({
        ...prev,
        url: detected.endpointUrl
      }));
    }
    
    setAuthType(detected.authType);
    setMcpAuthType(detected.authType as any);
    
    if (detected.credentialName) {
      setNewCredentialName(detected.credentialName);
    }
    
    setAuthValues(prev => ({
      ...prev,
      ...detected.values,
      oauth2Endpoint: detected.endpointUrl || detected.values.oauth2Endpoint || prev.oauth2Endpoint || ''
    }));

    if (detected.values.bearerToken) {
      setMcpBearerToken(detected.values.bearerToken);
    }
    if (detected.values.apiKeyName) {
      setMcpApiKeyName(detected.values.apiKeyName);
    }
    if (detected.values.apiKeyValue) {
      setMcpApiKeyValue(detected.values.apiKeyValue);
    }
    if (detected.values.basicUsername) {
      setMcpBasicUsername(detected.values.basicUsername);
    }
    if (detected.values.basicPassword) {
      setMcpBasicPassword(detected.values.basicPassword);
    }
  };

  useEffect(() => {
    if (detectedServers.length > 0) {
      if (!activeServerKey || !detectedServers.some(s => s.key === activeServerKey)) {
        const first = detectedServers[0];
        setActiveServerKey(first.key);
        if (!name || name === 'Import server.json (MCP)' || name.startsWith('Import_server_json')) {
          setName(first.name || first.key);
        }
        applyAutoDetectedMcpCredentials(first);
      } else {
        const current = detectedServers.find(s => s.key === activeServerKey);
        if (current) {
          applyAutoDetectedMcpCredentials(current);
        }
      }
    }
  }, [detectedServers]);

  const handleSelectServer = (srvKey: string) => {
    setActiveServerKey(srvKey);
    const target = detectedServers.find(s => s.key === srvKey);
    if (target) {
      setName(target.name || target.key);
      setTestSuccess(false);
      setTestError(null);
      setDiscoveredTools([]);
      applyAutoDetectedMcpCredentials(target);
    }
  };

  const installedPieceMatch = installedIntegrations.find(i => 
    i.name?.toLowerCase() === effectiveIntegrationName?.toLowerCase() ||
    i.id?.toLowerCase() === effectiveIntegrationName?.toLowerCase() ||
    (i.mcpConfig as any)?.pieceName?.toLowerCase() === effectiveIntegrationName?.toLowerCase()
  );

  const config = useMemo(() => {
    const staticCfg = INTEGRATION_CONFIGS[effectiveIntegrationName] || 
                      Object.entries(INTEGRATION_CONFIGS).find(([k]) => k.toLowerCase() === effectiveIntegrationName?.toLowerCase())?.[1];
    if (staticCfg) return staticCfg;

    if (installedPieceMatch) {
      const schema = (installedPieceMatch.defaultSchema as any) || {};
      const mcpCfg = (installedPieceMatch.mcpConfig as any) || {};
      const actions = schema.actions || [];
      const fields = Array.isArray(schema.fields) ? schema.fields : [];

      return {
        icon: () => getIntegrationIcon(installedPieceMatch.name, installedPieceMatch.type || 'activepieces', mcpCfg.logoUrl || mcpCfg.logo),
        color: 'text-indigo-600',
        bg: 'bg-indigo-50',
        border: 'border-indigo-100',
        fields,
        credentialType: fields.length > 0 ? 'API Key / Token' : 'None',
        instructions: fields.length > 0 
          ? `Enter your credentials to connect ${installedPieceMatch.name}. Your connection token will be encrypted and saved in your secure Vault.` 
          : `No configuration required to connect ${installedPieceMatch.name}.`,
        tools: actions.map((a: any) => `${a.name || a.id}: ${a.description || 'Tool action'}`)
      };
    }

    return {
      icon: Server,
      color: 'text-slate-500',
      bg: 'bg-slate-50',
      border: 'border-slate-100',
      fields: [{ id: 'token', label: 'API Key', type: 'password', help: 'API Key' }],
      credentialType: 'API Key',
      instructions: 'Configure this integration.',
      tools: ['Execute Action']
    };
  }, [effectiveIntegrationName, installedPieceMatch]);

  useEffect(() => {
    if (isOpen && effectiveIntegrationName) {
      setIsTesting(false);
      setTestError(null);
      setAuthError(null);
      setUseManualInput(false);
      setDiscoveredTools([]);
      setTestSuccess(false);

      if (isCustomConnector) {
        setName(effectiveIntegrationName === 'Custom Connector (MCP)' ? 'Custom Connector' : 'MCP Client Tool');
        setFormData({ url: '', transportType: 'http', bearerToken: '' });
        setMcpAuthType('none');
        setAuthType('none');
        setMcpBearerToken('');
        setMcpApiKeyName('X-API-Key');
        setMcpApiKeyValue('');
        setMcpBasicUsername('');
        setMcpBasicPassword('');
        setSelectedVaultId('create-new');
      } else if (isImportServerJson) {
        setName('Import server.json (MCP)');
        setFormData({ serverJson: '' });
        setMcpAuthType('none');
        setAuthType('none');
        setMcpBearerToken('');
        setMcpApiKeyName('X-API-Key');
        setMcpApiKeyValue('');
        setMcpBasicUsername('');
        setMcpBasicPassword('');
      } else {
        setName(`${effectiveIntegrationName} – ${config.credentialType}`);
        setFormData({});
        const isGoogle = ['Google Sheets', 'Google Drive', 'Google Calendar', 'Google Docs', 'Google Tasks', 'Google Contacts', 'Gmail'].includes(effectiveIntegrationName);
        if (isGoogle) {
          setAuthType('oauth');
        } else if (config.credentialType === 'Bearer') {
          setAuthType('bearer');
        } else if (config.credentialType === 'Basic') {
          setAuthType('basic');
        } else if (config.credentialType === 'None') {
          setAuthType('none');
        } else {
          setAuthType('api_key');
        }
      }

      setAuthValues({
        apiKeyName: 'X-API-Key',
        apiKeyValue: '',
        bearerToken: '',
        basicUsername: '',
        basicPassword: '',
        customHeaderName: 'X-Custom-Auth',
        customHeaderValue: ''
      });
      
      setActiveTab('configure');
      
      if (isAnyMcpTool || config.credentialType !== 'None') {
        fetch('/api/vault', {
          headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
        })
          .then(res => res.json())
          .then(data => {
            if (Array.isArray(data)) {
              const active = data.filter((s: any) => s.status === 'ACTIVE');
              setVaultSecrets(active);
              
              const matching = active.find((s: any) => 
                s.service.toLowerCase().includes(effectiveIntegrationName.toLowerCase()) ||
                effectiveIntegrationName.toLowerCase().includes(s.service.toLowerCase())
              );
              if (matching) {
                setSelectedVaultId(matching.id);
              } else {
                setSelectedVaultId('create-new');
              }
            }
          })
          .catch(err => console.error('Error fetching vault secrets:', err));
      } else {
        setVaultSecrets([]);
        setSelectedVaultId('create-new');
      }

      setNewCredentialName(`${effectiveIntegrationName} account`);
    }
  }, [isOpen, effectiveIntegrationName, config.credentialType]);

  // Sync formData and fields when an existing Vault credential is selected
  useEffect(() => {
    if (selectedVaultId && selectedVaultId !== 'create-new') {
      const sec = vaultSecrets.find(s => s.id === selectedVaultId);
      if (sec && sec.secretValue) {
        try {
          const raw = typeof sec.secretValue === 'string' ? sec.secretValue : JSON.stringify(sec.secretValue);
          if (raw.trim().startsWith('{')) {
            const parsed = JSON.parse(raw.trim());
            const normalized = {
              ...parsed,
              ...(parsed.token && !parsed.apiToken ? { apiToken: parsed.token } : {}),
              ...(parsed.apiToken && !parsed.token ? { token: parsed.apiToken } : {})
            };
            setFormData(prev => ({ ...prev, ...normalized }));
          } else {
            setFormData(prev => ({
              ...prev,
              token: raw,
              apiToken: raw,
              apiKey: raw,
              authorization: raw,
              bearerToken: raw
            }));
          }
        } catch (_) {}
      } else {
        // Fetch secret details directly from vault endpoint to populate fields (e.g. for SMTP or shared credentials)
        fetch(`/api/vault/${selectedVaultId}`, {
          headers: { 'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
        })
          .then(res => res.ok ? res.json() : null)
          .then(data => {
            if (data && data.fields) {
              const fields = data.fields;
              const normalized = {
                ...fields,
                ...(fields.token && !fields.apiToken ? { apiToken: fields.token } : {}),
                ...(fields.apiToken && !fields.token ? { token: fields.apiToken } : {})
              };
              setFormData(prev => ({ ...prev, ...normalized }));
            }
          })
          .catch(e => console.error('Failed to load selected vault credential:', e));
      }
    }
  }, [selectedVaultId, vaultSecrets]);

  useEffect(() => {
    const isMcpOrSpecial = isCustomConnector || isImportServerJson || isAnyMcpTool || normName.includes('mcp') || normName.includes('webhook');
    if (isOpen && effectiveIntegrationName && activeTab === 'tools' && !isMcpOrSpecial && effectiveIntegrationName !== 'Import server.json (MCP)') {
      if (dynamicTools !== null || isLoadingTools) return;
      setIsLoadingTools(true);
      
      const pkgName = (effectiveIntegrationName || '').toLowerCase().replace(/ /g, '-');
      fetch(`/api/integrations/${pkgName}/actions`)
        .then(res => res.ok ? res.json() : { actions: [] })
        .then(data => {
           if (data.actions) {
             setDynamicTools(data.actions);
           } else {
             setDynamicTools([]);
           }
        })
        .catch(err => {
           console.error("Failed to fetch tools", err);
           setDynamicTools([]);
        })
        .finally(() => {
           setIsLoadingTools(false);
        });
    }
  }, [isOpen, activeTab, effectiveIntegrationName, isCustomConnector, isImportServerJson, isAnyMcpTool, normName, dynamicTools, isLoadingTools]);

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestError(null);
    setTestSuccess(false);
    setDiscoveredTools([]);

    try {
      if (isAnyMcpTool) {
        let mcpConfig: any = null;

        if (isCustomConnector) {
          let url = (formData.url || authValues.oauth2Endpoint || '').trim();
          if (!url && selectedVaultId && selectedVaultId !== 'create-new') {
            const sec = vaultSecrets.find(s => s.id === selectedVaultId);
            if (sec) {
              try {
                const raw = typeof sec.secretValue === 'string' ? sec.secretValue : JSON.stringify(sec.secretValue);
                if (raw.trim().startsWith('{')) {
                  const parsed = JSON.parse(raw.trim());
                  if (parsed.url) url = parsed.url;
                  else if (parsed.oauth2Endpoint) url = parsed.oauth2Endpoint;
                }
              } catch (_) {}
              if (!url && sec.service) {
                const match = sec.service.match(/https?:\/\/[^\s]+/);
                if (match) url = match[0];
              }
            }
          }
          if (!url) {
            setTestError('MCP Server Endpoint URL is required.');
            setIsTesting(false);
            return;
          }
          mcpConfig = normalizeMcpConfig({
            url,
            transportType: formData.transportType || (authType === 'oauth2' ? 'http' : 'http'),
            bearerToken: authValues.oauth2Token || authValues.bearerToken || formData.bearerToken
          });
        } else if (isImportServerJson) {
          const serverJsonStr = (formData.serverJson || '').trim();
          if (!serverJsonStr) {
            setTestError('server.json content is required. Please upload or paste a JSON configuration.');
            setIsTesting(false);
            return;
          }
          try {
            mcpConfig = normalizeMcpConfig(serverJsonStr, activeServerKey);
            if (!mcpConfig.url && !mcpConfig.command) {
              throw new Error('Could not identify a server URL in server.json');
            }
          } catch (e: any) {
            setTestError(`Invalid server.json format: ${e.message}`);
            setIsTesting(false);
            return;
          }

          const disCheck = checkDisallowedMcpServer(mcpConfig);
          if (disCheck.disallowed) {
            setTestError(disCheck.reason || 'Local command execution is disabled for security. Only remote servers (HTTP / SSE) with an endpoint URL are allowed.');
            setIsTesting(false);
            return;
          }
        }

        if (!mcpConfig) {
          setTestError('Unsupported integration type for testing.');
          setIsTesting(false);
          return;
        }

        const disCheck = checkDisallowedMcpServer(mcpConfig);
        if (disCheck.disallowed) {
          setTestError(disCheck.reason || 'Local command execution is disabled for security. Only remote servers (HTTP / SSE) with an endpoint URL are allowed.');
          setIsTesting(false);
          return;
        }

        // Inject auth headers / vaultSecretId based on authType & selectedVaultId
        let testVaultSecretId: string | undefined = undefined;
        if (selectedVaultId && selectedVaultId !== 'create-new') {
          testVaultSecretId = selectedVaultId;
        } else if ((authType === 'bearer' || mcpAuthType === 'bearer') && (authValues.bearerToken?.trim() || mcpBearerToken.trim() || formData.bearerToken)) {
          const tok = (authValues.bearerToken?.trim() || mcpBearerToken.trim() || formData.bearerToken).trim();
          mcpConfig.headers = { ...(mcpConfig.headers || {}), 'Authorization': `Bearer ${tok}` };
        } else if ((authType === 'api_key' || mcpAuthType === 'api_key') && (authValues.apiKeyValue?.trim() || mcpApiKeyValue.trim())) {
          const keyName = authValues.apiKeyName?.trim() || mcpApiKeyName.trim() || 'X-API-Key';
          const keyVal = (authValues.apiKeyValue?.trim() || mcpApiKeyValue.trim());
          mcpConfig.headers = { ...(mcpConfig.headers || {}), [keyName]: keyVal };
        } else if ((authType === 'basic' || mcpAuthType === 'basic') && (authValues.basicUsername || mcpBasicUsername || authValues.basicPassword || mcpBasicPassword)) {
          const u = authValues.basicUsername || mcpBasicUsername || '';
          const p = authValues.basicPassword || mcpBasicPassword || '';
          const basicHash = btoa(`${u}:${p}`);
          mcpConfig.headers = { ...(mcpConfig.headers || {}), 'Authorization': `Basic ${basicHash}` };
        } else if (authType === 'custom_header' && authValues.customHeaderName && authValues.customHeaderValue) {
          mcpConfig.headers = { ...(mcpConfig.headers || {}), [authValues.customHeaderName.trim()]: authValues.customHeaderValue.trim() };
        } else if (authType === 'oauth2') {
          if (authValues.oauth2Endpoint && !mcpConfig.url) {
            mcpConfig.url = authValues.oauth2Endpoint;
          }
          const tok = (authValues.oauth2Token || authValues.bearerToken || '').trim();
          if (tok) {
            mcpConfig.headers = { ...(mcpConfig.headers || {}), 'Authorization': `Bearer ${tok}` };
          }
        }

        const res = await fetch('/api/tools/mcp-inspector/connect', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
             'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify({ mcpConfig, vaultSecretId: testVaultSecretId })
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({ error: 'Unknown server error' }));
          throw new Error(errData.error || `HTTP ${res.status}`);
        }

        const data = await res.json();
        if (data.error) {
          throw new Error(data.error);
        }
        if (data.toolsError) {
          throw new Error(data.toolsError);
        }

        if (Array.isArray(data.tools)) {
          setDiscoveredTools(data.tools);
          setTestSuccess(true);
        } else {
          throw new Error('No tools returned from the MCP server.');
        }
      } else {
        // Test standard API key / credential
        const filledKeys = Object.keys(formData).filter(k => formData[k] && typeof formData[k] === 'string' && formData[k].trim());
        let secretValue = '';

        if (selectedVaultId && selectedVaultId !== 'create-new') {
          // Testing with an existing Vault Secret ID - secret is fetched server-side from Vault
        } else {
          if (filledKeys.length > 1) {
            secretValue = JSON.stringify(formData);
          } else if (filledKeys.length === 1) {
            secretValue = (formData.apiToken || formData.apiKey || formData.token || formData.authorization || formData.bearerToken || formData[filledKeys[0]] || '').trim();
          }
          
          if (!secretValue) {
            if (authType === 'api_key') secretValue = (authValues.apiKeyValue || '').trim();
            else if (authType === 'bearer') secretValue = (authValues.bearerToken || '').trim();
            else if (authType === 'basic' && (authValues.basicUsername || authValues.basicPassword)) {
              secretValue = btoa(`${authValues.basicUsername || ''}:${authValues.basicPassword || ''}`);
            } else if (authType === 'custom_header') {
              secretValue = (authValues.customHeaderValue || '').trim();
            }
          }

          if (!secretValue && Object.keys(formData).length > 0) {
            secretValue = JSON.stringify(formData);
          }

          if (!secretValue) {
            setTestError('Please enter valid connection credentials before testing.');
            setIsTesting(false);
            return;
          }
        }
        
        const res = await fetch('/api/integrations/test-credential', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify({
            integrationName: effectiveIntegrationName || integrationName,
            apiKey: secretValue || undefined,
            credentials: formData,
            vaultSecretId: selectedVaultId !== 'create-new' ? selectedVaultId : undefined
          })
        });

        const data = await res.json();
        if (!res.ok || !data.valid) {
          throw new Error(data.error || 'Failed to verify credentials');
        }

        let toolsToShow = [];
        if (Array.isArray(data.tools) && data.tools.length > 0) {
          toolsToShow = data.tools;
        } else if (config.tools && config.tools.length > 0) {
          toolsToShow = config.tools.map((t: string) => ({ name: t }));
        }

        setDiscoveredTools(toolsToShow);
        setTestSuccess(true);
      }
    } catch (e: any) {
      console.error('Test connection error:', e);
      const errMsg = e.message || 'Failed to test connection.';
      if (isAnyMcpTool && (/401|unauthorized|authentication required|authenticationerror/i.test(errMsg))) {
        if (!authValues.oauth2Token && !authValues.bearerToken && !formData.bearerToken) {
          setAuthType('oauth2');
          setMcpAuthType('oauth2' as any);
          setTestError('This MCP server requires authentication (401 Unauthorized / AuthenticationError). Click "Log In with OAuth 2.1" above to authorize, or choose Bearer Token / API Key if you have credentials.');
        } else {
          setTestError('Authentication failed (401 Unauthorized): Token may be expired or revoked. Click "Log In with OAuth 2.1" to re-authenticate, or refresh your credentials.');
        }
      } else {
        setTestError(errMsg);
      }
    } finally {
      setIsTesting(false);
    }
  };

  if (!isOpen) return null;

  const Icon = config.icon;

  const handleConnect = async () => {
    if (isConnectingRef.current || isConnecting) return;
    isConnectingRef.current = true;
    setIsConnecting(true);
    let finalVaultSecretId: string | undefined = undefined;
    try {
      if (selectedVaultId !== 'create-new') {
        finalVaultSecretId = selectedVaultId;
        // If re-authenticating Google OAuth, update the existing vault secret with fresh token
        if ((authType === 'oauth' || ['Google Sheets', 'Google Drive', 'Google Calendar', 'Google Docs', 'Google Tasks', 'Google Contacts', 'Gmail'].includes(effectiveIntegrationName)) && token) {
          const defaultScopes = GOOGLE_APP_SCOPES[effectiveIntegrationName]?.scopes?.join(' ') || '';
          const updatedSecretValue = JSON.stringify({
            accessToken: token,
            token: token,
            email: user?.email || '',
            scope: grantedScopes.length > 0 ? grantedScopes.join(' ') : defaultScopes,
            tokenType: 'Bearer',
            expiresAt: Date.now() + 3599000
          });
          try {
            await fetch(`/api/vault/${selectedVaultId}`, {
              method: 'PUT',
              headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
              },
              body: JSON.stringify({ secretValue: updatedSecretValue })
            });
          } catch (err) {
            console.error('Failed to update existing Google OAuth secret:', err);
          }
        } else if (authType === 'oauth2' && (authValues.oauth2Token || authValues.bearerToken)) {
          const tok = authValues.oauth2Token || authValues.bearerToken || '';
          const updatedSecretValue = JSON.stringify({
            token: tok,
            endpoint: authValues.oauth2Endpoint || formData.url || '',
            scopes: authValues.oauth2Scopes || '',
            authServer: authValues.oauth2AuthServer || ''
          });
          try {
            await fetch(`/api/vault/${selectedVaultId}`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
              },
              body: JSON.stringify({ secretValue: updatedSecretValue })
            });
          } catch (err) {
            console.error('Failed to update existing OAuth 2.1 secret:', err);
          }
        } else {
          // Only update existing vault secret if the user explicitly entered complete credentials (never overwrite with missing hidden secret fields)
          const filledKeys = Object.keys(formData).filter(k => formData[k] && typeof formData[k] === 'string' && formData[k].trim() && !formData[k].startsWith('enc:v1:') && !formData[k].includes('...'));
          const requiredSecretFields = (config.fields || []).filter((f: any) => f.type === 'password' || f.id === 'token' || f.id === 'apiToken' || f.id === 'apiKey' || f.id === 'authorization' || f.id === 'bearerToken');
          const hasAllSecretFields = requiredSecretFields.length === 0 || requiredSecretFields.every((f: any) => formData[f.id] && String(formData[f.id]).trim() && !String(formData[f.id]).startsWith('enc:v1:') && !String(formData[f.id]).includes('...'));
          if (filledKeys.length > 0 && hasAllSecretFields) {
            const secretValue = filledKeys.length > 1 
              ? JSON.stringify(formData)
              : (formData.apiToken || formData.token || formData.authorization || formData.apiKey || Object.values(formData)[0] || '');
            if (secretValue && !secretValue.startsWith('enc:v1:') && !secretValue.includes('...')) {
              try {
                await fetch(`/api/vault/${selectedVaultId}`, {
                  method: 'PUT',
                  headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
                  },
                  body: JSON.stringify({ secretValue })
                });
              } catch (err) {
                console.error('Failed to update existing vault secret:', err);
              }
            }
          }
        }
      } else if (authType !== 'none' || config.credentialType !== 'None' || token) {
        const serverTitle = name || formData.name || activeServerKey || (isImportServerJson ? 'Imported MCP Server' : 'Remote MCP Server');
        const baseTitle = isAnyMcpTool ? serverTitle : (newCredentialName?.trim() || `${effectiveIntegrationName} account`);
        
        let secretValue = '';
        let servicePrefix = '';

        if (authType === 'oauth' || ['Google Sheets', 'Google Drive', 'Google Calendar', 'Google Docs', 'Google Tasks', 'Google Contacts', 'Gmail'].includes(effectiveIntegrationName)) {
          if (token) {
            servicePrefix = 'oauth';
            const defaultScopes = GOOGLE_APP_SCOPES[effectiveIntegrationName]?.scopes?.join(' ') || '';
            secretValue = JSON.stringify({
              accessToken: token,
              token: token,
              email: user?.email || '',
              scope: grantedScopes.length > 0 ? grantedScopes.join(' ') : defaultScopes,
              tokenType: 'Bearer',
              expiresAt: Date.now() + 3599000
            });
          }
        } else if (isAnyMcpTool) {
        if (authType === 'api_key' && (authValues.apiKeyValue?.trim() || mcpApiKeyValue.trim())) {
          servicePrefix = 'header_auth';
          const kName = authValues.apiKeyName?.trim() || mcpApiKeyName.trim() || 'X-API-Key';
          const kVal = (authValues.apiKeyValue?.trim() || mcpApiKeyValue.trim());
          secretValue = (kName !== 'X-API-Key' && kName !== 'Authorization')
            ? JSON.stringify({ name: kName, value: kVal })
            : kVal;
        } else if (authType === 'bearer' && (authValues.bearerToken?.trim() || mcpBearerToken.trim())) {
          servicePrefix = 'bearer_auth';
          secretValue = (authValues.bearerToken?.trim() || mcpBearerToken.trim());
        } else if (authType === 'basic' && (authValues.basicUsername || authValues.basicPassword || mcpBasicUsername || mcpBasicPassword)) {
          servicePrefix = 'basic_auth';
          const u = authValues.basicUsername || mcpBasicUsername || '';
          const p = authValues.basicPassword || mcpBasicPassword || '';
          secretValue = btoa(`${u}:${p}`);
        } else if (authType === 'custom_header' && authValues.customHeaderName && authValues.customHeaderValue) {
          servicePrefix = 'header_auth';
          secretValue = JSON.stringify({ name: authValues.customHeaderName.trim(), value: authValues.customHeaderValue.trim() });
        } else if (authType === 'oauth2') {
          servicePrefix = 'oauth2';
          const tok = authValues.oauth2Token || authValues.bearerToken || '';
          secretValue = tok
            ? JSON.stringify({
                token: tok,
                endpoint: authValues.oauth2Endpoint || formData.url || '',
                scopes: authValues.oauth2Scopes || '',
                authServer: authValues.oauth2AuthServer || ''
              })
            : JSON.stringify({
                endpoint: authValues.oauth2Endpoint || formData.url || '',
                autoDiscovered: true,
                scopes: authValues.oauth2Scopes || ''
              });
        }
      } else {
        // Activepieces: use only active piece key requirements directly from formData
        const filledKeys = Object.keys(formData).filter(k => formData[k] && String(formData[k]).trim());
        if (filledKeys.length > 0) {
          servicePrefix = 'api_key';
          secretValue = filledKeys.length > 1
            ? JSON.stringify(formData)
            : (formData.apiToken || formData.token || formData.authorization || formData.apiKey || formData.bearerToken || String(Object.values(formData)[0] || ''));
        }
      }

      // Fallback to formData if filled
      if (!secretValue) {
        const filledKeys = Object.keys(formData).filter(k => formData[k] && String(formData[k]).trim());
        secretValue = filledKeys.length > 1 
          ? JSON.stringify(formData)
          : (formData.apiToken || formData.token || formData.authorization || formData.apiKey || formData.bearerToken || String(Object.values(formData)[0] || ''));
      }

      if (secretValue) {
        try {
          const finalService = servicePrefix ? `${servicePrefix}:${baseTitle}` : baseTitle;
          const res = await fetch('/api/vault', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
            },
            body: JSON.stringify({
              service: finalService,
              secretValue
            })
          });
          if (res.ok) {
            const data = await res.json();
            finalVaultSecretId = data.id;
          }
        } catch (err) {
          console.error('Failed to create vault secret on the fly:', err);
        }
      }
    }

    if (isImportServerJson) {
      if (importAllServers && detectedServers.length > 1) {
        const disallowed = detectedServers.filter(s => s.isDisallowed);
        if (disallowed.length > 0) {
          setTestError(`Cannot import servers with local command execution: ${disallowed.map(s => s.name || s.key).join(', ')}. Commands (npm, npx, git, uvx, etc.) are disabled for security. Only remote MCP servers (HTTP / SSE) are allowed.`);
          return;
        }
      } else {
        const activeSrv = detectedServers.find(s => s.key === activeServerKey) || detectedServers[0];
        if (activeSrv?.isDisallowed) {
          setTestError(activeSrv.disallowedReason || 'Local command execution is disabled for security. Only remote MCP servers (HTTP / SSE) are allowed.');
          return;
        }
      }
    }

    if (onConnect) {
      const effectiveDiscoveredTools = (discoveredTools && discoveredTools.length > 0)
        ? discoveredTools
        : (Array.isArray(config.tools) ? config.tools.map((t: any) => typeof t === 'string' ? { name: t } : t) : (dynamicTools || []));

      if (isImportServerJson && importAllServers && detectedServers.length > 1) {
        onConnect(
          'Imported MCP Servers',
          {
            ...formData,
            url: formData.url || authValues.oauth2Endpoint,
            importAllServers: true,
            serversToImport: detectedServers,
            activeServerKey,
            bearerToken: authValues.oauth2Token || authValues.bearerToken || mcpBearerToken,
            mcpAuthType,
            discoveredTools: effectiveDiscoveredTools
          },
          finalVaultSecretId
        );
      } else {
        onConnect(
          effectiveIntegrationName,
          {
            ...formData,
            url: formData.url || authValues.oauth2Endpoint,
            customName: name || activeServerKey,
            activeServerKey,
            bearerToken: authValues.oauth2Token || authValues.bearerToken || mcpBearerToken,
            mcpAuthType,
            discoveredTools: effectiveDiscoveredTools
          },
          finalVaultSecretId
        );
      }
    }
    onClose();
  } catch (err) {
    console.error('Failed to connect integration:', err);
  } finally {
    isConnectingRef.current = false;
    setIsConnecting(false);
  }
};

  const copyConnectorUrl = () => {
    navigator.clipboard.writeText(formData.url || 'https://mcp.lagrowthmachine.com/');
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-[85vw] h-[85vh] max-w-5xl max-h-[85vh] overflow-hidden flex flex-col border border-slate-200">
        {!effectiveIntegrationName ? (
          /* INTEGRATIONS GALLERY SELECTION VIEW */
          <>
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200 bg-slate-50/60 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                  <Blocks className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Integrations & AI Vault Credentials</h2>
                  <p className="text-xs text-slate-500">Connect API keys, AI model providers, vector databases, and app integrations</p>
                </div>
              </div>
              <button 
                onClick={onClose} 
                className="p-2 hover:bg-slate-200/60 rounded-full text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter Bar */}
            <div className="p-4 bg-white border-b border-slate-200 space-y-3 shrink-0">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                {/* Categories */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  {['All', 'AI / Memory', 'Communication', 'Productivity', 'CRM', 'Customer Support & CX', 'Developer Tools', 'Custom & MCP'].map(cat => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        selectedCategory === cat
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                      }`}
                    >
                      {cat === 'AI / Memory' ? '✨ AI / Memory' : cat === 'All' ? '⚡ All Integrations' : cat}
                    </button>
                  ))}
                </div>

                {/* Search Input */}
                <div className="relative shrink-0 w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search integrations..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>

            {/* Gallery Grid */}
            <div className="p-6 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {allGalleryItems
                  .filter(item => {
                    const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
                    const matchesQuery = !searchQuery || item.name.toLowerCase().includes(searchQuery.toLowerCase()) || item.description.toLowerCase().includes(searchQuery.toLowerCase());
                    return matchesCat && matchesQuery;
                  })
                  .map(item => (
                    <div
                      key={item.name}
                      onClick={() => setSelectedIntegrationName(item.name)}
                      className="p-4 bg-white border border-slate-200/80 rounded-xl hover:border-indigo-500 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform overflow-hidden">
                            {typeof item.icon === 'string' ? (
                              <img src={item.icon} alt={item.name} className="w-5 h-5 object-contain" />
                            ) : typeof (item as any).icon === 'function' ? (
                              (item as any).icon()
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {(item as any).isInstalledPiece && (
                              <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                                App
                              </span>
                            )}
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
                              {item.category}
                            </span>
                          </div>
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-slate-900 group-hover:text-indigo-600 transition-colors flex items-center gap-1.5">
                            {item.name}
                          </h4>
                          <p className="text-xs text-slate-500 line-clamp-2 mt-1">
                            {item.description}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-end text-xs font-bold text-indigo-600 group-hover:translate-x-0.5 transition-transform">
                        <span>+ Connect Account →</span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </>
        ) : (
          /* CONFIGURATION FORM VIEW */
          <>
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200">
              <div className="flex items-center gap-4">
                {!integrationName && (
                  <button
                    type="button"
                    onClick={() => setSelectedIntegrationName(null)}
                    className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 hover:text-slate-900 transition-colors font-bold text-xs flex items-center gap-1 cursor-pointer border border-slate-200"
                    title="Back to integrations list"
                  >
                    <span>← Back to List</span>
                  </button>
                )}
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${config.bg} ${config.color} ${config.border} border`}>
                  {typeof config.icon === 'string' ? (
                    <img src={config.icon} alt={effectiveIntegrationName} className="w-6 h-6 object-contain" />
                  ) : (
                    <config.icon className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">{isCustomConnector ? 'Connect Extension' : `Connect ${effectiveIntegrationName}`}</h2>
                  <p className="text-sm text-slate-500">Configure connection settings and credentials</p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {isCustomConnector && isImportingOpenAPI ? (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="space-y-4">
                <p className="text-sm text-slate-600 leading-relaxed">
                  Provide the OpenAPI specification to generate tools automatically.
                </p>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-900">OpenAPI Specification (JSON or YAML)</label>
                  <textarea 
                    value={formData.openapi_spec || ''}
                    onChange={(e) => setFormData({ ...formData, openapi_spec: e.target.value })}
                    className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 h-64 font-mono text-xs"
                    placeholder="Paste your OpenAPI 3.0 spec here..."
                  />
                  <p className="text-xs text-slate-500">The specification must include server URLs and path definitions.</p>
                </div>
              </div>
            </div>
          ) : (
            isFormView ? (
            <div className="space-y-6 animate-in fade-in duration-200">
              {['Google Sheets', 'Google Drive', 'Google Calendar', 'Google Docs', 'Google Tasks', 'Google Contacts', 'Gmail'].includes(effectiveIntegrationName) && !user && !useManualInput ? (
                <div className="space-y-4">
                  {selectedVaultId !== 'create-new' ? (
                    <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg text-xs text-indigo-900 space-y-1">
                      <p className="font-semibold flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                        Existing Vault Credential Selected
                      </p>
                      <p className="text-slate-600">
                        Google access tokens expire after 1 hour. Click below to sign in or refresh your token for this account:
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Connect your {effectiveIntegrationName} account to allow the agent to access and modify your files.
                    </p>
                  )}
                  {authError && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 space-y-1">
                      <p className="font-semibold">{authError}</p>
                      <p className="text-slate-600">You can also enter your OAuth Token or API Key manually below.</p>
                    </div>
                  )}
                  <button 
                    type="button"
                    onClick={() => handleGoogleLogin()}
                    disabled={isLoggingIn}
                    className="gsi-material-button w-full border border-slate-300 rounded-lg py-2.5 px-4 flex items-center justify-center gap-3 hover:bg-slate-50 transition-colors bg-white shadow-sm cursor-pointer"
                  >
                    <div className="w-5 h-5 flex-shrink-0">
                      <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-full h-full">
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                        <path fill="none" d="M0 0h48v48H0z"></path>
                      </svg>
                    </div>
                    <span className="text-sm font-medium text-slate-700">
                      {isLoggingIn 
                        ? 'Connecting...' 
                        : selectedVaultId !== 'create-new' 
                          ? 'Sign in with Google / Refresh Token' 
                          : 'Sign in with Google'}
                    </span>
                  </button>
                  <div className="flex items-center justify-between pt-1">
                    <button 
                      type="button" 
                      onClick={() => setShowGoogleCredentialsModal(true)}
                      className="text-xs text-blue-600 hover:text-blue-800 font-medium hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Key className="w-3.5 h-3.5" />
                      Configure Google Client ID & Secret
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setUseManualInput(true)}
                      className="text-xs text-indigo-600 hover:text-indigo-800 font-medium hover:underline cursor-pointer"
                    >
                      Or enter Token manually &rarr;
                    </button>
                  </div>
                </div>
              ) : ['Google Sheets', 'Google Drive', 'Google Calendar', 'Google Docs', 'Google Tasks', 'Google Contacts', 'Gmail'].includes(effectiveIntegrationName) && user && !useManualInput ? (
                <div className="space-y-4">
                  {authError && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 space-y-1">
                      <p className="font-semibold">{authError}</p>
                    </div>
                  )}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3.5">
                    {/* User Info Header */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-semibold text-sm flex items-center justify-center border border-indigo-200">
                          {user.email?.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-slate-900">{user.email}</p>
                          <p className="text-xs text-slate-500">
                            {token ? 'Google Account Connected' : 'Google Account (Click Refresh Token to re-authenticate)'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <button 
                          type="button"
                          onClick={() => handleGoogleLogin()}
                          disabled={isLoggingIn}
                          className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 underline cursor-pointer disabled:opacity-50"
                        >
                          {isLoggingIn ? 'Refreshing...' : 'Refresh Token'}
                        </button>
                        <button 
                          type="button"
                          onClick={async () => {
                            await clearGoogleOAuthSession();
                            setUser(null);
                            setToken(null);
                            setNeedsAuth(true);
                          }}
                          className="text-xs font-medium text-slate-500 hover:text-slate-800 underline cursor-pointer"
                        >
                          Switch Account
                        </button>
                      </div>
                    </div>

                    {/* Current Integration Scope Status & Action */}
                    <div className="pt-3 border-t border-slate-200 space-y-2.5">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            {isFullAccessGranted ? (
                              <>
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span className="text-xs font-semibold text-emerald-900">
                                  {effectiveIntegrationName} Full Access Granted
                                </span>
                              </>
                            ) : isAnyAccessGranted ? (
                              <>
                                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                                <span className="text-xs font-semibold text-indigo-900">
                                  {effectiveIntegrationName} Partial Access Active
                                </span>
                              </>
                            ) : (
                              <>
                                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                                <span className="text-xs font-semibold text-amber-900">
                                  {effectiveIntegrationName} Permission Required
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {isFullAccessGranted ? (
                              <span>Your Google account has full access permissions granted for <strong>{effectiveIntegrationName}</strong>.</span>
                            ) : isAnyAccessGranted ? (
                              <span>Partial permissions are active. Click <strong>Grant Full Access</strong> to unlock all actions, or manage levels below.</span>
                            ) : (
                              <span>Authorize full access in one click, or grant granular permissions step-by-step below.</span>
                            )}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleGoogleLogin(effectiveIntegrationName, fullAccessScopes)}
                          disabled={isLoggingIn || isFullAccessGranted}
                          className={`w-full sm:w-auto text-xs font-medium px-3.5 py-2 rounded-lg transition-all shrink-0 flex items-center justify-center gap-1.5 shadow-sm ${
                            isFullAccessGranted
                              ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed shadow-none'
                              : 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white cursor-pointer'
                          }`}
                        >
                          {isLoggingIn ? (
                            'Authorizing...'
                          ) : isFullAccessGranted ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Full Access Granted</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5 text-white" />
                              <span>Grant Full Access</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Granular Permission Level Controller for current tool */}
                    {GOOGLE_APP_PERMISSIONS[effectiveIntegrationName] && (
                      <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4 text-indigo-600" />
                            <span>{effectiveIntegrationName} Permission Levels:</span>
                          </p>
                          <span className="text-[11px] text-slate-400">Grant permissions step-by-step</span>
                        </div>

                        <div className="space-y-2">
                          {GOOGLE_APP_PERMISSIONS[effectiveIntegrationName].levels.map(level => {
                            const isLevelGranted = level.scopes.every(s => isScopeSatisfied(s, grantedScopes));
                            return (
                              <div
                                key={level.id}
                                className={`p-2.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-all ${
                                  isLevelGranted
                                    ? 'bg-emerald-50/60 border-emerald-200/80'
                                    : 'bg-white border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                <div className="space-y-0.5 min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                      level.tier === 'read'
                                        ? 'bg-blue-100 text-blue-700'
                                        : level.tier === 'write'
                                        ? 'bg-amber-100 text-amber-700'
                                        : 'bg-purple-100 text-purple-700'
                                    }`}>
                                      {level.tier}
                                    </span>
                                    <span className="font-semibold text-slate-800">{level.label}</span>
                                    {isLevelGranted && (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-full">
                                        <Check className="w-3 h-3" /> Active
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500 leading-snug">{level.description}</p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleGoogleLogin(effectiveIntegrationName, level.scopes)}
                                  disabled={isLoggingIn || isLevelGranted}
                                  className={`text-xs px-3 py-1.5 rounded-md font-semibold transition-all shrink-0 flex items-center justify-center gap-1 cursor-pointer ${
                                    isLevelGranted
                                      ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                                      : level.tier === 'read'
                                      ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                      : level.tier === 'write'
                                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                      : 'bg-purple-600 hover:bg-purple-700 text-white'
                                  }`}
                                >
                                  {isLoggingIn ? (
                                    'Granting...'
                                  ) : isLevelGranted ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600" />
                                      Granted
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="w-3 h-3" />
                                      Grant {level.tier.toUpperCase()} Access
                                    </>
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Granted vs Non-Granted Scopes Overview */}
                    <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-indigo-500" />
                          <span>Google OAuth Scopes & Permissions</span>
                        </p>
                        {isFetchingScopes && (
                          <span className="text-[11px] text-slate-400 animate-pulse">Checking scopes...</span>
                        )}
                      </div>
                      
                      {/* Granted Permissions List */}
                      {grantedApps.length > 0 && (
                        <div>
                          <p className="text-[11px] font-medium text-slate-500 mb-1">Granted Permissions:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {grantedApps.map(appName => (
                              <span 
                                key={appName} 
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                                  appName === integrationName 
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold' 
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                <Check className="w-3 h-3 text-emerald-600" />
                                {appName}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Non-Granted Permissions List */}
                      {nonGrantedApps.length > 0 && (
                        <div className="pt-1">
                          <p className="text-[11px] font-medium text-slate-500 mb-1">Non-Granted (Click to Grant):</p>
                          <div className="flex flex-wrap gap-1.5">
                            {nonGrantedApps.map(appName => (
                              <button
                                key={appName}
                                type="button"
                                onClick={() => handleGoogleLogin(appName)}
                                disabled={isLoggingIn}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                                  appName === integrationName
                                    ? 'bg-amber-100 text-amber-900 border-amber-300 font-semibold hover:bg-amber-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:text-indigo-900 hover:border-indigo-200'
                                }`}
                                title={`Click to authorize Google permissions for ${appName}`}
                              >
                                <Plus className="w-3 h-3 text-amber-600" />
                                {appName}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {authError && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                      <p className="font-semibold">{authError}</p>
                    </div>
                  )}

                  <div className="text-center pt-1">
                    <button 
                      type="button" 
                      onClick={() => setUseManualInput(true)}
                      className="text-xs text-indigo-600 hover:text-indigo-800 font-medium hover:underline"
                    >
                      Or enter Access Token / API Key manually &rarr;
                    </button>
                  </div>

                  {/* Hidden input to store token for form submission */}
                  <input type="hidden" value={token || ''} onChange={() => {}} />
                </div>
              ) : (
                <>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {config.instructions}
                  </p>

                  {/* Choose Credentials or Create New Connection */}
                  {(config.credentialType !== 'None' || isAnyMcpTool) && (
                    <div className="pt-1 pb-1">
                      <CredentialSelector
                        vaultSecrets={vaultSecrets}
                        selectedVaultId={selectedVaultId}
                        onSelectVaultId={(id) => {
                          setSelectedVaultId(id);
                          setTestSuccess(false);
                          setTestError(null);
                        }}
                        effectiveIntegrationName={effectiveIntegrationName}
                        newCredentialName={newCredentialName}
                        onNewCredentialNameChange={setNewCredentialName}
                        authType={authType}
                        onAuthTypeChange={(t) => {
                          setAuthType(t);
                          setMcpAuthType(t as any);
                          setTestSuccess(false);
                          setTestError(null);
                        }}
                        authValues={authValues}
                        onAuthValuesChange={(updater) => {
                          setAuthValues(updater);
                          setTestSuccess(false);
                          setTestError(null);
                        }}
                        isGoogleIntegration={isGoogleService}
                        isMcpIntegration={isAnyMcpTool}
                        onGoogleLogin={() => handleGoogleLogin()}
                        isLoggingIn={isLoggingIn}
                        onMcpOAuthLogin={handleMcpOAuthLogin}
                        isOAuthAuthorizing={isOAuthAuthorizing}
                        endpointUrl={formData.url || authValues.oauth2Endpoint || (detectedServers.find(s => s.key === activeServerKey)?.url) || (detectedServers[0]?.url) || ''}
                      />
                    </div>
                  )}

                {/* When an existing account is selected from Vault, don't ask for URL / username / password again */}
                {selectedVaultId !== 'create-new' ? (
                  <div className="p-4 bg-indigo-50/70 border border-indigo-200/80 rounded-xl flex items-center justify-between text-xs text-indigo-950">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 text-sm">Saved Vault Account Active</p>
                        <p className="text-slate-500 text-xs">All connection details (URL, credentials, authentication) are stored securely in your Vault and resolved automatically.</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  config.fields.map((field: any) => {
                  if (field.condition && !field.condition(formData)) {
                    return null;
                  }
                  const isSecretField = field.type === 'password' || field.id === 'token' || field.id === 'apiToken' || field.id === 'apiKey' || field.id === 'authorization' || field.id === 'bearerToken';
                  if (selectedVaultId !== 'create-new' && isSecretField) {
                    return null;
                  }
                  if (isAnyMcpTool && isSecretField) {
                    return null;
                  }
                  const isServerJsonField = field.id === 'serverJson' || (effectiveIntegrationName === 'Import server.json (MCP)' && field.type === 'textarea');

                  return (
                    <div key={field.id} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-medium text-slate-900">{field.label}</label>
                        {isServerJsonField && (
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept=".json,application/json"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  const reader = new FileReader();
                                  reader.onload = (ev) => {
                                    const text = ev.target?.result as string;
                                    if (text) {
                                      setFormData(prev => ({ ...prev, [field.id]: text }));
                                      setTestSuccess(false);
                                      setTestError(null);
                                      try {
                                        const parsedServers = parseAllMcpServers(text);
                                        if (parsedServers.length > 0) {
                                          const first = parsedServers[0];
                                          setActiveServerKey(first.key);
                                          setName(first.name || first.key);
                                          applyAutoDetectedMcpCredentials(first, text);
                                        }
                                      } catch (err) {}
                                    }
                                  };
                                  reader.readAsText(file);
                                }
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md transition-colors shadow-2xs cursor-pointer"
                            >
                              <Upload className="w-3 h-3 text-slate-500" />
                              Upload .json
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const preset = MCP_PRESETS[0];
                                if (preset) {
                                  setFormData(prev => ({ ...prev, [field.id]: preset.json }));
                                  setTestSuccess(false);
                                  setTestError(null);
                                  try {
                                    const parsedServers = parseAllMcpServers(preset.json);
                                    if (parsedServers.length > 0) {
                                      const first = parsedServers[0];
                                      setName(first.name || first.key);
                                      setActiveServerKey(first.key);
                                      applyAutoDetectedMcpCredentials(first, preset.json);
                                    }
                                  } catch (e) {}
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md transition-colors shadow-2xs cursor-pointer"
                              title="Load the allowed Remote MCP Server preset (HTTP/SSE)"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                              Allowed Preset (Remote MCP)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  const raw = formData[field.id] || '';
                                  if (raw.trim()) {
                                    const formatted = JSON.stringify(JSON.parse(raw), null, 2);
                                    setFormData(prev => ({ ...prev, [field.id]: formatted }));
                                  }
                                } catch (e: any) {
                                  setTestError(`Cannot format JSON: ${e.message}`);
                                }
                              }}
                              disabled={!formData[field.id]}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md transition-colors shadow-2xs disabled:opacity-40 cursor-pointer"
                            >
                              <Code className="w-3 h-3 text-slate-500" />
                              Prettify
                            </button>
                            {formData[field.id] && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFormData(prev => ({ ...prev, [field.id]: '' }));
                                  setTestSuccess(false);
                                  setTestError(null);
                                }}
                                className="px-1.5 py-1 text-xs text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {isServerJsonField && detectedServers.length > 0 && (
                        <div className="p-3 bg-indigo-50/80 border border-indigo-200/80 rounded-xl space-y-2.5 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="flex h-2 w-2 rounded-full bg-indigo-600 animate-pulse" />
                              <span className="text-xs font-bold text-indigo-950">
                                {detectedServers.length > 1
                                  ? `Detected ${detectedServers.length} MCP Servers in Configuration:`
                                  : `Detected MCP Server: ${detectedServers[0].name}`}
                              </span>
                            </div>
                            {detectedServers.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setImportAllServers(!importAllServers)}
                                className={`px-2.5 py-1 text-xs font-semibold rounded-full border transition-all cursor-pointer ${
                                  importAllServers
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                    : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                                }`}
                              >
                                {importAllServers ? '✓ Import All Servers Mode' : 'Import All Servers'}
                              </button>
                            )}
                          </div>

                          {/* Server Selectors Pills */}
                          {detectedServers.length > 1 && (
                            <div className="flex flex-wrap gap-1.5">
                              {detectedServers.map(srv => {
                                const isSelected = activeServerKey === srv.key;
                                return (
                                  <button
                                    key={srv.key}
                                    type="button"
                                    onClick={() => handleSelectServer(srv.key)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                                      isSelected
                                        ? srv.isDisallowed
                                          ? 'bg-rose-600 text-white border-rose-600 shadow-xs font-bold'
                                          : 'bg-indigo-600 text-white border-indigo-600 shadow-xs font-bold'
                                        : srv.isDisallowed
                                          ? 'bg-rose-50 text-rose-800 border-rose-200 hover:border-rose-300'
                                          : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                                    }`}
                                  >
                                    <span>{srv.name || srv.key}</span>
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                                      isSelected 
                                        ? 'bg-black/20 text-white' 
                                        : srv.isDisallowed ? 'bg-rose-100 text-rose-700 font-semibold' : 'bg-slate-100 text-slate-600'
                                    }`}>
                                      {srv.isDisallowed ? 'Disabled' : (srv.command || srv.transportType)}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Active Server Details, Security Alerts & Env Vars */}
                          {(() => {
                            const activeSrv = detectedServers.find(s => s.key === activeServerKey) || detectedServers[0];
                            if (!activeSrv) return null;
                            const envKeys = Object.keys(activeSrv.env || {});
                            return (
                              <div className="pt-0.5 space-y-2 text-xs text-slate-600">
                                {activeSrv.isDisallowed && (
                                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2.5 shadow-2xs">
                                    <ShieldAlert className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                                    <div className="space-y-0.5">
                                      <div className="font-bold text-rose-900">
                                        Server Type Not Allowed: Local Command Execution Disabled
                                      </div>
                                      <p className="text-[11px] text-rose-700 leading-snug">
                                        {activeSrv.disallowedReason || 'Installing and running local commands (npm, npx, git, uvx, etc.) is disabled. Only remote MCP servers (HTTP / SSE) with an endpoint URL are allowed.'}
                                      </p>
                                      <p className="text-[10px] text-rose-600 font-medium pt-0.5">
                                        Only remote HTTP / SSE endpoints (e.g. Remote MCP Server preset) are permitted.
                                      </p>
                                    </div>
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                  <span>
                                    Target: <strong className="text-slate-900">{activeSrv.name}</strong>
                                  </span>
                                  <span>
                                    Protocol: <strong className="text-slate-800 font-mono text-[11px] uppercase">{activeSrv.transportType}</strong>
                                  </span>
                                  {activeSrv.command && (
                                    <span>
                                      Command: <code className="bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 text-rose-700 font-mono text-[11px]">{activeSrv.command} {activeSrv.args?.join(' ')}</code>
                                    </span>
                                  )}
                                  {activeSrv.url && (
                                    <span>
                                      URL: <code className="bg-white px-1.5 py-0.5 rounded border border-indigo-100 text-indigo-700 font-mono text-[11px]">{activeSrv.url}</code>
                                    </span>
                                  )}
                                </div>
                                {envKeys.length > 0 && (
                                  <div className="p-2 bg-amber-50/80 border border-amber-200/80 rounded-lg flex flex-col gap-1 text-[11px] text-amber-900">
                                    <div className="font-semibold flex items-center gap-1.5">
                                      <Key className="w-3.5 h-3.5 text-amber-600" />
                                      Required Environment Variable(s):
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      {envKeys.map(k => {
                                        const val = String(activeSrv.env[k] || '');
                                        const isPlaceholder = val.includes('<YOUR_') || val.includes('<TOKEN>') || val === '';
                                        return (
                                          <div key={k} className="flex items-center gap-1 bg-white px-2 py-1 rounded border border-amber-200">
                                            <code className="font-bold text-amber-900">{k}</code>
                                            <span className="text-slate-400">=</span>
                                            {isPlaceholder ? (
                                              <span className="text-rose-600 font-semibold italic">{val || '(empty - enter token below)'}</span>
                                            ) : (
                                              <span className="text-emerald-700 font-mono">••••••••</span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                    <div className="text-[10px] text-amber-700">
                                      Tip: Replace placeholder values like &lt;YOUR_TOKEN&gt; in the JSON configuration with your personal token.
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      {field.type === 'textarea' ? (
                        <div
                          onDragOver={(e) => {
                            if (isServerJsonField) {
                              e.preventDefault();
                              setIsDraggingFile(true);
                            }
                          }}
                          onDragLeave={() => setIsDraggingFile(false)}
                          onDrop={(e) => {
                            if (isServerJsonField) {
                              e.preventDefault();
                              setIsDraggingFile(false);
                              const file = e.dataTransfer.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onload = (ev) => {
                                  const text = ev.target?.result as string;
                                  if (text) {
                                    setFormData(prev => ({ ...prev, [field.id]: text }));
                                    setTestSuccess(false);
                                    setTestError(null);
                                    try {
                                      const parsedServers = parseAllMcpServers(text);
                                      if (parsedServers.length > 0) {
                                        const first = parsedServers[0];
                                        setActiveServerKey(first.key);
                                        setName(first.name || first.key);
                                        applyAutoDetectedMcpCredentials(first, text);
                                      }
                                    } catch (err) {}
                                  }
                                };
                                reader.readAsText(file);
                              }
                            }
                          }}
                          className="relative"
                        >
                          <textarea 
                            value={formData[field.id] || ''}
                            placeholder={field.placeholder || '{\n  "mcpServers": {\n    "everything": {\n      "command": "npx",\n      "args": ["-y", "@modelcontextprotocol/server-everything"]\n    }\n  }\n}'}
                            onChange={(e) => {
                              const newJson = e.target.value;
                              setFormData({ ...formData, [field.id]: newJson });
                              setTestSuccess(false);
                              setTestError(null);
                              try {
                                const parsedServers = parseAllMcpServers(newJson);
                                if (parsedServers.length > 0) {
                                  const first = parsedServers[0];
                                  applyAutoDetectedMcpCredentials(first, newJson);
                                }
                              } catch {}
                            }}
                            className={`w-full px-4 py-3 bg-slate-950 text-slate-100 placeholder:text-slate-500 border rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-800 h-52 leading-relaxed transition-all ${
                              isDraggingFile ? 'border-purple-500 ring-2 ring-purple-400/30' : 'border-slate-800'
                            }`}
                            spellCheck={false}
                          />
                          {isDraggingFile && (
                            <div className="absolute inset-0 bg-purple-950/80 rounded-xl flex items-center justify-center border-2 border-dashed border-purple-400 pointer-events-none">
                              <div className="flex items-center gap-2 text-purple-200 text-sm font-semibold">
                                <Upload className="w-5 h-5 animate-bounce" />
                                Drop server.json file to load
                              </div>
                            </div>
                          )}
                        </div>
                      ) : field.type === 'select' ? (
                        <select 
                          value={formData[field.id] || (field.options && field.options[0]?.value) || ''}
                          onChange={(e) => {
                            setFormData({ ...formData, [field.id]: e.target.value });
                            setTestSuccess(false);
                            setTestError(null);
                          }}
                          className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
                        >
                          {(field.options || []).map((opt: any) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      ) : isSecretField ? (
                        <div className="relative">
                          <input 
                            type={showSecretValue ? "text" : "password"} 
                            value={formData[field.id] || ''}
                            placeholder={field.placeholder || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormData(prev => ({ ...prev, [field.id]: val }));
                              setAuthValues(prev => ({ ...prev, apiKeyValue: val, bearerToken: val }));
                              setTestSuccess(false);
                              setTestError(null);
                            }}
                            className="w-full pl-4 pr-11 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSecretValue(!showSecretValue)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                            title={showSecretValue ? "Hide key" : "Show key"}
                          >
                            {showSecretValue ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      ) : (
                        <input 
                          type={field.type} 
                          value={formData[field.id] || ''}
                          placeholder={field.placeholder || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormData({ ...formData, [field.id]: val });
                            if (field.id === 'url' && isAnyMcpTool) {
                              setAuthValues(prev => ({ ...prev, oauth2Endpoint: val.trim() }));
                            }
                            setTestSuccess(false);
                            setTestError(null);
                          }}
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            if (field.id === 'url' && isAnyMcpTool && authType === 'none' && /^https?:\/\/.+/i.test(val)) {
                              fetch('/api/tools/mcp/oauth-discover', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ url: val })
                              })
                                .then(r => r.ok ? r.json() : null)
                                .then(d => {
                                  if (d && d.discovered) {
                                    setAuthType('oauth2');
                                    setMcpAuthType('oauth2' as any);
                                  }
                                })
                                .catch(() => {});
                            }
                          }}
                          className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
                        />
                      )}

                      {/* Live JSON validation status for serverJson */}
                      {isServerJsonField && formData[field.id]?.trim() && (
                        <div>
                          {(() => {
                            try {
                              const parsed = JSON.parse(formData[field.id]);
                              let serverCount = 0;
                              let serverNames = '';
                              if (parsed.mcpServers) {
                                const keys = Object.keys(parsed.mcpServers);
                                serverCount = keys.length;
                                serverNames = keys.join(', ');
                              } else if (parsed.packages) {
                                serverCount = parsed.packages.length;
                                serverNames = parsed.packages.map((p: any) => p.identifier || p.name).join(', ');
                              } else if (parsed.command) {
                                serverCount = 1;
                                serverNames = parsed.command;
                              }
                              return (
                                <div className="flex items-center justify-between text-xs px-3 py-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg">
                                  <div className="flex items-center gap-1.5 font-medium">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>Valid JSON structure</span>
                                  </div>
                                  {serverCount > 0 && (
                                    <span className="text-[11px] text-emerald-700 font-mono bg-emerald-100/70 px-2 py-0.5 rounded">
                                      {serverCount} server{serverCount > 1 ? 's' : ''}: {serverNames}
                                    </span>
                                  )}
                                </div>
                              );
                            } catch (e: any) {
                              return (
                                <div className="flex items-center gap-1.5 text-xs px-3 py-2 bg-rose-50 text-rose-800 border border-rose-200 rounded-lg">
                                  <ShieldAlert className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                  <span className="truncate">JSON Syntax Error: {e.message}</span>
                                </div>
                              );
                            }
                          })()}
                        </div>
                      )}

                      <p className="text-xs text-slate-500">{field.help}</p>
                    </div>
                  );
                })
              )}

                {/* Explicit Test Button under input */}
                {(() => {
                  const activeDetected = detectedServers.find(s => s.key === activeServerKey) || detectedServers[0];
                  const isServerDisallowed = isImportServerJson && Boolean(activeDetected?.isDisallowed);
                  const isGoogleOAuth = (isGoogleService && !useManualInput) || (authType as string) === 'oauth';
                  const isMcpOAuth = (authType as string) === 'oauth2' || (isAnyMcpTool && ((authType as string) === 'oauth2' || (authType as string) === 'oauth'));
                  const isOAuthMode = isGoogleOAuth || isMcpOAuth;
                  const isGoogleLoggedIn = Boolean(user && token);
                  const isMcpOAuthLoggedIn = Boolean(authValues.oauth2Token || authValues.bearerToken || token);
                  const isOAuthLoggedIn = isGoogleOAuth ? isGoogleLoggedIn : (isMcpOAuth ? isMcpOAuthLoggedIn : true);
                  const isTestingAllowed = !isOAuthMode || isOAuthLoggedIn;

                  return (
                    <div className="pt-1 flex items-center justify-between">
                      <span className="text-xs text-slate-400">
                        {effectiveIntegrationName === 'Import server.json (MCP)' || isCustomConnector
                          ? 'Verify MCP configuration & discover tools'
                          : (isOAuthMode && !isOAuthLoggedIn 
                              ? 'Log in with OAuth below before testing' 
                              : 'Verify API key before connecting')}
                      </span>
                      <button
                        type="button"
                        onClick={handleTestConnection}
                        disabled={!isTestingAllowed || isTesting || isServerDisallowed}
                        className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 border ${
                          !isTestingAllowed || isServerDisallowed
                            ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200 cursor-pointer disabled:opacity-50'
                        }`}
                        title={!isTestingAllowed ? 'Please log in with OAuth first before testing' : ''}
                      >
                        {isTesting ? (
                          <>
                            <div className="w-3 h-3 border-2 border-slate-600 border-t-transparent rounded-full animate-spin" />
                            <span>{effectiveIntegrationName === 'Import server.json (MCP)' ? 'Testing Config...' : 'Testing Key...'}</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{effectiveIntegrationName === 'Import server.json (MCP)' ? 'Test MCP Config' : (isCustomConnector ? 'Test MCP Connection' : 'Test API Key')}</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })()}

                {/* Success Feedback Box with Tick Marks & Tool Pills */}
                {testSuccess && (
                  <div className="mt-4 p-4 bg-emerald-50/90 border border-emerald-200/90 rounded-xl space-y-3 animate-in fade-in zoom-in-95 duration-200 shadow-xs">
                    <div className="flex items-center gap-2.5 text-emerald-900 font-semibold text-sm">
                      <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                      <span>
                        {effectiveIntegrationName === 'Import server.json (MCP)' 
                          ? 'server.json Validated & Tools Discovered!' 
                          : 'Configuration Verified Successfully!'}
                      </span>
                    </div>

                    <p className="text-xs text-emerald-800 font-medium">
                      Available tools unlocked ({discoveredTools.length || (config.tools ? config.tools.length : 0)}):
                    </p>

                    <div className="flex flex-wrap gap-2 pt-1 max-h-48 overflow-y-auto pr-1">
                      {(discoveredTools.length > 0 ? discoveredTools : (config.tools || [])).map((t: any, idx: number) => {
                        const toolName = typeof t === 'string' ? t : (t.name || t.displayName);
                        const toolDesc = typeof t === 'object' ? t.description : null;
                        return (
                          <div 
                            key={idx}
                            title={toolDesc || toolName}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-emerald-200/80 shadow-xs text-xs font-semibold text-emerald-950 hover:border-emerald-300 transition-all"
                          >
                            <div className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </div>
                            <span>{toolName}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Error Feedback Box */}
                {testError && (
                  <div className="mt-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in duration-200">
                    <div className="w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center shrink-0 font-bold text-[10px] mt-0.5">
                      ✕
                    </div>
                    <div>
                      <span className="font-semibold text-rose-900">
                        {effectiveIntegrationName === 'Import server.json (MCP)' ? 'MCP Config Validation Failed: ' : 'Verification Failed: '}
                      </span>
                      <span>{testError}</span>
                    </div>
                  </div>
                )}
                </>
              )}
            </div>
            ) : (<div className="space-y-6 animate-in fade-in duration-200">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold text-slate-900">Included Tools</h3>
                  <div className="space-y-2">
                    {isLoadingTools ? (
                      <p className="text-sm text-slate-500">Loading tools...</p>
                    ) : dynamicTools && dynamicTools.length > 0 ? (
                      dynamicTools.map((tool: any, idx: number) => (
                        <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700">
                           <div className="flex flex-col gap-1">
                             <div className="flex items-center gap-2 font-medium">
                               <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                               {tool.displayName || tool.name}
                             </div>
                             {tool.description && (
                               <p className="text-xs text-slate-500 ml-6">{tool.description}</p>
                             )}
                           </div>
                        </div>
                      ))
                    ) : config.tools && config.tools.length > 0 ? (
                      config.tools.map((tool: string, idx: number) => (
                        <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700">
                           <div className="flex items-center gap-2 font-medium">
                             <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                             {tool}
                           </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-slate-500">No tools information available.</p>
                    )}
                  </div>
                </div>
              </div>
            )
          )}
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <Button variant="ghost" onClick={onBack} className="px-5 border border-slate-300 hover:bg-slate-100 rounded-full h-10 font-medium">
            Back
          </Button>
          <div className="flex flex-wrap items-center gap-2.5">
            {(() => {
              const activeDetected = detectedServers.find(s => s.key === activeServerKey) || detectedServers[0];
              const isServerDisallowed = isImportServerJson && Boolean(activeDetected?.isDisallowed);
              const isGoogleOAuth = (isGoogleService && !useManualInput) || (authType as string) === 'oauth';
              const isMcpOAuth = (authType as string) === 'oauth2' || (isAnyMcpTool && ((authType as string) === 'oauth2' || (authType as string) === 'oauth'));
              const isOAuthMode = isGoogleOAuth || isMcpOAuth;
              const isGoogleLoggedIn = Boolean(user && token);
              const isMcpOAuthLoggedIn = Boolean(authValues.oauth2Token || authValues.bearerToken || token);
              const isOAuthLoggedIn = isGoogleOAuth ? isGoogleLoggedIn : (isMcpOAuth ? isMcpOAuthLoggedIn : true);
              const isTestingAllowed = !isOAuthMode || isOAuthLoggedIn;

              return (
                <>
                  {/* Google OAuth Login Button (downside beside test) */}
                  {isGoogleOAuth && (
                    isGoogleLoggedIn ? (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full text-xs font-medium">
                        <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                        <span className="truncate max-w-[140px]">{user?.email || 'Google Connected'}</span>
                        <button
                          type="button"
                          onClick={() => handleGoogleLogin()}
                          disabled={isLoggingIn}
                          className="text-[11px] underline text-indigo-600 hover:text-indigo-800 ml-1 cursor-pointer"
                        >
                          Refresh
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleGoogleLogin()}
                        disabled={isLoggingIn}
                        className="px-4 h-10 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-full transition-all text-xs flex items-center gap-2 shadow-2xs cursor-pointer disabled:opacity-50"
                      >
                        <div className="w-4 h-4 shrink-0">
                          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-full h-full">
                            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                          </svg>
                        </div>
                        <span>{isLoggingIn ? 'Signing in...' : 'Sign in with Google'}</span>
                      </button>
                    )
                  )}

                  {/* MCP OAuth 2.1 Login Button (downside beside test) */}
                  {isMcpOAuth && (
                    isMcpOAuthLoggedIn ? (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full text-xs font-medium">
                        <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                        <span>OAuth Authenticated</span>
                        <button
                          type="button"
                          onClick={() => setAuthValues(prev => ({ ...prev, oauth2Token: '', bearerToken: '' }))}
                          className="text-[11px] underline text-rose-600 hover:text-rose-800 ml-1 cursor-pointer"
                        >
                          Disconnect
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleMcpOAuthLogin}
                        disabled={isOAuthAuthorizing}
                        className="px-4 h-10 border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold rounded-full transition-all text-xs flex items-center gap-2 shadow-2xs cursor-pointer disabled:opacity-50"
                      >
                        {isOAuthAuthorizing ? (
                          <>
                            <div className="w-3.5 h-3.5 border-2 border-amber-900 border-t-transparent rounded-full animate-spin" />
                            <span>Opening OAuth...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                            <span>Log In with OAuth 2.1</span>
                          </>
                        )}
                      </button>
                    )
                  )}

                  {/* Test Connection Button */}
                  <button 
                    type="button"
                    onClick={handleTestConnection}
                    disabled={!isTestingAllowed || isTesting || isServerDisallowed}
                    className={`px-4 h-10 border rounded-full transition-colors text-xs font-semibold flex items-center gap-2 ${
                      !isTestingAllowed || isServerDisallowed
                        ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                        : 'border-slate-300 hover:bg-slate-100 text-slate-700 cursor-pointer disabled:opacity-50'
                    }`}
                    title={
                      !isTestingAllowed 
                        ? 'Please log in with OAuth first before testing connection' 
                        : isServerDisallowed 
                          ? 'Command execution is disabled. Only remote servers (HTTP/SSE) are allowed.' 
                          : ''
                    }
                  >
                    {isTesting ? (
                      <>
                        <div className="w-3 h-3 border-2 border-slate-600 border-t-transparent rounded-full animate-spin" />
                        <span>Testing...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          {testSuccess 
                            ? 'Re-test' 
                            : (isImportServerJson ? 'Test MCP Config' : (isCustomConnector ? 'Test MCP Connection' : 'Test API Key'))}
                        </span>
                      </>
                    )}
                  </button>

                  {/* Add Tool Button */}
                  {(() => {
                    const noAuthRequired = 
                      config?.credentialType === 'None' || 
                      config?.credentialType === 'none' || 
                      authType === 'none' || 
                      !authType || 
                      (!isAnyMcpTool && (!config || !config.fields || (Array.isArray(config.fields) && config.fields.length === 0)));

                    const hasRequiredFieldsFilled = () => {
                      if (noAuthRequired) return true;
                      if (selectedVaultId && selectedVaultId !== 'create-new') return true;
                      if (testSuccess) return true;
                      if (isAnyMcpTool) {
                        if (isCustomConnector) return !!(formData.url || authValues.oauth2Endpoint)?.trim();
                        if (isImportServerJson) return !!(formData.serverJson)?.trim();
                      }
                      const filled = Object.values(formData).some(v => v && String(v).trim().length > 0) ||
                                     authValues.apiKeyValue?.trim() ||
                                     authValues.bearerToken?.trim() ||
                                     authValues.basicUsername?.trim() ||
                                     mcpApiKeyValue?.trim() ||
                                     mcpBearerToken?.trim();
                      return !!filled;
                    };

                    const canAddTool = !isConnecting && !isTesting && !isServerDisallowed && (
                      noAuthRequired ||
                      testSuccess ||
                      (selectedVaultId && selectedVaultId !== 'create-new') ||
                      hasRequiredFieldsFilled()
                    );

                    return (
                      <button 
                        type="button"
                        onClick={handleConnect} 
                        disabled={!canAddTool}
                        className={`px-6 h-10 font-bold rounded-full transition-all text-xs flex items-center gap-2 ${
                          !canAddTool
                            ? 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed'
                            : 'bg-slate-900 hover:bg-slate-800 text-white shadow-md cursor-pointer'
                        }`}
                        title={!canAddTool ? (isServerDisallowed ? 'Command execution disabled for security' : 'Please provide required credentials or test connection') : ''}
                      >
                        {isConnecting && <Loader2 className="w-4 h-4 animate-spin text-white" />}
                        {!isConnecting && (testSuccess || noAuthRequired) && <Check className="w-4 h-4 stroke-[3] text-emerald-400" />}
                        <span>
                          {isConnecting 
                            ? 'Adding...' 
                            : (isImportServerJson && importAllServers && detectedServers.length > 1
                                ? `Add All ${detectedServers.length} Tools`
                                : 'Add Tool')}
                        </span>
                      </button>
                    );
                  })()}
                </>
              );
            })()}
          </div>
        </div>
          </>
        )}
        {/* Google Credentials Modal */}
        <GoogleCredentialsModal
          isOpen={showGoogleCredentialsModal}
          onClose={() => setShowGoogleCredentialsModal(false)}
          targetAppName={effectiveIntegrationName}
          initialMessage={`To connect ${effectiveIntegrationName} and Google Workspace apps, please configure your own Google Cloud Client ID and Secret in your Vault.`}
          onSuccess={() => {
            setShowGoogleCredentialsModal(false);
            if (pendingGoogleLogin) {
              handleGoogleLogin(pendingGoogleLogin.appName, pendingGoogleLogin.scopes);
              setPendingGoogleLogin(null);
            }
          }}
        />
      </div>
    </div>
  );
}
