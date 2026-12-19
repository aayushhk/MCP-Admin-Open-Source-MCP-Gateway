import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Wrench, Network, Layers, Plus, Save, Server, Code, FileJson, Check, Copy, Trash2, X, Search as SearchIcon, Calendar, MessageSquare, Users, Database, Briefcase, Play, Shield, Webhook, CheckCircle2, Zap, Sparkles, ArrowRight, Lock, ShieldAlert, ExternalLink, RefreshCw, AlertTriangle, AlertCircle, Info, KeyRound, Eye, EyeOff } from 'lucide-react';
import type { VaultSecret } from '../types';
import { useDynamicVariables } from '../contexts/DynamicVariablesContext';
import { IntegrationModal } from '../components/ui/Modals/IntegrationModal';
import { getIntegrationIcon, getTypeIcon } from '../utils/icons';
import { DynamicVariableInput } from '../components/ui/DynamicVariableInput';
import { DynamicVariableTextarea } from '../components/ui/DynamicVariableTextarea';
import { EnumOptionsEditor } from '../components/ui/EnumOptionsEditor';
import { googleSignIn } from '../utils/googleOAuth';
import { GoogleCredentialsModal } from '../components/ui/Modals/GoogleCredentialsModal';
import { PostmanHttpEditor } from '../components/tools/PostmanHttpEditor';
import { SmartJsonViewer } from '../components/common/SmartJsonViewer';
import { PageHeader } from '../components/layout/PageHeader';
import { fetchToolsCached, updateCachedTool, removeCachedTool, invalidateToolCache } from '../utils/toolCache';

import { INTEGRATIONS_REGISTRY } from '../data/integrationsRegistry';
import { normalizeMcpConfig, buildMcpServerJson, extractMcpFormFields, checkDisallowedMcpServer } from '../utils/mcpToolHelper';

const cleanSecretServiceName = (svc: string) => {
  if (!svc) return 'Unknown Credential';
  if (svc.startsWith('mcp:')) return svc.substring(4) + ' (MCP)';
  if (svc.startsWith('webhook:')) return svc.substring(8) + ' (API Key)';
  return svc;
};

const getGoogleScopesForService = (serviceOrToolName: string): string[] => {
  const lower = (serviceOrToolName || '').toLowerCase();
  if (lower.includes('task')) return ['https://www.googleapis.com/auth/tasks'];
  if (lower.includes('sheet')) return ['https://www.googleapis.com/auth/spreadsheets'];
  if (lower.includes('drive')) return ['https://www.googleapis.com/auth/drive.file'];
  if (lower.includes('calendar')) return ['https://www.googleapis.com/auth/calendar.events'];
  if (lower.includes('gmail')) return [
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.modify'
  ];
  if (lower.includes('doc')) return ['https://www.googleapis.com/auth/documents'];
  if (lower.includes('contact')) return ['https://www.googleapis.com/auth/contacts'];
  return ['email', 'profile'];
};

const INTEGRATIONS: Array<{ id: string, name: string, description: string, category: string, type: string, alpha?: boolean, mcpConfig?: any, defaultSchema?: any }> = INTEGRATIONS_REGISTRY.map(i => ({
  id: i.id,
  name: i.name,
  description: i.description,
  category: i.category,
  type: i.type
}));


interface Tool {
  id: string;
  name: string;
  description: string;
  schema: any;
  config?: any;
}

interface ToolBuilderProps {
  onStartTestTool: (tool: Tool) => void;
  activeTestingToolId?: string;
}

const isToolMcp = (t: any) => {
  if (!t) return false;
  return t.config?.type === 'mcp' || 
         t.config?.type === 'mcp_subtool' || 
         (Boolean(t.name) && t.name.startsWith('mcp_')) || 
         (Boolean(t.serverId) && t.serverId !== 'master');
};

const isToolKb = (t: any) => {
  if (!t) return false;
  return t.config?.type === 'knowledge-base' || 
         t.config?.type === 'kb' || 
         (Boolean(t.name) && t.name.startsWith('query_kb_'));
};

const isToolIntegration = (t: any) => {
  if (!t) return false;
  
  // Mutually exclusive types
  if (isToolMcp(t) || isToolKb(t)) return false;
  if (
    t.config?.type === 'custom_webhook' ||
    t.config?.type === 'webhook' ||
    t.config?.type === 'custom' ||
    t.type === 'custom_webhook' ||
    t.type === 'webhook' ||
    t.schema?.api_schema !== undefined ||
    t.toolSchema?.api_schema !== undefined ||
    t.schema?.type === 'webhook' ||
    t.toolSchema?.type === 'webhook'
  ) return false;

  const intName = t.config?.integrationName;
  const isSyntheticToolId = intName && (intName.startsWith('int_tool_') || intName.startsWith('curated-') || intName.startsWith('int_'));

  return t.config?.type === 'integration' ||
         t.config?.type === 'activepieces_app' ||
         t.config?.type === 'activepieces' ||
         t.config?.type === 'activepieces_subtool' ||
         t.config?.type === 'oauth' ||
         t.config?.isIntegration === true ||
         (Boolean(intName) && !isSyntheticToolId) ||
         Boolean(t.parentToolId) ||
         Boolean(t.config?.originalToolId) ||
         (Boolean(t.name) && (t.name.includes('__') || t.name.includes('_integration_')));
};

const isToolWebhook = (t: any) => {
  if (!t) return false;
  if (isToolMcp(t) || isToolKb(t)) return false;
  if (
    t.config?.type === 'custom_webhook' ||
    t.config?.type === 'webhook' ||
    t.config?.type === 'custom' ||
    t.type === 'custom_webhook' ||
    t.type === 'webhook' ||
    t.schema?.api_schema !== undefined ||
    t.toolSchema?.api_schema !== undefined ||
    t.schema?.type === 'webhook' ||
    t.toolSchema?.type === 'webhook'
  ) return true;
  return !isToolIntegration(t);
};

export function ToolBuilder({ onStartTestTool, activeTestingToolId }: ToolBuilderProps) {
  const { variables, upsertVariable, removeVariable } = useDynamicVariables();
  const [tools, setTools] = useState<Tool[]>([]);
  const [toolSearchQuery, setToolSearchQuery] = useState('');
  const [toolFilterType, setToolFilterType] = useState('all');
  const [vaultSecrets, setVaultSecrets] = useState<VaultSecret[]>([]);
  const [customIntegrations, setCustomIntegrations] = useState<any[]>([]);
  const [selectedTool, setSelectedTool] = useState<Tool | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingTool, setIsSavingTool] = useState(false);
  
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formSchema, setFormSchema] = useState('');
  const [formVaultSecretId, setFormVaultSecretId] = useState('');
  const [pinnedResponse, setPinnedResponse] = useState<any>(null);
  
  const [formServerJson, setFormServerJson] = useState('');

  // Quick vault creation states
  const [showQuickVaultForm, setShowQuickVaultForm] = useState(false);
  const [quickVaultType, setQuickVaultType] = useState<'mcp' | 'webhook'>('mcp');
  const [quickVaultName, setQuickVaultName] = useState('');
  const [quickVaultSecret, setQuickVaultSecret] = useState('');

  // Integration credential & notification states
  const [toolNotification, setToolNotification] = useState<{
    type: 'error' | 'warning' | 'success' | 'info';
    title: string;
    message: string;
    action?: { label: string; onClick: () => void };
  } | null>(null);
  const [isReauthenticating, setIsReauthenticating] = useState(false);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [manualApiKey, setManualApiKey] = useState('');
  const [showManualKey, setShowManualKey] = useState(false);
  const [showGoogleModal, setShowGoogleModal] = useState(false);

  useEffect(() => {
    if (toolNotification && toolNotification.type !== 'error') {
      const timer = setTimeout(() => setToolNotification(null), 6000);
      return () => clearTimeout(timer);
    }
  }, [toolNotification]);

  const getToolServerJson = (tool: any) => {
    if (tool.config?.serverJson) {
      return tool.config.serverJson;
    }
    const mcpConfig = tool.config?.mcpConfig || {};
    const transportType = mcpConfig.transportType || 'stdio';
    const title = tool.name || "Custom MCP Server";
    const name = title.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const description = tool.description || "Custom MCP Server";
    
    if (transportType === 'sse' || transportType === 'http') {
      return {
        "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
        "description": description,
        "name": name,
        "packages": [
          {
            "identifier": name,
            "registryType": "custom",
            "transport": {
              "type": transportType,
              "url": mcpConfig.url || ''
            },
            "environmentVariables": [],
            "version": "1.0.0"
          }
        ],
        "title": title,
        "version": "1.0.0"
      };
    } else {
      const envVars: any[] = [];
      if (mcpConfig.env) {
        for (const [key, val] of Object.entries(mcpConfig.env)) {
          envVars.push({
            name: key,
            description: `Value for ${key}`,
            format: "string",
            isSecret: key.toLowerCase().includes('key') || key.toLowerCase().includes('token') || key.toLowerCase().includes('secret'),
            value: val as string
          });
        }
      }
      let identifier = 'mcp-server-pkg';
      if (mcpConfig.args && mcpConfig.args.length > 0) {
        identifier = mcpConfig.args[mcpConfig.args.length - 1];
      }
      return {
        "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
        "description": description,
        "name": name,
        "packages": [
          {
            "environmentVariables": envVars,
            "identifier": identifier,
            "registryType": "npm",
            "transport": {
              "type": "stdio"
            },
            "version": "1.0.0"
          }
        ],
        "title": title,
        "version": "1.0.0"
      };
    }
  };

  const getMcpFormFieldsFromSchema = (jsonStr: string) => {
    return extractMcpFormFields(jsonStr, formName || 'MCP Client Tool');
  };

  const updateMcpField = (field: string, value: any) => {
    let current: any = {};
    try {
      current = JSON.parse(formServerJson);
    } catch (e) {
      current = {
        "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
        "description": formDescription || "MCP Server",
        "name": formName.toLowerCase().replace(/[^a-z0-9]/g, '-'),
        "packages": [
          {
            "identifier": formName.toLowerCase().replace(/[^a-z0-9]/g, '-'),
            "registryType": "npm",
            "transport": {
              "type": "stdio"
            },
            "version": "1.0.0"
          }
        ],
        "title": formName,
        "version": "1.0.0"
      };
    }

    const firstMcpServerKey = current.mcpServers ? Object.keys(current.mcpServers)[0] : null;

    if (field === 'title') {
      current.title = value;
      current.name = value.toLowerCase().replace(/[^a-z0-9]/g, '-');
      if (firstMcpServerKey && current.mcpServers) {
        const srv = current.mcpServers[firstMcpServerKey];
        delete current.mcpServers[firstMcpServerKey];
        const newKey = value.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        current.mcpServers[newKey] = srv;
      }
    } else if (field === 'transportType') {
      if (!current.packages) current.packages = [{}];
      if (!current.packages[0].transport) current.packages[0].transport = {};
      current.packages[0].transport.type = value;
      if (value === 'sse' || value === 'http') {
        current.packages[0].registryType = 'custom';
      } else {
        current.packages[0].registryType = 'npm';
      }
      if (firstMcpServerKey && current.mcpServers?.[firstMcpServerKey]) {
        current.mcpServers[firstMcpServerKey].transport = value;
      }
    } else if (field === 'url') {
      if (!current.packages) current.packages = [{}];
      if (!current.packages[0].transport) current.packages[0].transport = {};
      current.packages[0].transport.url = value;
      if (firstMcpServerKey && current.mcpServers?.[firstMcpServerKey]) {
        current.mcpServers[firstMcpServerKey].url = value;
      }
    } else if (field === 'identifier') {
      if (!current.packages) current.packages = [{}];
      current.packages[0].identifier = value;
      if (firstMcpServerKey && current.mcpServers?.[firstMcpServerKey]) {
        current.mcpServers[firstMcpServerKey].command = 'npx';
        current.mcpServers[firstMcpServerKey].args = ['-y', value];
      }
    } else if (field === 'envVar') {
      const { name, val, index } = value;
      if (!current.packages) current.packages = [{}];
      if (!current.packages[0].environmentVariables) current.packages[0].environmentVariables = [];
      
      const evs = [...current.packages[0].environmentVariables];
      if (evs[index]) {
        if (typeof evs[index] === 'string') {
          evs[index] = { name: name, value: val };
        } else {
          evs[index] = { ...evs[index], name: name, value: val };
        }
      } else {
        evs[index] = { name, value: val };
      }
      current.packages[0].environmentVariables = evs;

      if (firstMcpServerKey && current.mcpServers?.[firstMcpServerKey]) {
        if (!current.mcpServers[firstMcpServerKey].env) current.mcpServers[firstMcpServerKey].env = {};
        if (name) current.mcpServers[firstMcpServerKey].env[name] = val;
      }
    } else if (field === 'addEnvVar') {
      if (!current.packages) current.packages = [{}];
      if (!current.packages[0].environmentVariables) current.packages[0].environmentVariables = [];
      current.packages[0].environmentVariables.push({ name: '', value: '' });
    } else if (field === 'removeEnvVar') {
      if (!current.packages) current.packages = [{}];
      if (!current.packages[0].environmentVariables) current.packages[0].environmentVariables = [];
      const removed = current.packages[0].environmentVariables[value];
      current.packages[0].environmentVariables = current.packages[0].environmentVariables.filter((_: any, idx: number) => idx !== value);
      if (removed && firstMcpServerKey && current.mcpServers?.[firstMcpServerKey]?.env) {
        const removedKey = typeof removed === 'string' ? removed : removed.name;
        if (removedKey) delete current.mcpServers[firstMcpServerKey].env[removedKey];
      }
    }

    setFormServerJson(JSON.stringify(current, null, 2));
  };

  const handleServerJsonChange = (val: string) => {
    setFormServerJson(val);
    try {
      const data = JSON.parse(val);
      if (data.title && data.title !== formName) {
        setFormName(data.title);
      }
    } catch (e) {}
  };
  
  const [isTesting, setIsTesting] = useState(false);
  const [testResponse, setTestResponse] = useState<any>(null);
  
  const [activeTab, setActiveTab] = useState<'general' | 'request' | 'variables' | 'test'>('general');
  const [testPayload, setTestPayload] = useState('{\n  \n}');
  const [integrationActions, setIntegrationActions] = useState<any[]>([]);
  const [mcpUrl, setMcpUrl] = useState('');

  useEffect(() => {
    const isActPiece = selectedTool && (
      selectedTool.config?.type === 'activepieces_app' || 
      selectedTool.config?.type === 'activepieces' || 
      selectedTool.config?.type === 'integration' ||
      Boolean(selectedTool.config?.integrationName) ||
      isToolIntegration(selectedTool)
    );
    const intName = (selectedTool?.config?.integrationName || selectedTool?.name || '').toLowerCase();
    const isMcpOrNonPiece = intName.includes('mcp') || intName.includes('webhook') || selectedTool?.config?.type === 'mcp' || selectedTool?.config?.type === 'custom_mcp' || (selectedTool as any)?.type === 'mcp';
    if (isActPiece && intName && !isMcpOrNonPiece) {
      fetch(`/api/integrations/${intName}/actions`)
        .then(res => res.json())
        .then(data => {
          if (data.actions) {
            setIntegrationActions(data.actions);
          }
        })
        .catch(console.error);
    } else {
      setIntegrationActions([]);
    }
  }, [selectedTool?.id, selectedTool?.config?.type, selectedTool?.config?.integrationName, selectedTool?.name]);
  const [copiedLink, setCopiedLink] = useState(false);

  const [isMarketplaceOpen, setIsMarketplaceOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All integrations');
  const [searchQuery, setSearchQuery] = useState('');
  
  const [integrationModalOpen, setIntegrationModalOpen] = useState(false);
  const [selectedIntegration, setSelectedIntegration] = useState<string | null>(null);
  const isSavingToolRef = useRef(false);

  const getMergedIntegrations = () => {
    const uninstalledSet = new Set<string>();
    customIntegrations.forEach(ci => {
      const cfg = (ci.mcpConfig as any) || {};
      if (cfg.uninstalled === true) {
        if (ci.name) uninstalledSet.add(ci.name.toLowerCase());
        if (ci.id) uninstalledSet.add(ci.id.toLowerCase());
        if (ci.type) {
          uninstalledSet.add(ci.type.toLowerCase());
          uninstalledSet.add(ci.type.replace('@activepieces/piece-', '').toLowerCase());
        }
      }
    });

    const merged = INTEGRATIONS.filter(m => {
      const nLower = m.name.toLowerCase();
      const tLower = m.type.toLowerCase();
      return !uninstalledSet.has(nLower) && !uninstalledSet.has(tLower);
    });
    
    // Add custom integrations
    customIntegrations.forEach(ci => {
      const cfg = (ci.mcpConfig as any) || {};
      if (cfg.uninstalled === true) return;

      if (!merged.some(m => m.name === ci.name)) {
        const isWebhook = ci.type === 'custom_webhook' || ci.type === 'webhook' || ci.type === 'api' || !!ci.defaultSchema?.api_schema || ci.defaultSchema?.type === 'webhook';
        merged.push({
          id: ci.id,
          name: ci.name,
          description: ci.description,
          category: ci.category,
          type: isWebhook ? 'custom_webhook' : ci.type,
          defaultSchema: ci.defaultSchema,
          mcpConfig: ci.mcpConfig
        });
      }
    });

    // Add curated public tools
    tools.forEach(t => {
      if (t.config?.isPublic) {
        if (!merged.some(m => m.name === t.name)) {
          const isWebhook = isToolWebhook(t);
          merged.push({
            id: `curated-${t.id}`,
            name: t.name,
            description: t.description,
            category: 'Custom',
            type: isWebhook ? 'custom_webhook' : (t.config?.type || 'curated_tool'),
            defaultSchema: (t as any).toolSchema || (t as any).schema,
            originalTool: t
          } as any);
        }
      }
    });

    return merged;
  };

  const mergedIntegrationsList = getMergedIntegrations();
  const availableCategories = ['All integrations', ...Array.from(new Set(mergedIntegrationsList.map(i => i.category).filter(Boolean))).sort()];

  const filteredIntegrations = mergedIntegrationsList.filter(integration => {
    const matchesCategory = selectedCategory === 'All integrations' || integration.category === selectedCategory;
    const matchesSearch = integration.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          integration.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const handleCreateIntegrationTool = async (integrationName: string, credentials: any, vaultSecretId?: string) => {
    if (isSavingToolRef.current) return;
    isSavingToolRef.current = true;
    setIsSavingTool(true);
    try {
      const integration = getMergedIntegrations().find(i => i.name === integrationName);
      
      const sanitizedCredentials = { ...credentials };
      if (integrationName === 'MCP Client Tool' && sanitizedCredentials.bearerToken) {
        delete sanitizedCredentials.bearerToken;
      }

      const isCustomWebhook = integration?.type === 'custom_webhook' || 
                              integration?.type === 'webhook' || 
                              integration?.type === 'api' || 
                              Boolean(integration?.defaultSchema?.api_schema) || 
                              integration?.defaultSchema?.type === 'webhook' ||
                              Boolean((integration as any)?.originalTool?.schema?.api_schema) ||
                              Boolean((integration as any)?.originalTool?.toolSchema?.api_schema);
      
      let name = credentials.customName || integrationName;
      let description = integration?.description || `${integrationName} Tool`;
      let schema = integration?.defaultSchema || { type: 'object', properties: {} };
      let config: any = {};

      if ((integration as any)?.originalTool) {
        const ogTool = (integration as any).originalTool;
        config = {
          ...ogTool.config,
          isPublic: false
        };
        // Explicitly inherit the type and ensure integrationName is stripped for webhooks
        if (ogTool.config?.type) {
           config.type = ogTool.config.type;
        } else {
           config.type = 'custom_webhook';
        }
        if (config.integrationName && (config.integrationName.startsWith('int_tool_') || config.integrationName.startsWith('curated-') || config.integrationName.startsWith('int_') || isCustomWebhook)) {
           delete config.integrationName;
        }
        
        if (vaultSecretId) {
          config.vaultSecretId = vaultSecretId;
        }
        name = credentials.customName || ogTool.name;
        description = ogTool.description;
        schema = ogTool.toolSchema || ogTool.schema || { type: 'object', properties: {} };
      } else if (isCustomWebhook) {
        config = {
          type: 'custom_webhook',
          isDeployed: true,
          ...(vaultSecretId ? { vaultSecretId } : {})
        };
        name = credentials.customName || integration?.name || integrationName;
        description = integration?.description || `${name} Webhook`;
        schema = integration?.defaultSchema || { type: 'object', properties: {} };
      } else {
        config = {
          type: 'activepieces_app',
          integrationName: integration?.id || integration?.type || integrationName,
          credentials: sanitizedCredentials,
          vaultSecretId
        };
      }
      const isCustomMcp = integration?.type === 'custom_mcp' || integrationName === 'MCP Client Tool' || integrationName === 'Custom Connector (MCP)' || integration?.id === 'custom-mcp';
      const isImportServerJson = integration?.type === 'import_server_json' || integrationName === 'Import server.json (MCP)' || integrationName.includes('server.json') || integration?.id === 'import-server-json';

      if (isImportServerJson && credentials.importAllServers && Array.isArray(credentials.serversToImport) && credentials.serversToImport.length > 1) {
        const disallowed = credentials.serversToImport.filter((s: any) => s.isDisallowed || s.command || s.transportType === 'stdio' || !s.url);
        if (disallowed.length > 0) {
          setToolNotification({
            type: 'error',
            title: 'Local Commands Disabled',
            message: `Cannot import servers with local commands (${disallowed.map((s: any) => s.name || s.key).join(', ')}). Only remote HTTP/SSE servers are allowed.`
          });
          return;
        }
        let importedCount = 0;
        for (const srv of credentials.serversToImport) {
          const srvName = (srv.key || srv.name).replace(/[^a-zA-Z0-9_-]/g, '_');
          const srvDesc = `${srv.name || srv.key} MCP Server Tools`;
          const srvConfig = {
            type: 'mcp',
            isDeployed: true,
            mcpConfig: srv.config,
            serverJson: { mcpServers: { [srv.key]: srv.rawConfig } },
            discoveredTools: srv.key === credentials.activeServerKey ? (credentials.discoveredTools || []) : [],
            ...(vaultSecretId ? { vaultSecretId } : {})
          };

          await fetch('/api/tools', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
            },
            body: JSON.stringify({
              name: srvName,
              description: srvDesc,
              schema: { type: 'mcp', properties: {} },
              config: srvConfig
            })
          });
          importedCount++;
        }

        setToolNotification({
          type: 'success',
          title: 'MCP Servers Imported',
          message: `Successfully imported ${importedCount} MCP servers: ${credentials.serversToImport.map((s: any) => s.name || s.key).join(', ')}`
        });
        invalidateToolCache();
        window.dispatchEvent(new CustomEvent('tools-updated'));
        await fetchTools(true);
        setIsMarketplaceOpen(false);
        return;
      }

      if (isCustomMcp) {
        const normConfig = normalizeMcpConfig({
          url: credentials.url,
          transportType: credentials.transportType || 'sse',
          bearerToken: credentials.bearerToken
        });
        const disCheck = checkDisallowedMcpServer(normConfig);
        if (disCheck.disallowed) {
          setToolNotification({
            type: 'error',
            title: 'Local Commands Disabled',
            message: disCheck.reason || 'Local command execution is disabled for security. Only remote MCP servers (HTTP / SSE) are allowed.'
          });
          return;
        }
        config.type = 'mcp';
        config.isDeployed = true;
        config.mcpConfig = normConfig;
        if (vaultSecretId) {
          config.vaultSecretId = vaultSecretId;
        }
        config.serverJson = buildMcpServerJson(credentials.customName || 'MCP Client Tool', normConfig);
        if (Array.isArray(credentials.discoveredTools) && credentials.discoveredTools.length > 0) {
          config.discoveredTools = credentials.discoveredTools;
        }
        schema = { type: 'mcp', properties: {} };
      } else if (isImportServerJson) {
        config.type = 'mcp';
        config.isDeployed = true;
        if (vaultSecretId) {
          config.vaultSecretId = vaultSecretId;
        }
        try {
          const normConfig = normalizeMcpConfig(credentials.serverJson, credentials.activeServerKey);
          const disCheck = checkDisallowedMcpServer(normConfig);
          if (disCheck.disallowed) {
            setToolNotification({
              type: 'error',
              title: 'Local Commands Disabled',
              message: disCheck.reason || 'Local command execution is disabled for security. Only remote MCP servers (HTTP / SSE) are allowed.'
            });
            return;
          }
          config.mcpConfig = normConfig;
          const parsedServerJson = typeof credentials.serverJson === 'string' ? JSON.parse(credentials.serverJson) : credentials.serverJson;
          config.serverJson = parsedServerJson;
          if (credentials.activeServerKey) {
            config.activeServerKey = credentials.activeServerKey;
          }
          if (Array.isArray(credentials.discoveredTools) && credentials.discoveredTools.length > 0) {
            config.discoveredTools = credentials.discoveredTools;
          }
          schema = { type: 'mcp', properties: {} };
        } catch(e: any) {
          console.error("Failed to parse server.json", e);
          setToolNotification({
            type: 'error',
            title: 'Invalid server.json',
            message: e?.message || 'Invalid server.json format'
          });
          return;
        }
      } else if (integration?.type === 'mcp' && integration.mcpConfig) {
        config.type = 'mcp';
        config.isDeployed = true;
        config.mcpConfig = integration.mcpConfig;
        if (Array.isArray(credentials.discoveredTools) && credentials.discoveredTools.length > 0) {
          config.discoveredTools = credentials.discoveredTools;
        }
        schema = { type: 'mcp', properties: {} };
      }
      
      if (isImportServerJson) {
         let serverFields: any = null;
         try {
           serverFields = extractMcpFormFields(credentials.serverJson);
         } catch(e) {}
         const candidateName = credentials.customName || credentials.activeServerKey || serverFields?.title || integrationName;
         name = candidateName.replace(/[^a-zA-Z0-9_-]/g, '_');
         if (!description || description.includes('Import server.json') || description === `${integrationName} Tool`) {
           description = `${credentials.activeServerKey || serverFields?.title || candidateName} MCP Server Tools`;
         }
      } else if (isCustomMcp) {
         if (credentials.customName) {
            name = credentials.customName.replace(/[^a-zA-Z0-9]/g, '_');
         } else {
            try {
               name = new URL(credentials.url).hostname.replace(/[^a-zA-Z0-9]/g, '_') + '_mcp';
            } catch(e) {
               name = 'custom_mcp_server';
            }
         }
      }
      
      await fetch('/api/tools', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          name,
          description,
          schema: schema,
          config
        })
      });

      invalidateToolCache();
      window.dispatchEvent(new CustomEvent('tools-updated'));
      await fetchTools(true);
      setIsMarketplaceOpen(false);
    } catch (error) {
      console.error('Error creating integration tool:', error);
    } finally {
      isSavingToolRef.current = false;
      setIsSavingTool(false);
    }
  };

  const handleCopyLink = () => {
    if (selectedTool) {
      const link = `${window.location.origin}/api/tools/${selectedTool.id}/execute`;
      navigator.clipboard.writeText(link);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const getParsedSchema = () => {
    try {
      return JSON.parse(formSchema);
    } catch {
      return {};
    }
  };

  const scanDynamicVariables = (schemaObj: any): Record<string, any> => {
    const vars = new Set<string>();
    
    const extractFromText = (text: any) => {
      if (typeof text !== 'string') return;
      // Strictly extract ONLY {{variable_name}} syntax - never single braces {var} or internal keys
      const matches = [...text.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)].map(m => m[1]?.trim()).filter(Boolean);
      for (const ph of matches) {
        if (ph && !ph.startsWith('_') && ph.toLowerCase() !== 'id' && !ph.toLowerCase().includes('lastpoll')) {
          vars.add(ph);
        }
      }
    };

    if (!schemaObj) return {};

    const apiSchema = schemaObj.api_schema;
    if (apiSchema) {
      // 1. Scan URL
      extractFromText(apiSchema.url);

      // 2. Scan request headers
      if (Array.isArray(apiSchema.request_headers)) {
        for (const h of apiSchema.request_headers) {
          if (h) {
            extractFromText(h.key);
            extractFromText(h.value);
          }
        }
      }

      // 3. Scan query parameters
      if (Array.isArray(apiSchema.query_params_schema)) {
        for (const p of apiSchema.query_params_schema) {
          if (p) {
            extractFromText(p.key || p.name);
            extractFromText(p.value);
          }
        }
      }

      // 4. Scan auth
      if (apiSchema.auth) {
        extractFromText(apiSchema.auth.token);
        extractFromText(apiSchema.auth.key);
        extractFromText(apiSchema.auth.value);
        extractFromText(apiSchema.auth.username);
        extractFromText(apiSchema.auth.password);
      }

      // 5. Scan request body (raw body, graphql, form-urlencoded)
      if (apiSchema.raw_body) {
        extractFromText(apiSchema.raw_body);
      }
      if (apiSchema.graphql_query) {
        extractFromText(apiSchema.graphql_query);
      }
      if (typeof apiSchema.graphql_variables === 'string') {
        extractFromText(apiSchema.graphql_variables);
      }

      // 6. Scan request body schema
      const bodySchema = apiSchema.request_body_schema;
      if (bodySchema) {
        if (Array.isArray(bodySchema)) {
          for (const p of bodySchema) {
            if (p) {
              extractFromText(p.key || p.name);
              extractFromText(p.value);
            }
          }
        } else if (typeof bodySchema === 'object') {
          const props = bodySchema.properties;
          if (Array.isArray(props)) {
            for (const p of props) {
              if (p) {
                extractFromText(p.value || p.constant_value);
                if (typeof p.dynamic_variable === 'string') {
                  extractFromText(p.dynamic_variable);
                }
              }
            }
          }
        }
      }

      // 7. Scan path parameters
      if (Array.isArray(apiSchema.path_params_schema)) {
        for (const p of apiSchema.path_params_schema) {
          if (p) {
            extractFromText(p.name || p.key);
            extractFromText(p.value);
          }
        }
      }
    }

    // Get current existing placeholders to preserve their values
    const existingPlaceholders = schemaObj.dynamic_variables?.dynamic_variable_placeholders || {};
    
    const placeholders: Record<string, any> = {};
    for (const v of vars) {
      if (v.trim().toLowerCase() === 'id' || v.startsWith('_') || v.toLowerCase().includes('lastpoll')) continue;
      const globalVar = variables.find(gv => gv.key.toLowerCase() === v.toLowerCase());
      const existing = existingPlaceholders[v] || {};
      const val = globalVar ? globalVar.value : (existing.value !== undefined ? existing.value : "");
      const desc = globalVar?.description || (existing.description !== undefined ? existing.description : "");
      const type = globalVar?.type || existing.type || "string_literal";
      const options = globalVar?.options || existing.options || (type === 'enum' ? existing.enum : undefined) || [];
      placeholders[v] = {
        type: type === 'enum' ? 'enum' : type === 'number' || type === 'int' ? 'number' : type === 'boolean' || type === 'bool' ? 'boolean' : 'string_literal',
        value: val,
        ...(desc ? { description: desc } : {}),
        ...(options && options.length > 0 ? { options } : {})
      };
    }

    return placeholders;
  };

  const updateApiSchema = (key: string, value: any) => {
    try {
      const obj = JSON.parse(formSchema);
      if (!obj.api_schema) obj.api_schema = {};
      obj.api_schema[key] = value;

      // Update placeholders inside local schema object
      const placeholders = scanDynamicVariables(obj);
      if (Object.keys(placeholders).length > 0) {
        obj.dynamic_variables = {
          dynamic_variable_placeholders: placeholders
        };
      } else {
        delete obj.dynamic_variables;
      }

      setFormSchema(JSON.stringify(obj, null, 2));
    } catch (e) {
      // ignore
    }
  };

  // Sync placeholders in schema on tab change
  useEffect(() => {
    if (!formSchema) return;
    try {
      const obj = JSON.parse(formSchema);
      const placeholders = scanDynamicVariables(obj);
      const currentPlaceholders = obj.dynamic_variables?.dynamic_variable_placeholders || {};
      const currentKeys = Object.keys(currentPlaceholders).sort().join(',');
      const scannedKeys = Object.keys(placeholders).sort().join(',');

      if (currentKeys !== scannedKeys) {
        if (Object.keys(placeholders).length > 0) {
          obj.dynamic_variables = {
            dynamic_variable_placeholders: placeholders
          };
        } else {
          delete obj.dynamic_variables;
        }
        setFormSchema(JSON.stringify(obj, null, 2));
      }
    } catch (e) {}
  }, [activeTab]);

  const headers = getParsedSchema()?.api_schema?.request_headers || [];
  const queryParams = getParsedSchema()?.api_schema?.query_params_schema || [];
  const requestBodyParams = getParsedSchema()?.api_schema?.request_body_schema || [];

  const getObjectKeys = (obj: any, prefix = ''): string[] => {
    if (!obj || typeof obj !== 'object') return [];
    let keys: string[] = [];
    for (const k in obj) {
      const currentKey = prefix ? `${prefix}.${k}` : k;
      keys.push(currentKey);
      if (typeof obj[k] === 'object' && obj[k] !== null && !Array.isArray(obj[k])) {
        keys.push(...getObjectKeys(obj[k], currentKey));
      }
    }
    return keys;
  };

  const addHeader = () => {
    const newHeaders = [...headers, { name: '', valueType: 'manual', value: '' }];
    updateApiSchema('request_headers', newHeaders);
  };

  const updateHeader = (index: number, key: string, val: string) => {
    const newHeaders = [...headers];
    newHeaders[index] = { ...newHeaders[index], [key]: val };
    updateApiSchema('request_headers', newHeaders);
  };

  const removeHeader = (index: number) => {
    const newHeaders = headers.filter((_: any, i: number) => i !== index);
    updateApiSchema('request_headers', newHeaders);
  };

  const addQueryParam = () => {
    const newParams = [...queryParams, { name: '', valueType: 'manual', value: '' }];
    updateApiSchema('query_params_schema', newParams);
  };

  const updateQueryParam = (index: number, key: string, val: string) => {
    const newParams = [...queryParams];
    newParams[index] = { ...newParams[index], [key]: val };
    updateApiSchema('query_params_schema', newParams);
  };

  const removeQueryParam = (index: number) => {
    const newParams = queryParams.filter((_: any, i: number) => i !== index);
    updateApiSchema('query_params_schema', newParams);
  };

  const addRequestBodyParam = () => {
    // Note: If request_body_schema is not an array yet, make it one
    const current = Array.isArray(requestBodyParams) ? requestBodyParams : [];
    const newParams = [...current, { name: '', valueType: 'manual', value: '' }];
    updateApiSchema('request_body_schema', newParams);
  };

  const updateRequestBodyParam = (index: number, key: string, val: string) => {
    const newParams = [...(Array.isArray(requestBodyParams) ? requestBodyParams : [])];
    newParams[index] = { ...newParams[index], [key]: val };
    updateApiSchema('request_body_schema', newParams);
  };

  const removeRequestBodyParam = (index: number) => {
    const newParams = (Array.isArray(requestBodyParams) ? requestBodyParams : []).filter((_: any, i: number) => i !== index);
    updateApiSchema('request_body_schema', newParams);
  };
  
  // Sync, prune, and keep global variables and schemas perfectly in sync
  // Sync global variables from saved registered tools in the database
  useEffect(() => {
    if (!tools || tools.length === 0) return;
    const syncSavedToolVariables = async () => {
      for (const tool of tools) {
        if (!tool.schema) continue;
        const placeholders = tool.schema.dynamic_variables?.dynamic_variable_placeholders || scanDynamicVariables(tool.schema);
        for (const [key, ph] of Object.entries(placeholders)) {
          const cleanKey = key.trim();
          if (!cleanKey || cleanKey.length < 2 || cleanKey.toLowerCase() === 'id' || cleanKey.startsWith('_')) continue;
          const existing = variables.find(v => v.key.toLowerCase() === cleanKey.toLowerCase());
          if (!existing) {
            const defaultValue = (ph as any)?.value || '';
            await upsertVariable(cleanKey, defaultValue, true);
          }
        }
      }
    };
    syncSavedToolVariables();
  }, [tools, variables, upsertVariable]);

  // Sync global variables back into active formSchema to keep them perfectly in sync
  useEffect(() => {
    if (!formSchema) return;
    try {
      const obj = JSON.parse(formSchema);
      const placeholders = obj.dynamic_variables?.dynamic_variable_placeholders;
      if (!placeholders) return;

      let hasChanges = false;
      const scannedKeys = scanDynamicVariables(obj); // Get what is ACTUALLY in the url, headers, body etc right now!

      // 1. Remove any placeholder in dynamic_variable_placeholders that is no longer scanned/extracted
      for (const key of Object.keys(placeholders)) {
        if (!scannedKeys[key]) {
          delete placeholders[key];
          hasChanges = true;
        }
      }

      // 2. Sync values from global variables
      for (const [key, placeholder] of Object.entries(placeholders)) {
        const globalVar = variables.find(v => v.key.toLowerCase() === key.toLowerCase());
        if (globalVar && (placeholder as any).value !== globalVar.value) {
          (placeholders[key] as any).value = globalVar.value;
          hasChanges = true;
        }
      }

      if (Object.keys(placeholders).length === 0) {
        if (obj.dynamic_variables) {
          delete obj.dynamic_variables;
          hasChanges = true;
        }
      }

      if (hasChanges) {
        setFormSchema(JSON.stringify(obj, null, 2));
      }
    } catch (err) {
      // ignore parsing errors while editing
    }
  }, [variables, formSchema]);

  const onStartTestToolRef = useRef(onStartTestTool);
  useEffect(() => {
    onStartTestToolRef.current = onStartTestTool;
  }, [onStartTestTool]);

  // Sync live tool changes (schema, name, description) back to test execution panel in real time!
  useEffect(() => {
    if (selectedTool && activeTestingToolId === selectedTool.id) {
      let parsedSchema = selectedTool.schema;
      try {
        parsedSchema = JSON.parse(formSchema);
      } catch (e) {
        // Keep the old schema while editing invalid JSON
      }
      
      const liveTool = {
        ...selectedTool,
        name: formName,
        description: formDescription,
        schema: parsedSchema,
        config: {
          ...selectedTool.config,
          vaultSecretId: formVaultSecretId,
          pinnedResponse,
          testPayload
        }
      };
      
      onStartTestToolRef.current(liveTool);
    }
  }, [formSchema, formName, formDescription, formVaultSecretId, pinnedResponse, testPayload, selectedTool, activeTestingToolId]);

  const fetchTools = async (forceRefresh = false) => {
    try {
      const headers = { 'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` };
      if (forceRefresh) {
        invalidateToolCache();
      }
      const data = await fetchToolsCached('/api/tools', headers, forceRefresh);
      if (Array.isArray(data)) {
        setTools(data);
      } else {
        setTools([]);
      }
    } catch (error) {
      console.error('Error fetching tools:', error);
      setTools([]);
    }
  };

  const handleDeleteTool = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      removeCachedTool(id);
      await fetch(`/api/tools/${id}`, { 
        method: 'DELETE',
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      if (selectedTool?.id === id) {
        setIsEditing(false);
        setSelectedTool(null);
      }
      invalidateToolCache();
      window.dispatchEvent(new CustomEvent('tools-updated'));
      await fetchTools(true);
    } catch (error) {
      console.error(error);
    }
  };

  const fetchVaultSecrets = async () => {
    try {
      const res = await fetch('/api/vault', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setVaultSecrets(data.filter((s: VaultSecret) => s.status === 'ACTIVE' || s.status === 'REVOKED'));
      } else {
        setVaultSecrets([]);
      }
    } catch (error) {
      console.error(error);
      setVaultSecrets([]);
    }
  };

  const fetchCustomIntegrations = async () => {
    try {
      const res = await fetch('/api/integrations-apps?includeUninstalled=true', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCustomIntegrations(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchTools(true);
    fetchVaultSecrets();
    fetchCustomIntegrations();

    const handleToolsUpdated = (e: any) => {
      fetchTools(false);
      if (e.detail?.toolId && e.detail?.updatedSchema) {
        if (selectedTool && selectedTool.id === e.detail.toolId) {
          setFormSchema(JSON.stringify(e.detail.updatedSchema, null, 2));
          setSelectedTool({ ...selectedTool, schema: e.detail.updatedSchema });
        }
      }
    };
    window.addEventListener('tools-updated', handleToolsUpdated);
    return () => {
      window.removeEventListener('tools-updated', handleToolsUpdated);
    };
  }, [selectedTool]);

  const handleCreateNew = () => {
    const newWebhookTool = {
      id: '',
      name: 'custom_http_webhook',
      description: 'Send custom HTTP webhook requests with rich headers, query params, auth, and payloads.',
      schema: {
        type: "object",
        properties: {},
        api_schema: {
          url: "https://api.example.com/v1/webhook",
          method: "POST",
          query_params_schema: [],
          request_body_schema: [],
          request_headers: [
            { name: "Content-Type", value: "application/json", enabled: true },
            { name: "Accept", value: "application/json", enabled: true }
          ],
          content_type: "application/json",
          body_type: "raw",
          raw_body: JSON.stringify({
            event: "webhook_event",
            status: "active",
            timestamp: new Date().toISOString()
          }, null, 2)
        }
      },
      config: {
        type: 'custom_webhook'
      }
    };
    setSelectedTool(newWebhookTool as any);
    setFormName(newWebhookTool.name);
    setFormDescription(newWebhookTool.description);
    setFormSchema(JSON.stringify(newWebhookTool.schema, null, 2));
    setFormVaultSecretId('');
    setPinnedResponse(null);
    setTestPayload('{\n  \n}');
    setIsEditing(true);
    setActiveTab('general');
    setTestResponse(null);
  };

  const handleSavePostmanTool = async (toolData: {
    name: string;
    description: string;
    schema: any;
    config: any;
  }) => {
    if (isSavingToolRef.current) return;
    isSavingToolRef.current = true;
    setIsSavingTool(true);
    try {
      // Scan and sync dynamic variables upon explicit tool save
      if (toolData.schema) {
        const placeholders = toolData.schema.dynamic_variables?.dynamic_variable_placeholders || scanDynamicVariables(toolData.schema);
        if (Object.keys(placeholders).length > 0) {
          toolData.schema.dynamic_variables = {
            dynamic_variable_placeholders: placeholders
          };
          for (const [k, ph] of Object.entries(placeholders)) {
            if (k.length > 1 && !k.startsWith('_')) {
              const phType = (ph as any)?.type === 'enum' ? 'enum' : ((ph as any)?.type === 'number' || (ph as any)?.type === 'int') ? 'number' : (ph as any)?.type === 'boolean' ? 'boolean' : 'string';
              upsertVariable(k, (ph as any)?.value || '', false, (ph as any)?.description || undefined, phType as any, (ph as any)?.options);
            }
          }
        }
      }

      const payload = {
        name: toolData.name,
        description: toolData.description,
        schema: toolData.schema,
        config: {
          type: 'custom_webhook',
          ...toolData.config
        }
      };

      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
      if (selectedTool && selectedTool.id) {
        await fetch(`/api/tools/${selectedTool.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        });
      } else {
        await fetch('/api/tools', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        });
      }

      setIsEditing(false);
      setTestResponse(null);
      invalidateToolCache();
      window.dispatchEvent(new CustomEvent('tools-updated'));
      await fetchTools(true);
    } catch (error) {
      console.error('Error saving webhook tool:', error);
    } finally {
      isSavingToolRef.current = false;
      setIsSavingTool(false);
    }
  };

  const handleSelectTool = (tool: Tool) => {
    setSelectedTool(tool);
    setFormName(tool.name);
    setFormDescription(tool.description);
    
    let schemaObj = { ...tool.schema };
    const isWebhook = tool.config?.type === 'webhook' || tool.config?.type === 'custom_webhook';
    if (isWebhook && !schemaObj.api_schema) {
       schemaObj.api_schema = {
         url: tool.config?.url || "",
         method: tool.config?.method || "GET",
         path_params_schema: [],
         query_params_schema: [],
         request_body_schema: [],
         request_headers: [],
         content_type: "application/json"
       };
    }
    
    setFormSchema(JSON.stringify(schemaObj, null, 2));
    setFormVaultSecretId((tool as any).config?.vaultSecretId || '');
    setPinnedResponse((tool as any).config?.pinnedResponse || null);
    setTestPayload((tool as any).config?.testPayload || '{\n  \n}');
    
    const serverJson = getToolServerJson(tool);
    setFormServerJson(JSON.stringify(serverJson, null, 2));

    setIsEditing(true);
    setActiveTab('general');
    setTestResponse(null);
  };

  const handleToggleIntegrationAction = async (actionName: string) => {
    if (!selectedTool) return;
    const currentEnabled = selectedTool.config?.enabledTools || [];
    const newEnabled = currentEnabled.includes(actionName)
      ? currentEnabled.filter((a: string) => a !== actionName)
      : [...currentEnabled, actionName];

    const updatedTool = {
      ...selectedTool,
      config: {
        ...selectedTool.config,
        enabledTools: newEnabled
      }
    };
    setSelectedTool(updatedTool);
    setTools(tools.map(t => t.id === selectedTool.id ? updatedTool : t));

    try {
      await fetch(`/api/tools/${selectedTool.id}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          name: updatedTool.name,
          description: updatedTool.description,
          schema: updatedTool.schema,
          config: updatedTool.config
        })
      });
    } catch (e) {
      console.error('Failed to update integration actions', e);
    }
  };

  const handleSwitchIntegrationCredential = async (newSecretId: string) => {
    if (!selectedTool) return;
    const newSecret = vaultSecrets.find(s => s.id === newSecretId);
    const updatedTool = {
      ...selectedTool,
      config: {
        ...selectedTool.config,
        vaultSecretId: newSecretId,
        credentials: newSecret?.secretValue ? {
          ...(selectedTool.config?.credentials || {}),
          token: newSecret.secretValue,
          access_token: newSecret.secretValue
        } : (selectedTool.config?.credentials || {})
      }
    };
    setSelectedTool(updatedTool);
    setTools(tools.map(t => t.id === selectedTool.id ? updatedTool : t));

    try {
      await fetch(`/api/tools/${selectedTool.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          name: updatedTool.name,
          description: updatedTool.description,
          schema: updatedTool.schema,
          config: updatedTool.config
        })
      });
      setToolNotification({
        type: 'success',
        title: 'Credential Linked',
        message: newSecret ? `Integration is now linked to "${cleanSecretServiceName(newSecret.service)}".` : 'Credential unlinked.'
      });
    } catch (e: any) {
      setToolNotification({
        type: 'error',
        title: 'Failed to Link Credential',
        message: e.message || 'Could not update tool with selected credential.'
      });
    }
  };

  const handleReauthenticateIntegration = async () => {
    if (!selectedTool) return;
    const intName = (selectedTool.config?.integrationName || selectedTool.name || '').toLowerCase();
    const isGoogle = intName.includes('google') || intName.includes('gmail') || intName.includes('sheet') || 
                     intName.includes('drive') || intName.includes('calendar') || intName.includes('doc') || 
                     intName.includes('task') || intName.includes('contact');

    if (isGoogle) {
      setIsReauthenticating(true);
      try {
        const scopes = getGoogleScopesForService(intName);
        const res = await googleSignIn({ 
          scopes, 
          forceConsent: false,
          service: `bearer_auth:${selectedTool.config?.integrationName || selectedTool.name}`
        });
        if (!res?.accessToken) {
          setToolNotification({
            type: 'warning',
            title: 'Authentication Cancelled',
            message: 'No access token was obtained. Click Re-authenticate to try again.'
          });
          setIsReauthenticating(false);
          return;
        }

        // 1. Update or create the vault secret
        let secretId = selectedTool.config?.vaultSecretId || (selectedTool as any)?.vaultSecretId;
        if (secretId) {
          await fetch(`/api/vault/${secretId}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
            },
            body: JSON.stringify({
              secretValue: res.accessToken,
              status: 'ACTIVE'
            })
          });
        } else {
          const createRes = await fetch('/api/vault', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
            },
            body: JSON.stringify({
              service: `${selectedTool.config?.integrationName || selectedTool.name} account`,
              secretValue: res.accessToken
            })
          });
          const created = await createRes.json();
          if (created?.id) secretId = created.id;
        }

        // 2. Update tool in DB & state
        const updatedTool = {
          ...selectedTool,
          config: {
            ...selectedTool.config,
            vaultSecretId: secretId,
            credentials: {
              ...(selectedTool.config?.credentials || {}),
              token: res.accessToken,
              access_token: res.accessToken
            }
          }
        };
        setSelectedTool(updatedTool);
        setTools(tools.map(t => t.id === selectedTool.id ? updatedTool : t));

        await fetch(`/api/tools/${selectedTool.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify({
            name: updatedTool.name,
            description: updatedTool.description,
            schema: updatedTool.schema,
            config: updatedTool.config
          })
        });

        // 3. Refresh vault secrets in memory
        await fetchVaultSecrets();

        setToolNotification({
          type: 'success',
          title: 'Re-authenticated Successfully',
          message: 'Google access token has been refreshed and is now Active. Your tool will now use fresh credentials!'
        });
      } catch (err: any) {
        console.error('Re-auth error:', err);
        if (err?.requiresGoogleSetup || err?.message?.includes('not configured in your Vault') || err?.message?.includes('GOOGLE_CLIENT_ID')) {
          setShowGoogleModal(true);
        } else if (err?.code === 'auth/popup-closed-by-user' || err?.message?.includes('popup-closed-by-user')) {
          setToolNotification({
            type: 'warning',
            title: 'Authentication Window Closed',
            message: 'The Google authentication popup was closed before completing. Click Re-authenticate to try again.',
            action: {
              label: 'Try Again',
              onClick: () => handleReauthenticateIntegration()
            }
          });
        } else if (err?.code === 'auth/popup-blocked' || err?.message?.includes('popup-blocked')) {
          setToolNotification({
            type: 'error',
            title: 'Popup Blocked',
            message: 'Your browser blocked the sign-in popup. Please allow popups for this site and click Re-authenticate.'
          });
        } else if (err?.code === 'auth/invalid-credential' || err?.message?.includes('client secret is invalid')) {
          setToolNotification({
            type: 'error',
            title: 'Google Client Secret Mismatch',
            message: 'Firebase Console has an invalid Web Client Secret. Click Configure Google Credentials to update your Vault.'
          });
        } else {
          setToolNotification({
            type: 'error',
            title: 'Re-authentication Failed',
            message: err?.message || 'An error occurred while authenticating with Google.'
          });
        }
      } finally {
        setIsReauthenticating(false);
      }
    } else {
      const toolType = selectedTool.config?.type;
      const integrationName = selectedTool.config?.integrationName || (toolType !== 'mcp' && toolType !== 'webhook' ? selectedTool.name : '') || selectedTool.name;
      
      // If this is an Activepieces / third-party integration, open the proper Integration modal
      if (toolType === 'activepieces_app' || toolType === 'integration' || (selectedTool.config?.integrationName)) {
        setSelectedIntegration(integrationName);
        setIntegrationModalOpen(true);
      } else {
        setManualApiKey('');
        setShowApiKeyModal(true);
      }
    }
  };

  const handleSaveManualApiKey = async () => {
    if (!selectedTool || !manualApiKey.trim()) return;
    try {
      let secretId = selectedTool.config?.vaultSecretId || (selectedTool as any)?.vaultSecretId;
      if (secretId) {
        await fetch(`/api/vault/${secretId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify({
            secretValue: manualApiKey.trim(),
            status: 'ACTIVE'
          })
        });
      } else {
        const createRes = await fetch('/api/vault', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify({
            service: `${selectedTool.config?.integrationName || selectedTool.name} key`,
            secretValue: manualApiKey.trim()
          })
        });
        const created = await createRes.json();
        if (created?.id) secretId = created.id;
      }

      const updatedTool = {
        ...selectedTool,
        config: {
          ...selectedTool.config,
          vaultSecretId: secretId,
          credentials: {
            ...(selectedTool.config?.credentials || {}),
            apiKey: manualApiKey.trim(),
            token: manualApiKey.trim(),
            access_token: manualApiKey.trim()
          }
        }
      };
      setSelectedTool(updatedTool);
      setTools(tools.map(t => t.id === selectedTool.id ? updatedTool : t));

      await fetch(`/api/tools/${selectedTool.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          name: updatedTool.name,
          description: updatedTool.description,
          schema: updatedTool.schema,
          config: updatedTool.config
        })
      });

      await fetchVaultSecrets();
      setShowApiKeyModal(false);
      setToolNotification({
        type: 'success',
        title: 'Credential Saved',
        message: 'Credential updated and set to Active.'
      });
    } catch (e: any) {
      setToolNotification({
        type: 'error',
        title: 'Failed to Save Credential',
        message: e.message || 'Could not save credential.'
      });
    }
  };

  const handleSave = async () => {
    if (isSavingToolRef.current) return;
    isSavingToolRef.current = true;
    setIsSavingTool(true);
    try {
      let schemaObj: any = {};
      try {
        schemaObj = JSON.parse(formSchema);
      } catch (e) {
        alert('Invalid JSON schema');
        return;
      }

      // Automatically scan and sync dynamic variables in the schema upon save
      const placeholders = schemaObj.dynamic_variables?.dynamic_variable_placeholders || scanDynamicVariables(schemaObj);
      if (Object.keys(placeholders).length > 0) {
        schemaObj.dynamic_variables = {
          dynamic_variable_placeholders: placeholders
        };
        for (const [k, ph] of Object.entries(placeholders)) {
          if (k.length > 1 && !k.startsWith('_')) {
            const phType = (ph as any)?.type === 'enum' ? 'enum' : ((ph as any)?.type === 'number' || (ph as any)?.type === 'int') ? 'number' : (ph as any)?.type === 'boolean' ? 'boolean' : 'string';
            upsertVariable(k, (ph as any)?.value || '', false, (ph as any)?.description || undefined, phType as any, (ph as any)?.options);
          }
        }
      } else {
        delete schemaObj.dynamic_variables;
      }

      let mcpConfig: any = null;
      let serverJsonObj: any = null;
      if (selectedTool?.config?.type === 'mcp' || schemaObj.type === 'mcp') {
        try {
          serverJsonObj = JSON.parse(formServerJson);
          mcpConfig = normalizeMcpConfig(serverJsonObj);
        } catch (e) {
          alert('Invalid server.json format on right panel');
          return;
        }
      }

      const payload = {
        name: formName,
        description: formDescription,
        schema: schemaObj,
        config: {
          type: selectedTool?.config?.type || (schemaObj.type === 'mcp' ? 'mcp' : 'custom_webhook'),
          ...(selectedTool?.config || {}),
          isDeployed: true,
          vaultSecretId: formVaultSecretId,
          pinnedResponse,
          testPayload,
          ...(selectedTool?.config?.type === 'mcp' || schemaObj.type === 'mcp' ? { mcpConfig, serverJson: serverJsonObj } : {})
        }
      };

      if (selectedTool) {
        await fetch(`/api/tools/${selectedTool.id}`, {
          method: 'PUT',
          headers: { 
            'Content-Type': 'application/json',
             'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify(payload)
        });
      } else {
        await fetch('/api/tools', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
             'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify(payload)
        });
      }
      
      setIsEditing(false);
      setTestResponse(null);
      invalidateToolCache();
      window.dispatchEvent(new CustomEvent('tools-updated'));
      await fetchTools(true);
    } catch (error) {
      console.error('Error saving tool:', error);
    } finally {
      isSavingToolRef.current = false;
      setIsSavingTool(false);
    }
  };

  const handleTest = async () => {
    setIsTesting(true);
    setTestResponse(null);
    try {
      let schemaObj = JSON.parse(formSchema);
      const placeholders = scanDynamicVariables(schemaObj);
      if (Object.keys(placeholders).length > 0) {
        schemaObj.dynamic_variables = {
          dynamic_variable_placeholders: placeholders
        };
      } else {
        delete schemaObj.dynamic_variables;
      }

      const dynamicVariablesObj = variables.reduce((acc, v) => ({ ...acc, [v.key]: v.value }), {});
      if (schemaObj.dynamic_variables?.dynamic_variable_placeholders) {
        for (const [k, v] of Object.entries(schemaObj.dynamic_variables.dynamic_variable_placeholders)) {
          if (!dynamicVariablesObj[k] && (v as any)?.value) {
            dynamicVariablesObj[k] = (v as any).value;
          }
        }
      }

      let mcpConfig: any = null;
      let serverJsonObj: any = null;
      if (selectedTool?.config?.type === 'mcp' || schemaObj.type === 'mcp' || selectedTool?.config?.mcpConfig) {
        try {
          serverJsonObj = JSON.parse(formServerJson);
          mcpConfig = normalizeMcpConfig(serverJsonObj);
        } catch (e) {
          // ignore or alert
        }
      }

      const payload = {
        name: formName,
        toolSchema: schemaObj,
        vaultSecretId: formVaultSecretId,
        testBody: undefined,
        dynamicVariables: dynamicVariablesObj,
        config: selectedTool?.config?.type === 'mcp' 
          ? { ...(selectedTool?.config || {}), mcpConfig, serverJson: serverJsonObj } 
          : selectedTool?.config
      };
      const res = await fetch('/api/tools/test', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      setTestResponse(data);
    } catch (error) {
      setTestResponse({ error: 'Failed to test tool.' });
    } finally {
      setIsTesting(false);
    }
  };

  if (isEditing && isToolWebhook(selectedTool)) {
    return (
      <div className="w-full h-full flex-1 flex flex-col min-h-0 overflow-hidden bg-[#10121A]">
        <PostmanHttpEditor
          initialTool={selectedTool}
          vaultSecrets={vaultSecrets}
          onSave={handleSavePostmanTool}
          onClose={() => {
            setIsEditing(false);
            setTestResponse(null);
          }}
          onPinResponse={(resp) => {
            setPinnedResponse(resp);
          }}
        />

        {/* Toast Notification for Re-auth & Credential updates */}
        {toolNotification && (
          <div className="fixed top-6 right-6 z-50 max-w-md w-full animate-in fade-in slide-in-from-top-4 duration-200">
            <div className={`p-4 rounded-2xl shadow-xl border flex items-start gap-3 backdrop-blur-md ${
              toolNotification.type === 'warning' 
                ? 'bg-amber-50/95 border-amber-300 text-amber-950 shadow-amber-500/10'
                : toolNotification.type === 'error'
                ? 'bg-rose-50/95 border-rose-300 text-rose-950 shadow-rose-500/10'
                : toolNotification.type === 'success'
                ? 'bg-emerald-50/95 border-emerald-300 text-emerald-950 shadow-emerald-500/10'
                : 'bg-blue-50/95 border-blue-300 text-blue-950 shadow-blue-500/10'
            }`}>
              <div className="mt-0.5 shrink-0">
                {toolNotification.type === 'warning' && <AlertTriangle className="w-5 h-5 text-amber-600" />}
                {toolNotification.type === 'error' && <AlertCircle className="w-5 h-5 text-rose-600" />}
                {toolNotification.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
                {toolNotification.type === 'info' && <Info className="w-5 h-5 text-blue-600" />}
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-xs font-bold uppercase tracking-wider mb-1">{toolNotification.title}</h4>
                <p className="text-xs opacity-90 leading-relaxed">{toolNotification.message}</p>
                {toolNotification.action && (
                  <button 
                    onClick={toolNotification.action.onClick}
                    className="mt-2 text-xs font-bold underline hover:opacity-80 transition-opacity flex items-center gap-1"
                  >
                    {toolNotification.action.label} <ArrowRight className="w-3 h-3 inline" />
                  </button>
                )}
              </div>
              <button 
                onClick={() => setToolNotification(null)}
                className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-black/5 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Manual API Key / Credential Re-authentication Modal */}
        {showApiKeyModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-slate-900 text-base">Re-authenticate Integration</h3>
                </div>
                <button 
                  onClick={() => setShowApiKeyModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                Enter or update the API Key / Bearer Token for <strong>{selectedTool?.config?.integrationName || selectedTool?.name}</strong>. This credential will be stored in your encrypted Vault and marked Active.
              </p>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700">API Key / Secret Token</label>
                <div className="relative">
                  <input
                    type={showManualKey ? 'text' : 'password'}
                    value={manualApiKey}
                    onChange={(e) => setManualApiKey(e.target.value)}
                    placeholder="e.g. sk_live_... or token"
                    className="w-full pl-3 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowManualKey(!showManualKey)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  >
                    {showManualKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {selectedTool?.config?.integrationName && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowApiKeyModal(false);
                      setSelectedIntegration(selectedTool.config?.integrationName || selectedTool.name);
                      setIntegrationModalOpen(true);
                    }}
                    className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    Configure multi-field connection settings <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button variant="ghost" size="sm" onClick={() => setShowApiKeyModal(false)}>
                  Cancel
                </Button>
                <Button 
                  variant="primary" 
                  size="sm" 
                  onClick={handleSaveManualApiKey}
                  disabled={!manualApiKey.trim()}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                >
                  Save &amp; Link Credential
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex flex-col min-h-0 overflow-hidden">
      <div className="w-full h-full flex-1 flex flex-col overflow-y-auto px-6 sm:px-8 py-6">
        <div className="w-full mx-auto space-y-6">
          <PageHeader
            title={isEditing ? (selectedTool ? 'Edit Tool' : 'Create Tool') : 'Tools & Integrations'}
            description={isEditing 
              ? 'Configure details, request schemas, and dynamic bindings for your tool.'
              : 'Design tool schemas and bind them to secure execution endpoints.'
            }
            badge={!isEditing ? `${tools.length} Tools` : undefined}
            actions={
              isEditing ? (
                <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
                  <Button 
                    variant="ghost" 
                    onClick={() => {
                      setIsEditing(false);
                      setTestResponse(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button 
                    variant="primary" 
                    className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer"
                    onClick={handleSave}
                  >
                    <Save className="w-4 h-4" />
                    Save Tool
                  </Button>
                  {selectedTool && localStorage.getItem('isAdmin') === 'true' && selectedTool.config?.type !== 'integration' && (
                    <Button
                      variant="secondary"
                      className={`gap-2 bg-white border ${
                        selectedTool.config?.isPublic 
                          ? 'border-amber-200 text-amber-700 hover:bg-amber-50' 
                          : 'border-indigo-200 text-indigo-700 hover:bg-indigo-50'
                      }`}
                      onClick={async () => {
                        const newStatus = !selectedTool.config?.isPublic;
                        try {
                          const res = await fetch(`/api/tools/${selectedTool.id}/toggle-public`, {
                            method: 'POST',
                            headers: { 
                              'Content-Type': 'application/json',
                              'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
                            },
                            body: JSON.stringify({ isPublic: newStatus })
                          });
                          if (res.ok) {
                            const updated = await res.json();
                            setSelectedTool(prev => prev ? {
                              ...prev,
                              config: {
                                ...prev.config,
                                isPublic: updated.isPublic
                              }
                            } : null);
                            fetchTools();
                          }
                        } catch (e) {
                          console.error(e);
                        }
                      }}
                    >
                      <Shield className="w-4 h-4" />
                      {selectedTool.config?.isPublic ? 'Make Private' : 'Make Public'}
                    </Button>
                  )}
                  {selectedTool && (
                    <Button 
                      variant="secondary" 
                      className="gap-2 bg-white border border-slate-200 cursor-pointer" 
                      onClick={() => {
                        let parsedSchema = selectedTool.schema;
                        try {
                          parsedSchema = JSON.parse(formSchema);
                        } catch (e) {
                          // ignore
                        }
                        onStartTestTool({
                          ...selectedTool,
                          name: formName,
                          description: formDescription,
                          schema: parsedSchema,
                          config: {
                            ...selectedTool.config,
                            vaultSecretId: formVaultSecretId,
                            pinnedResponse,
                            testPayload
                          }
                        });
                      }}
                    >
                      <Play className="w-4 h-4 fill-current text-indigo-600" />
                      Inspect &amp; Attach
                    </Button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <Button 
                    variant="secondary" 
                    className="gap-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 shadow-2xs font-semibold text-xs py-2 px-3.5 rounded-lg cursor-pointer"
                    onClick={handleCreateNew}
                  >
                    <Plus className="w-4 h-4 text-indigo-600" />
                    <span>Create Custom Webhook</span>
                  </Button>
                  
                  <Button 
                    variant="primary" 
                    className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs font-semibold text-xs py-2 px-4 rounded-lg cursor-pointer" 
                    onClick={() => setIsMarketplaceOpen(true)}
                  >
                    <Zap className="w-4 h-4 fill-current text-amber-300" />
                    <span>Add Integration Tool</span>
                  </Button>
                </div>
              )
            }
          />

      {isMarketplaceOpen && (
        <div 
          className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setIsMarketplaceOpen(false)}
        >
          <div 
            className="bg-white rounded-2xl shadow-2xl w-[80vw] h-[80vh] overflow-hidden flex flex-col border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="h-16 flex items-center justify-between px-6 border-b border-slate-200 shrink-0">
              <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Add integration</h2>
              <button 
                onClick={() => setIsMarketplaceOpen(false)} 
                className="text-slate-400 hover:text-slate-600 p-1.5 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex flex-1 overflow-hidden">
              {/* Sidebar */}
              <div className="w-64 border-r border-slate-200 overflow-y-auto py-6 px-4 space-y-1 shrink-0 bg-slate-50/30">
                {availableCategories.map(category => (
                  <button
                    key={category}
                    onClick={() => setSelectedCategory(category)}
                    className={`w-full text-left px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      selectedCategory === category 
                        ? 'bg-slate-900 text-white shadow-sm' 
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {category}
                  </button>
                ))}
              </div>
              
              {/* Main Content */}
              <div className="flex-1 overflow-y-auto p-8 bg-slate-50/50">
                <div className="max-w-5xl mx-auto">
                  <div className="flex items-center justify-between mb-6 pb-6 border-b border-slate-200/60">
                    <h3 className="text-lg font-semibold text-slate-900">{selectedCategory}</h3>
                    <div className="relative">
                      <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input 
                        type="text" 
                        placeholder="Search integrations..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 pr-4 py-2 w-72 bg-white border border-slate-200 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 transition-all shadow-sm"
                      />
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredIntegrations.map(integration => (
                      <div 
                        key={integration.id} 
                        onClick={() => {
                          setIsMarketplaceOpen(false);
                          if (integration.id === 'custom-webhook') {
                            handleCreateNew();
                          } else {
                            setSelectedIntegration(integration.name);
                            setIntegrationModalOpen(true);
                          }
                        }}
                        className="p-5 bg-white border border-slate-200 rounded-xl hover:shadow-lg hover:shadow-slate-100 hover:border-slate-300 transition-all cursor-pointer flex flex-col group"
                      >
                        <div className="flex items-start justify-between mb-4">
                          <div className="w-10 h-10 rounded-lg border border-slate-200 flex items-center justify-center bg-white shadow-sm group-hover:scale-105 transition-transform">
                            {getIntegrationIcon(integration.name, integration.type, integration.mcpConfig?.logoUrl || (integration.mcpConfig as any)?.logo)}
                          </div>
                          {localStorage.getItem('isAdmin') === 'true' && (integration.id.startsWith('curated-') || customIntegrations.some(ci => ci.id === integration.id || ci.name === integration.name)) && (
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (!confirm(`Are you sure you want to delete the public integration "${integration.name}"?`)) return;
                                try {
                                  let res;
                                  if (integration.id.startsWith('curated-')) {
                                    const realToolId = integration.id.replace('curated-', '');
                                    res = await fetch(`/api/tools/${realToolId}/toggle-public`, {
                                      method: 'POST',
                                      headers: { 
                                        'Content-Type': 'application/json',
                                         'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
                                      },
                                      body: JSON.stringify({ isPublic: false })
                                    });
                                  } else {
                                    res = await fetch(`/api/integrations-apps/${integration.id}`, {
                                      method: 'DELETE',
                                      headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
                                    });
                                  }
                                  if (res.ok) {
                                    fetchCustomIntegrations();
                                    fetchTools();
                                  } else {
                                    const errData = await res.json();
                                    alert(errData.error || 'Failed to delete integration');
                                  }
                                } catch (err) {
                                  console.error('Error deleting integration:', err);
                                  alert('Network error deleting integration');
                                }
                              }}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Delete public integration"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mb-2">
                          <h4 className="font-semibold text-slate-900">{integration.name}</h4>
                          {integration.alpha && (
                            <span className="px-2 py-0.5 rounded-full border border-slate-200 text-[10px] font-semibold text-slate-600 bg-slate-50">
                              Alpha
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-500 leading-relaxed">
                          {integration.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {integrationModalOpen && (
        <IntegrationModal 
          isOpen={integrationModalOpen} 
          onClose={() => {
            setIntegrationModalOpen(false);
            setSelectedIntegration(null);
          }}
          onBack={() => {
            setIntegrationModalOpen(false);
            setSelectedIntegration(null);
            setIsMarketplaceOpen(true);
          }}
          onConnect={handleCreateIntegrationTool}
          integrationName={selectedIntegration || undefined}
        />
      )}

      {!isEditing ? (
        <div className="space-y-6">
          {/* Stats Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="p-4 bg-white border border-slate-200/80 rounded-xl shadow-xs flex items-center gap-3.5 hover:border-slate-300 transition-all">
              <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-100/60 text-indigo-600 flex items-center justify-center font-bold shrink-0">
                <Layers className="w-5 h-5 text-indigo-600" />
              </div>
              <div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight">{tools.length}</div>
                <div className="text-xs font-medium text-slate-500">Total Tools</div>
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200/80 rounded-xl shadow-xs flex items-center gap-3.5 hover:border-slate-300 transition-all">
              <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100/60 text-blue-600 flex items-center justify-center font-bold shrink-0">
                <Wrench className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight">
                  {tools.filter(isToolWebhook).length}
                </div>
                <div className="text-xs font-medium text-slate-500">Webhooks</div>
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200/80 rounded-xl shadow-xs flex items-center gap-3.5 hover:border-slate-300 transition-all">
              <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-100/60 text-amber-600 flex items-center justify-center font-bold shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight">
                  {tools.filter(isToolIntegration).length}
                </div>
                <div className="text-xs font-medium text-slate-500">Integrations</div>
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200/80 rounded-xl shadow-xs flex items-center gap-3.5 hover:border-slate-300 transition-all">
              <div className="w-10 h-10 rounded-lg bg-purple-50 border border-purple-100/60 text-purple-600 flex items-center justify-center font-bold shrink-0">
                <Network className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight">
                  {tools.filter(isToolMcp).length}
                </div>
                <div className="text-xs font-medium text-slate-500">MCP Servers</div>
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200/80 rounded-xl shadow-xs flex items-center gap-3.5 hover:border-slate-300 transition-all">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100/60 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight">
                  {tools.filter(t => t.config?.isDeployed).length}
                </div>
                <div className="text-xs font-medium text-slate-500">Active Deployed</div>
              </div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 bg-white border border-slate-200/80 rounded-2xl shadow-sm">
            <div className="relative flex-1 max-w-md">
              <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search tools by name, description..."
                value={toolSearchQuery}
                onChange={(e) => setToolSearchQuery(e.target.value)}
                className="w-full pl-10 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
              {toolSearchQuery && (
                <button 
                  onClick={() => setToolSearchQuery('')} 
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                >
                  &times;
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {[
                { id: 'all', label: 'All Tools' },
                { id: 'webhook', label: 'Webhooks' },
                { id: 'integration', label: 'Integrations' },
                { id: 'mcp', label: 'MCP Servers' },
                { id: 'deployed', label: 'Deployed' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setToolFilterType(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    toolFilterType === f.id
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/80'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tools Grid */}
          {(() => {
            const displayedTools = tools.filter(tool => {
              if (toolFilterType === 'webhook') {
                if (!isToolWebhook(tool)) return false;
              } else if (toolFilterType === 'mcp') {
                if (!isToolMcp(tool)) return false;
              } else if (toolFilterType === 'integration') {
                if (!isToolIntegration(tool)) return false;
              } else if (toolFilterType === 'deployed') {
                if (!tool.config?.isDeployed) return false;
              }

              if (!toolSearchQuery.trim()) return true;
              const q = toolSearchQuery.toLowerCase();
              return tool.name?.toLowerCase().includes(q) ||
                     tool.description?.toLowerCase().includes(q) ||
                     tool.config?.integrationName?.toLowerCase().includes(q);
            });

            if (displayedTools.length === 0) {
              return (
                <div className="p-10 bg-white rounded-2xl border border-slate-200 border-dashed text-center space-y-6">
                  <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto shadow-inner">
                    <Wrench className="w-8 h-8" />
                  </div>
                  <div className="max-w-md mx-auto">
                    <h3 className="text-base font-bold text-slate-900">
                      {tools.length === 0 ? 'No tools configured yet' : 'No tools match your filter'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {tools.length === 0 
                        ? 'Connect integrations, build custom webhook tools, or attach Model Context Protocol (MCP) servers.' 
                        : 'Try adjusting your search query or filter options above.'}
                    </p>
                  </div>

                  {tools.length === 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-3xl mx-auto pt-2 text-left">
                      <div 
                        onClick={handleCreateNew} 
                        className="p-5 bg-slate-50/80 hover:bg-indigo-50/50 border border-slate-200 hover:border-indigo-200 rounded-xl cursor-pointer transition-all group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3">
                          <Wrench className="w-4 h-4" />
                        </div>
                        <h4 className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">Custom REST Webhook</h4>
                        <p className="text-[11px] text-slate-500 mt-1">Bind custom HTTP endpoints with dynamic headers & parameters.</p>
                      </div>

                      <div 
                        onClick={() => setIsMarketplaceOpen(true)} 
                        className="p-5 bg-slate-50/80 hover:bg-indigo-50/50 border border-slate-200 hover:border-indigo-200 rounded-xl cursor-pointer transition-all group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center mb-3">
                          <Zap className="w-4 h-4 fill-current" />
                        </div>
                        <h4 className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">Pre-built Integrations</h4>
                        <p className="text-[11px] text-slate-500 mt-1">Connect Calendly, Salesforce, Exa Search, Intercom & more.</p>
                      </div>

                      <div 
                        onClick={() => setIsMarketplaceOpen(true)} 
                        className="p-5 bg-slate-50/80 hover:bg-indigo-50/50 border border-slate-200 hover:border-indigo-200 rounded-xl cursor-pointer transition-all group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center mb-3">
                          <Network className="w-4 h-4" />
                        </div>
                        <h4 className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">MCP Server Connector</h4>
                        <p className="text-[11px] text-slate-500 mt-1">Connect remote MCP servers via SSE, HTTP, or server.json specs.</p>
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {displayedTools.map(tool => {
                  const isMcp = isToolMcp(tool);
                  const isIntegration = isToolIntegration(tool);
                  const isDeployed = tool.config?.isDeployed;
                  const isPublic = tool.config?.isPublic;

                  return (
                    <Card 
                      key={tool.id} 
                      className="group relative cursor-pointer border border-slate-200/80 hover:border-indigo-300 hover:shadow-lg transition-all duration-200 flex flex-col justify-between overflow-hidden bg-white rounded-2xl"
                      onClick={() => handleSelectTool(tool)}
                    >
                      <div>
                        <CardHeader className="p-5 pb-3 flex flex-row items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-sm border transition-transform group-hover:scale-105 ${
                              isMcp 
                                ? 'bg-purple-50 text-purple-600 border-purple-100' 
                                : isIntegration 
                                ? 'bg-blue-50 text-blue-600 border-blue-100' 
                                : 'bg-emerald-50 text-emerald-600 border-emerald-100'
                            }`}>
                              {getTypeIcon(isMcp ? 'mcp' : isIntegration ? 'integration' : 'webhook', tool.config?.integrationName || tool.name)}
                            </div>
                            
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                                  isMcp
                                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                                    : isIntegration
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}>
                                  {isMcp ? 'MCP' : isIntegration ? 'Integration' : 'Webhook'}
                                </span>

                                {isDeployed ? (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Deployed
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                                    Draft
                                  </span>
                                )}
                              </div>

                              <CardTitle className="text-base font-bold text-slate-900 tracking-tight mt-1.5 group-hover:text-indigo-600 transition-colors truncate">
                                {tool.name}
                              </CardTitle>
                            </div>
                          </div>

                          <button 
                            onClick={(e) => handleDeleteTool(e, tool.id)}
                            className="text-slate-300 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 opacity-0 group-hover:opacity-100 transition-all shrink-0 cursor-pointer"
                            title="Delete tool"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </CardHeader>

                        <CardContent className="px-5 pb-4 space-y-3">
                          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2 min-h-[2.25rem]">
                            {tool.description || 'No description provided.'}
                          </p>

                          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                            <span className="font-mono text-[10px] text-slate-600 truncate">
                              {isIntegration ? `${tool.config?.enabledTools?.length || 0} tools pack` : isMcp ? `${tool.config?.mcpConfig?.transportType === 'sse' ? 'SSE' : tool.config?.mcpConfig?.transportType === 'http' ? 'Stateless HTTP' : 'stdio'} transport` : `${tool.schema?.api_schema?.method || 'POST'} endpoint`}
                            </span>
                            {localStorage.getItem('isAdmin') === 'true' && (
                              <span className={`text-[10px] font-bold ${isPublic ? 'text-indigo-600' : 'text-slate-400'}`}>
                                {isPublic ? 'Public' : 'Private'}
                              </span>
                            )}
                          </div>
                        </CardContent>
                      </div>

                      <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between shrink-0">
                        <span className="text-[11px] font-semibold text-slate-500 group-hover:text-indigo-600 transition-colors flex items-center gap-1">
                          Configure Schema
                          <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                        </span>

                        <div className="flex items-center gap-2">
                          {localStorage.getItem('isAdmin') === 'true' && !isIntegration && (
                            <button
                              type="button"
                              className={`text-[10px] font-bold px-2 py-1 rounded-md border transition-all ${
                                isPublic 
                                  ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100' 
                                  : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                              }`}
                              onClick={async (e) => {
                                e.stopPropagation();
                                const newStatus = !isPublic;
                                try {
                                  const res = await fetch(`/api/tools/${tool.id}/toggle-public`, {
                                    method: 'POST',
                                    headers: { 
                                      'Content-Type': 'application/json',
                                       'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
                                    },
                                    body: JSON.stringify({ isPublic: newStatus })
                                  });
                                  if (res.ok) {
                                    fetchTools();
                                  }
                                } catch (err) {
                                  console.error('Failed to toggle public status:', err);
                                }
                              }}
                            >
                              {isPublic ? 'Private' : 'Public'}
                            </button>
                          )}

                          <Button 
                            variant="ghost" 
                            size="sm"
                            className="h-7 text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-100 gap-1 rounded-lg cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation();
                              onStartTestTool(tool);
                            }}
                          >
                            <Play className="w-3 h-3 fill-current text-indigo-600" />
                            <span>Inspect &amp; Attach</span>
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            );
          })()}
        </div>
      ) : isToolIntegration(selectedTool) ? (
        <div className="flex gap-6 h-[600px]">
          <Card className="flex-1 flex flex-col bg-white border-slate-200 shadow-sm overflow-hidden">
            <div className="p-8 border-b border-slate-100 flex items-start gap-6 bg-slate-50/50">
              <div className="w-20 h-20 bg-white rounded-2xl shadow-sm border border-slate-200 flex items-center justify-center shrink-0">
                <div className="scale-150">
                  {getIntegrationIcon(selectedTool.config.integrationName || selectedTool.name, selectedTool.config?.type, selectedTool.config?.mcpConfig?.logoUrl || selectedTool.config?.mcpConfig?.logo)}
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-2xl font-bold text-slate-900 mb-2 truncate capitalize">
                  {selectedTool.config.integrationName || selectedTool.name} Integration
                </h3>
                <p className="text-slate-500 leading-relaxed max-w-2xl">
                  {selectedTool.config?.type === 'activepieces_app' 
                    ? 'Select the specific actions you want to expose in your MCP servers.'
                    : 'This integration automatically exposes all available actions as tools.'}
                </p>
                <div className="flex items-center gap-3 mt-6">
                  <Button variant="ghost" onClick={() => setIsEditing(false)}>Back to Tools</Button>
                  <Button variant="secondary" onClick={(e) => handleDeleteTool(e, selectedTool.id)} className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200">
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete Integration
                  </Button>
                </div>
              </div>
            </div>
            
            {/* Dedicated Authentication & Linked Credential Bar */}
            {(() => {
              const currentSecretId = selectedTool.config?.vaultSecretId || (selectedTool as any)?.vaultSecretId;
              const linkedSecret = vaultSecrets.find(s => s.id === currentSecretId) || 
                vaultSecrets.find(s => {
                  const intClean = (selectedTool.config?.integrationName || selectedTool.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                  const svcClean = (s.service || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                  return intClean && (svcClean.includes(intClean) || intClean.includes(svcClean));
                });
              const isSecretExpired = linkedSecret ? (linkedSecret.isExpired || linkedSecret.tokenStatus === 'EXPIRED') : false;
              const isSecretRevoked = linkedSecret?.status === 'REVOKED';

              return (
                <div className="px-8 py-4 bg-slate-50/90 border-b border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                      isSecretExpired
                        ? 'bg-amber-50 border-amber-200 text-amber-600'
                        : isSecretRevoked
                        ? 'bg-rose-50 border-rose-200 text-rose-600'
                        : linkedSecret
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                        : 'bg-slate-100 border-slate-200 text-slate-500'
                    }`}>
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Linked Credential</span>
                        {linkedSecret ? (
                          isSecretExpired ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                              Expired
                            </span>
                          ) : isSecretRevoked ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              Revoked
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Active
                            </span>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            Unlinked
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-bold text-slate-800 flex items-center gap-2 mt-0.5">
                        {linkedSecret ? (
                          <>
                            <span>{cleanSecretServiceName(linkedSecret.service)}</span>
                            {linkedSecret.keyPrefix && (
                              <code className="text-[11px] font-mono font-normal px-1.5 py-0.5 bg-white border border-slate-200 rounded text-slate-600">
                                {linkedSecret.keyPrefix}
                              </code>
                            )}
                          </>
                        ) : (
                          <span className="text-xs font-normal text-slate-400 italic">No credential connected to this tool</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 w-full md:w-auto">
                    <div className="flex-1 md:w-64">
                      <select
                        value={linkedSecret?.id || currentSecretId || ''}
                        onChange={(e) => handleSwitchIntegrationCredential(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 shadow-sm hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      >
                        <option value="">-- Select Credential --</option>
                        {vaultSecrets.map(sec => {
                          const isExp = sec.isExpired || sec.tokenStatus === 'EXPIRED';
                          const isRev = sec.status === 'REVOKED';
                          const statusPrefix = isExp ? '⚠️ [Expired]' : isRev ? '🚫 [Revoked]' : '🟢 [Active]';
                          return (
                            <option key={sec.id} value={sec.id}>
                              {statusPrefix} {cleanSecretServiceName(sec.service)} {sec.keyPrefix ? `(${sec.keyPrefix})` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <Button
                      type="button"
                      onClick={handleReauthenticateIntegration}
                      disabled={isReauthenticating}
                      className={`px-3.5 py-2 text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5 shrink-0 ${
                        isSecretExpired || !linkedSecret
                          ? 'bg-amber-600 hover:bg-amber-700 text-white ring-2 ring-amber-500/20'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      }`}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isReauthenticating ? 'animate-spin' : ''}`} />
                      {isReauthenticating ? 'Authenticating...' : isSecretExpired ? 'Re-authenticate' : 'Re-authenticate'}
                    </Button>
                  </div>
                </div>
              );
            })()}

            {selectedTool.config?.type === 'activepieces_app' && (
              <div className="flex-1 overflow-y-auto p-8">
                <div className="max-w-4xl mx-auto">
                  <h4 className="text-lg font-semibold text-slate-900 mb-6 flex items-center justify-between">
                    <span>Available Actions</span>
                    <span className="text-sm font-normal text-slate-500">
                      {selectedTool.config.enabledTools?.length || 0} of {integrationActions.length} enabled
                    </span>
                  </h4>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {integrationActions.map(action => {
                      const isEnabled = (selectedTool.config.enabledTools || []).includes(action.name);
                      return (
                        <div 
                          key={action.name}
                          className={`flex items-start gap-4 p-4 rounded-xl border transition-all cursor-pointer ${
                            isEnabled 
                              ? 'border-indigo-200 bg-indigo-50/30' 
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                          onClick={() => handleToggleIntegrationAction(action.name)}
                        >
                          <div className={`mt-1 flex items-center justify-center w-5 h-5 rounded border shrink-0 ${
                            isEnabled ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 bg-white'
                          }`}>
                            {isEnabled && <CheckCircle2 className="w-3.5 h-3.5" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h5 className={`font-medium mb-1 truncate ${isEnabled ? 'text-indigo-900' : 'text-slate-900'}`}>
                              {action.displayName}
                            </h5>
                            <p className="text-sm text-slate-500 line-clamp-2" title={action.description}>
                              {action.description || 'No description provided.'}
                            </p>
                          </div>
                          {isEnabled && (
                            <Button 
                              variant="ghost" 
                              size="sm"
                              className="shrink-0 h-8 px-3 text-indigo-600 hover:bg-indigo-100/50 hover:text-indigo-700 font-medium"
                              onClick={(e) => {
                                e.stopPropagation();
                                const syntheticTool = {
                                  ...selectedTool,
                                  id: `${selectedTool.id}__${action.name}`,
                                  name: `${selectedTool.name.replace(/[^a-zA-Z0-9_-]/g, '_')}__${action.name}`,
                                  description: action.description,
                                  schema: { type: 'object', properties: action.props || {}, required: action.required || [] },
                                  config: {
                                    ...selectedTool.config,
                                    type: 'activepieces',
                                    actionName: action.name,
                                    isDeployed: true
                                  }
                                };
                                sessionStorage.setItem('preselectedToolRule', syntheticTool.name);
                                window.dispatchEvent(new CustomEvent('navigate-view', { detail: { view: 'rules' } }));
                              }}
                            >
                              <ShieldAlert className="w-3.5 h-3.5 mr-1.5" />
                              Set Approval Rules
                            </Button>
                          )}
                        </div>
                      );
                    })}
                    {integrationActions.length === 0 && (
                      <div className="col-span-full py-12 text-center text-slate-500 flex flex-col items-center gap-3">
                         <div className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-slate-400 animate-spin" />
                         <p>Loading actions...</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      ) : (
        <div className="flex gap-6 h-[600px]">
          {/* Left Pane: UI Config */}
          <div className={selectedTool?.config?.type === 'mcp' ? 'w-full flex flex-col gap-6' : 'w-1/2 flex flex-col gap-6'}>
            <Card className="flex-1 flex flex-col">
              <CardHeader className="border-b border-slate-100 flex flex-row items-center justify-between p-0">
                <div className="flex w-full">
                  <button 
                    className={`flex-1 py-4 text-sm font-medium border-b-2 ${activeTab === 'general' ? 'border-blue-500 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
                    onClick={() => setActiveTab('general')}
                  >
                    General
                  </button>
                  {selectedTool?.config?.type !== 'mcp' && (
                  <button 
                    className={`flex-1 py-4 text-sm font-medium border-b-2 ${activeTab === 'request' ? 'border-blue-500 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
                    onClick={() => setActiveTab('request')}
                  >
                    Request
                  </button>
                  )}
                  {selectedTool?.config?.type === 'mcp' && (
                  <button 
                    className={`flex-1 py-4 text-sm font-medium border-b-2 ${activeTab === 'request' ? 'border-blue-500 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
                    onClick={() => setActiveTab('request')}
                  >
                    MCP Config
                  </button>
                  )}
                  {selectedTool?.config?.type !== 'mcp' && (
                  <button 
                    className={`flex-1 py-4 text-sm font-medium border-b-2 ${activeTab === 'variables' ? 'border-blue-500 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
                    onClick={() => setActiveTab('variables')}
                  >
                    Variables
                  </button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="flex-1 p-6 space-y-6 overflow-y-auto">
                {activeTab === 'general' && (
                  <div className="space-y-6">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Tool Name</label>
                      <DynamicVariableInput
                        placeholder="e.g. stripe_issue_refund"
                        value={formName}
                        onChange={(e: any) => setFormName(e.target.value)}
                        className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        wrapperClassName="w-full"
                      />
                      <p className="text-xs text-slate-500">The exact string the agent uses to invoke this tool.</p>
                    </div>

                    
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Description</label>
                      <DynamicVariableTextarea
                        placeholder="Provide detailed instructions for the LLM..."
                        value={formDescription}
                        onChange={(e: any) => setFormDescription(e.target.value)}
                        className="w-full h-full px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        wrapperClassName="w-full h-24"
                        highlightClassName="text-slate-800"
                      />
                      <p className="text-xs text-slate-500">Crucial for the LLM to understand when to use this tool.</p>
                    </div>

                    {localStorage.getItem('isAdmin') === 'true' && (
                      <div className="space-y-2 pt-4 border-t border-slate-100">
                        <div className="flex items-center justify-between">
                          <div>
                            <label className="text-sm font-semibold text-slate-900">Marketplace Status</label>
                            <p className="text-xs text-slate-500">Promote this tool to the Curated category in Integrations.</p>
                          </div>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!selectedTool) return;
                                const newStatus = !selectedTool.config?.isPublic;
                                try {
                                  const res = await fetch(`/api/tools/${selectedTool.id}/toggle-public`, {
                                    method: 'POST',
                                    headers: { 
                                      'Content-Type': 'application/json',
                                       'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
                                    },
                                    body: JSON.stringify({ isPublic: newStatus })
                                  });
                                  if (res.ok) {
                                    const updated = await res.json();
                                    setSelectedTool(prev => prev ? {
                                      ...prev,
                                      config: {
                                        ...prev.config,
                                        isPublic: updated.isPublic
                                      }
                                    } : null);
                                    fetchTools();
                                  }
                                } catch (e) {
                                  console.error(e);
                                }
                              }}
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                selectedTool?.config?.isPublic ? 'bg-blue-600' : 'bg-slate-200'
                              }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                  selectedTool?.config?.isPublic ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                        </div>
                      </div>
                    )}

                    {selectedTool && (
                      <div className="space-y-2 pt-4 border-t border-slate-100">
                        <div className="p-3.5 bg-blue-50/70 border border-blue-100 rounded-xl flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Server className="w-4 h-4 text-blue-600 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-800">MCP Server Deployment</div>
                              <p className="text-[11px] text-slate-600 truncate">Expose and deploy this tool by attaching it to an MCP server.</p>
                            </div>
                          </div>
                          <Button 
                            variant="secondary" 
                            size="sm"
                            onClick={() => onStartTestTool(selectedTool)}
                            className="shrink-0 gap-1.5 text-xs font-semibold"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Deploy / Attach</span>
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'variables' && (
                  <div className="space-y-6">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-medium text-slate-700">Tool-Specific Dynamic Variables</label>
                        <span className="text-xs text-slate-400 font-mono">
                          ({Object.keys(getParsedSchema()?.dynamic_variables?.dynamic_variable_placeholders || {}).length} detected)
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        These variables are scanned and extracted by usage in your URL, headers, query parameters, or body schema. Configure variable types (String, Int, Bool, Enum) and descriptions to ground LLMs with strict schemas.
                      </p>
                      
                      {Object.keys(getParsedSchema()?.dynamic_variables?.dynamic_variable_placeholders || {}).length === 0 ? (
                        <div className="p-4 bg-slate-50 rounded-lg border border-slate-100 text-center text-xs text-slate-500 italic">
                          No tool-specific variables detected. Use placeholders like {"{{variable_name}}"} to define them.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {Object.keys(getParsedSchema()?.dynamic_variables?.dynamic_variable_placeholders || {}).map(key => {
                            const pSchema = getParsedSchema();
                            const placeholders = pSchema?.dynamic_variables?.dynamic_variable_placeholders || {};
                            const currentPlaceholder = placeholders[key] || {};
                            const currentType = currentPlaceholder.type || 'string_literal';
                            const isEnum = currentType === 'enum';
                            const rawOptions = currentPlaceholder.options || [];
                            const optionsString = Array.isArray(rawOptions) ? rawOptions.join(', ') : (typeof rawOptions === 'string' ? rawOptions : '');

                            const updatePlaceholderObj = (updates: Record<string, any>) => {
                              try {
                                const obj = JSON.parse(formSchema);
                                if (!obj.dynamic_variables) obj.dynamic_variables = { dynamic_variable_placeholders: {} };
                                if (!obj.dynamic_variables.dynamic_variable_placeholders) obj.dynamic_variables.dynamic_variable_placeholders = {};
                                if (!obj.dynamic_variables.dynamic_variable_placeholders[key]) obj.dynamic_variables.dynamic_variable_placeholders[key] = { type: 'string_literal' };
                                Object.assign(obj.dynamic_variables.dynamic_variable_placeholders[key], updates);
                                setFormSchema(JSON.stringify(obj, null, 2));
                              } catch (err) {}
                            };

                            return (
                              <div key={key} className="bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-slate-300 transition-all p-4 space-y-3.5">
                                {/* ROW 1: Type, Key, Default / Test Value */}
                                <div className="grid grid-cols-12 gap-3 items-center">
                                  {/* Type Selector (col-span-3) */}
                                  <div className="col-span-12 sm:col-span-3">
                                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Type</label>
                                    <select
                                      value={currentType === 'string_literal' ? 'string' : currentType}
                                      onChange={(e) => {
                                        const newType = e.target.value as any;
                                        const schemaType = newType === 'string' ? 'string_literal' : newType;
                                        const defaultVal = currentPlaceholder.value || '';
                                        const desc = currentPlaceholder.description || '';
                                        const opts = newType === 'enum' && rawOptions.length === 0 ? [] : rawOptions;
                                        
                                        updatePlaceholderObj({ type: schemaType, ...(newType === 'enum' ? { options: opts } : {}) });
                                        upsertVariable(key, defaultVal, false, desc, newType === 'enum' ? 'enum' : newType === 'number' ? 'number' : newType === 'boolean' ? 'boolean' : 'string', opts);
                                      }}
                                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 cursor-pointer shadow-2xs"
                                    >
                                      <option value="string">String (AA)</option>
                                      <option value="number">Int / Number (12)</option>
                                      <option value="boolean">Bool (T/F)</option>
                                      <option value="enum">Enum (Choices)</option>
                                    </select>
                                  </div>

                                  {/* Variable Key (col-span-4) */}
                                  <div className="col-span-12 sm:col-span-4">
                                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Variable Key</label>
                                    <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-xs font-bold text-indigo-700 shadow-2xs">
                                      <span className="text-indigo-400 font-bold">{`{{`}</span>
                                      <span className="truncate flex-1">{key}</span>
                                      <span className="text-indigo-400 font-bold">{`}}`}</span>
                                    </div>
                                  </div>

                                  {/* Default / Test Value (col-span-5) */}
                                  <div className="col-span-12 sm:col-span-5">
                                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                                      {isEnum ? 'Default / Test Choice' : 'Default / Test Value'}
                                    </label>
                                    {isEnum && rawOptions.length > 0 ? (
                                      <select
                                        value={currentPlaceholder.value || ''}
                                        onChange={(e) => {
                                          const updatedVal = e.target.value;
                                          const currentDesc = currentPlaceholder.description || '';
                                          upsertVariable(key, updatedVal, false, currentDesc, 'enum', rawOptions);
                                          updatePlaceholderObj({ value: updatedVal });
                                        }}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-2xs"
                                      >
                                        <option value="">(Select default choice)</option>
                                        {rawOptions.map((opt: string, idx: number) => (
                                          <option key={idx} value={opt}>{opt}</option>
                                        ))}
                                      </select>
                                    ) : currentType === 'boolean' || currentType === 'bool' ? (
                                      <select
                                        value={currentPlaceholder.value || 'true'}
                                        onChange={(e) => {
                                          const updatedVal = e.target.value;
                                          const currentDesc = currentPlaceholder.description || '';
                                          upsertVariable(key, updatedVal, false, currentDesc, 'boolean');
                                          updatePlaceholderObj({ value: updatedVal });
                                        }}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-2xs"
                                      >
                                        <option value="true">true</option>
                                        <option value="false">false</option>
                                      </select>
                                    ) : (
                                      <input
                                        type={currentType === 'number' ? 'number' : 'text'}
                                        placeholder={`Default test value for ${key}...`}
                                        value={currentPlaceholder.value || ''}
                                        onChange={(e) => {
                                          const updatedVal = e.target.value;
                                          const currentDesc = currentPlaceholder.description || '';
                                          upsertVariable(key, updatedVal, false, currentDesc, currentType === 'number' ? 'number' : 'string');
                                          updatePlaceholderObj({ value: updatedVal });
                                        }}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                                      />
                                    )}
                                  </div>
                                </div>

                                {/* ROW 2: Options or LLM Description */}
                                <div className="pt-2 border-t border-slate-100">
                                  {isEnum ? (
                                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                                      {/* Options Manager (col-span-7) */}
                                      <div className="md:col-span-7 bg-indigo-50/40 p-3 rounded-xl border border-indigo-100/80">
                                        <div className="flex items-center justify-between mb-1.5">
                                          <label className="text-[11px] font-bold text-indigo-900 uppercase tracking-wider">
                                            Enum Allowed Options
                                          </label>
                                          <span className="text-[11px] text-indigo-600 font-medium">
                                            Press Enter, comma, or click Add
                                          </span>
                                        </div>
                                        <EnumOptionsEditor
                                          options={rawOptions}
                                          onChange={(newOpts) => {
                                            updatePlaceholderObj({ options: newOpts });
                                            let nextVal = currentPlaceholder.value || '';
                                            if (nextVal && !newOpts.includes(nextVal)) {
                                              nextVal = newOpts.length > 0 ? newOpts[0] : '';
                                              updatePlaceholderObj({ value: nextVal });
                                            }
                                            upsertVariable(key, nextVal, false, currentPlaceholder.description || '', 'enum', newOpts);
                                          }}
                                          placeholder="Type option (e.g. urgent, normal, low) and press Enter..."
                                        />
                                      </div>

                                      {/* Description for LLM (col-span-5) */}
                                      <div className="md:col-span-5 flex flex-col">
                                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                                          <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                                          <span>Description for LLM</span>
                                        </label>
                                        <textarea
                                          rows={3}
                                          value={currentPlaceholder.description || ''}
                                          onChange={(e) => {
                                            const updatedDesc = e.target.value;
                                            const currentVal = currentPlaceholder.value || '';
                                            upsertVariable(key, currentVal, false, updatedDesc, 'enum', rawOptions);
                                            updatePlaceholderObj({ description: updatedDesc });
                                          }}
                                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none flex-1 shadow-2xs"
                                          placeholder="Explain what this enum option represents so the LLM chooses the correct choice..."
                                        />
                                      </div>
                                    </div>
                                  ) : (
                                    <div>
                                      <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                                        <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                                        <span>Description (for LLM Guidance)</span>
                                      </label>
                                      <input
                                        type="text"
                                        placeholder={`Instructions for LLM on what to supply when invoking tools...`}
                                        value={currentPlaceholder.description || ''}
                                        onChange={(e) => {
                                          const updatedDesc = e.target.value;
                                          const currentVal = currentPlaceholder.value || '';
                                          upsertVariable(key, currentVal, false, updatedDesc, currentType === 'number' ? 'number' : currentType === 'boolean' ? 'boolean' : 'string');
                                          updatePlaceholderObj({ description: updatedDesc });
                                        }}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                                      />
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'request' && selectedTool?.config?.type === 'mcp' && (() => {
                  const mcpFields = getMcpFormFieldsFromSchema(formServerJson);
                  return (
                    <div className="space-y-6">
                      <div className="bg-purple-50/50 border border-purple-100 rounded-lg p-5 text-sm text-purple-900 space-y-4">
                        <div className="flex items-center gap-2">
                          <img src="https://img.icons8.com/color/48/000000/server.png" className="w-5 h-5" alt="MCP" />
                          <p className="font-semibold text-base text-purple-950">Model Context Protocol (MCP) Server Config</p>
                        </div>
                        <p className="text-purple-800/80">Configure how the application connects to this MCP server. Changes here will instantly update the <code className="bg-purple-100 px-1 py-0.5 rounded text-xs font-mono">server.json</code> on the right.</p>
                        
                        <div className="space-y-4 pt-2">
                          {/* Title */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold uppercase text-purple-800/70">Server Title</label>
                            <input 
                              type="text" 
                              className="w-full px-3 py-2 bg-white border border-purple-200 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-purple-500 focus:border-purple-500 font-medium text-slate-800" 
                              value={mcpFields.title} 
                              onChange={(e) => {
                                updateMcpField('title', e.target.value);
                                setFormName(e.target.value);
                              }} 
                              placeholder="e.g. Firecrawl MCP Server" 
                            />
                          </div>

                          {/* Transport Type */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold uppercase text-purple-800/70">Transport Type</label>
                            <select 
                              className="w-full px-3 py-2 bg-white border border-purple-200 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-purple-500 focus:border-purple-500 font-medium text-slate-800" 
                              value={mcpFields.transportType} 
                              onChange={(e) => updateMcpField('transportType', e.target.value)}
                            >
                              <option value="sse">SSE (Server-Sent Events)</option>
                              <option value="http">Stateless HTTP (JSON-RPC POST)</option>
                              </select>
                          </div>

                          {/* Conditional Fields based on Transport */}
                          {(mcpFields.transportType === 'sse' || mcpFields.transportType === 'http') ? (
                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold uppercase text-purple-800/70">Base URL</label>
                              <input 
                                type="text" 
                                className="w-full px-3 py-2 bg-white border border-purple-200 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-purple-500 focus:border-purple-500 font-mono text-slate-800" 
                                value={mcpFields.url} 
                                onChange={(e) => updateMcpField('url', e.target.value)} 
                                placeholder="e.g. http://localhost:8000/sse" 
                              />
                            </div>
                          ) : (
                            <div className="space-y-4">
                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold uppercase text-purple-800/70">NPM Package / CLI Identifier</label>
                                <input 
                                  type="text" 
                                  className="w-full px-3 py-2 bg-white border border-purple-200 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-purple-500 focus:border-purple-500 font-mono text-slate-800" 
                                  value={mcpFields.identifier} 
                                  onChange={(e) => updateMcpField('identifier', e.target.value)} 
                                  placeholder="e.g. @modelcontextprotocol/server-everything" 
                                />
                              </div>

                              {/* Environment Variables List */}
                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <label className="text-xs font-semibold uppercase text-purple-800/70">Environment Variables</label>
                                  {showQuickVaultForm ? (
                                    <span className="text-[10px] text-purple-700 font-semibold animate-pulse">Adding credential to vault...</span>
                                  ) : (
                                    <div className="flex gap-2">
                                      <button 
                                        type="button" 
                                        onClick={() => updateMcpField('addEnvVar', null)}
                                        className="text-xs text-purple-700 hover:text-purple-900 font-semibold flex items-center gap-1 bg-purple-100 hover:bg-purple-200 px-2 py-1 rounded"
                                      >
                                        + Add Variable
                                      </button>
                                      <button 
                                        type="button" 
                                        onClick={() => {
                                          setQuickVaultName('');
                                          setQuickVaultSecret('');
                                          setShowQuickVaultForm(true);
                                        }}
                                        className="text-xs text-purple-700 hover:text-purple-900 font-semibold flex items-center gap-1 bg-purple-100 hover:bg-purple-200 px-2 py-1 rounded"
                                        title="Centrally manage secrets without raw storage in config"
                                      >
                                        🔑 Add Credential to Vault
                                      </button>
                                    </div>
                                  )}
                                </div>

                                {showQuickVaultForm && (
                                  <div className="p-3 bg-purple-50 border border-purple-200 rounded-md space-y-3 text-xs">
                                    <div className="font-semibold text-purple-950 flex items-center justify-between">
                                      <span>Quick Add Credential to Vault</span>
                                      <button type="button" onClick={() => setShowQuickVaultForm(false)} className="text-slate-400 hover:text-slate-600 text-sm">×</button>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                      <div className="space-y-1">
                                        <label className="text-[10px] font-bold text-slate-500 uppercase">Type</label>
                                        <select
                                          value={quickVaultType}
                                          onChange={(e) => setQuickVaultType(e.target.value as 'mcp' | 'webhook')}
                                          className="w-full p-1 bg-white border border-slate-200 rounded"
                                        >
                                          <option value="mcp">MCP Env Var</option>
                                          <option value="webhook">Webhook API Key</option>
                                        </select>
                                      </div>
                                      <div className="space-y-1">
                                        <label className="text-[10px] font-bold text-slate-500 uppercase">Name (Key)</label>
                                        <input
                                          type="text"
                                          placeholder="e.g. FIRE_API_KEY"
                                          value={quickVaultName}
                                          onChange={(e) => setQuickVaultName(e.target.value)}
                                          className="w-full p-1 bg-white border border-slate-200 rounded font-mono"
                                        />
                                      </div>
                                      <div className="space-y-1">
                                        <label className="text-[10px] font-bold text-slate-500 uppercase">Secret Value</label>
                                        <input
                                          type="password"
                                          placeholder="Paste key..."
                                          value={quickVaultSecret}
                                          onChange={(e) => setQuickVaultSecret(e.target.value)}
                                          className="w-full p-1 bg-white border border-slate-200 rounded"
                                        />
                                      </div>
                                    </div>
                                    <div className="flex justify-end gap-2 pt-1">
                                      <button
                                        type="button"
                                        onClick={() => setShowQuickVaultForm(false)}
                                        className="px-2 py-1 bg-slate-200 hover:bg-slate-300 rounded text-slate-700 font-medium"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          if (!quickVaultName.trim() || !quickVaultSecret.trim()) return;
                                          try {
                                            const prefixed = `${quickVaultType}:${quickVaultName.trim()}`;
                                            await fetch('/api/vault', {
                                              method: 'POST',
                                              headers: {
                                                'Content-Type': 'application/json',
                                                 'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
                                              },
                                              body: JSON.stringify({ service: prefixed, secretValue: quickVaultSecret })
                                            });
                                            await fetchVaultSecrets();
                                            
                                            // Add to environment variables
                                            updateMcpField('addEnvVar', null);
                                            const curIndex = mcpFields.envVars.length;
                                            updateMcpField('envVar', { index: curIndex, name: quickVaultName.trim(), val: '' });
                                            
                                            // Reset states
                                            setQuickVaultName('');
                                            setQuickVaultSecret('');
                                            setShowQuickVaultForm(false);
                                          } catch (e) {
                                            console.error(e);
                                          }
                                        }}
                                        className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded font-semibold"
                                      >
                                        Save & Link
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {mcpFields.envVars.length === 0 ? (
                                  <p className="text-xs text-purple-600/70 italic">No environment variables configured.</p>
                                ) : (
                                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                    {mcpFields.envVars.map((ev, idx) => {
                                      const matchedSecret = vaultSecrets.find(s => {
                                        let n = s.service;
                                        if (n.startsWith('mcp:')) n = n.substring(4);
                                        else if (n.startsWith('webhook:')) n = n.substring(8);
                                        return n === ev.name;
                                      });
                                      const isLinked = !!matchedSecret;

                                      return (
                                        <div key={idx} className="flex gap-2 items-center bg-purple-50/20 p-2 border border-purple-100/50 rounded-md">
                                          <div className="flex-1 space-y-1">
                                            <div className="flex gap-2">
                                              <input 
                                                type="text" 
                                                placeholder="Name (e.g. API_KEY)" 
                                                className="w-1/2 px-2.5 py-1 bg-white border border-purple-200 rounded text-xs font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
                                                value={ev.name}
                                                onChange={(e) => updateMcpField('envVar', { index: idx, name: e.target.value, val: ev.value })}
                                              />
                                              
                                              <select
                                                className="w-1/2 px-2.5 py-1 bg-white border border-purple-200 rounded text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
                                                value={matchedSecret?.id || ''}
                                                onChange={(e) => {
                                                  const selectedVal = e.target.value;
                                                  if (selectedVal) {
                                                    const found = vaultSecrets.find(s => s.id === selectedVal);
                                                    if (found) {
                                                      let rawName = found.service;
                                                      if (rawName.startsWith('mcp:')) rawName = rawName.substring(4);
                                                      else if (rawName.startsWith('webhook:')) rawName = rawName.substring(8);
                                                      updateMcpField('envVar', { index: idx, name: rawName, val: '' });
                                                    }
                                                  } else {
                                                    updateMcpField('envVar', { index: idx, name: '', val: '' });
                                                  }
                                                }}
                                              >
                                                <option value="">-- Link to Vault Cred --</option>
                                                {vaultSecrets.map(sec => {
                                                  let dispName = sec.service;
                                                  if (dispName.startsWith('mcp:')) dispName = dispName.substring(4) + ' (MCP)';
                                                  else if (dispName.startsWith('webhook:')) dispName = dispName.substring(8) + ' (API)';
                                                  return (
                                                    <option key={sec.id} value={sec.id}>{dispName}</option>
                                                  );
                                                })}
                                              </select>
                                            </div>

                                            <div className="flex items-center gap-2">
                                              {isLinked ? (
                                                <div className="flex-1 text-[11px] text-purple-700 bg-purple-100/50 px-2.5 py-1 rounded border border-purple-200 flex items-center gap-1">
                                                  <span>🔒 Managed in Vault</span>
                                                  <span className="text-slate-400 font-mono text-[10px]">({matchedSecret.keyPrefix})</span>
                                                </div>
                                              ) : (
                                                <input 
                                                  type="password" 
                                                  placeholder="Raw value (Plain text, discouraged)" 
                                                  className="flex-1 px-2.5 py-1 bg-white border border-purple-200 rounded text-xs font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
                                                  value={ev.value}
                                                  onChange={(e) => updateMcpField('envVar', { index: idx, name: ev.name, val: e.target.value })}
                                                />
                                              )}
                                            </div>
                                          </div>

                                          <button 
                                            type="button" 
                                            onClick={() => updateMcpField('removeEnvVar', idx)}
                                            className="text-rose-600 hover:text-rose-800 text-lg font-bold px-1.5 self-center"
                                            title="Remove variable"
                                          >
                                            ×
                                          </button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {activeTab === 'request' && selectedTool?.config?.type !== 'mcp' && (
                  <div className="space-y-6">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Method</label>
                      <select 
                        value={getParsedSchema()?.api_schema?.method || 'GET'}
                        onChange={(e) => updateApiSchema('method', e.target.value)}
                        className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      >
                        <option value="GET">GET</option>
                        <option value="POST">POST</option>
                        <option value="PUT">PUT</option>
                        <option value="DELETE">DELETE</option>
                        <option value="PATCH">PATCH</option>
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">URL</label>
                      <DynamicVariableInput 
                        placeholder="https://api.example.com/v1/resource"
                        value={getParsedSchema()?.api_schema?.url || ''}
                        onChange={(e: any) => updateApiSchema('url', e.target.value)}
                        className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        wrapperClassName="w-full"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Content Type</label>
                      <input 
                        type="text" 
                        placeholder="application/json"
                        value={getParsedSchema()?.api_schema?.content_type || 'application/json'}
                        onChange={(e) => updateApiSchema('content_type', e.target.value)}
                        className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>

                    <div className="space-y-2 pt-4 border-t border-slate-100">
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-medium text-slate-700">Query Parameters</label>
                        <Button variant="ghost" size="sm" onClick={addQueryParam} className="h-7 text-xs">
                          <Plus className="w-3 h-3 mr-1" /> Add Param
                        </Button>
                      </div>
                      <div className="space-y-2">
                        {queryParams.length === 0 && (
                          <p className="text-sm text-slate-400 italic">No query parameters defined.</p>
                        )}
                        {queryParams.map((p: any, i: number) => (
                          <div key={i} className="flex items-center gap-2">
                            <input 
                              type="text" 
                              placeholder="Key" 
                              value={p.name}
                              onChange={(e) => updateQueryParam(i, 'name', e.target.value)}
                              className="w-1/3 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                            />
                            <select
                              value={p.valueType || 'manual'}
                              onChange={(e) => updateQueryParam(i, 'valueType', e.target.value)}
                              className="px-2 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                            >
                              <option value="manual">Manual</option>
                              <option value="vault">Vault Key</option>
                              <option value="pinned_response">Saved Response</option>
                              <option value="argument">Dynamic Variable</option>
                            </select>
                            {p.valueType === 'vault' ? (
                              <select 
                                value={p.value}
                                onChange={(e) => updateQueryParam(i, 'value', e.target.value)}
                                className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                              >
                                <option value="">Select Vault Secret...</option>
                                {vaultSecrets.map(secret => (
                                  <option key={secret.id} value={secret.id}>
                                    {secret.service} ({secret.keyPrefix})
                                  </option>
                                ))}
                              </select>
                            ) : p.valueType === 'pinned_response' ? (
                              <select 
                                value={p.value}
                                onChange={(e) => updateQueryParam(i, 'value', e.target.value)}
                                className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                              >
                                <option value="">Select Response Key...</option>
                                {pinnedResponse && getObjectKeys(pinnedResponse).map(k => (
                                  <option key={k} value={k}>{k}</option>
                                ))}
                              </select>
                            ) : p.valueType === 'argument' ? (
                              <select 
                                value={p.value}
                                onChange={(e) => updateQueryParam(i, 'value', e.target.value)}
                                className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                              >
                                <option value="">Select Dynamic Variable...</option>
                                {variables.map(v => (
                                  <option key={v.id} value={v.key}>{v.key}</option>
                                ))}
                              </select>
                            ) : (
                              <DynamicVariableInput 
                                placeholder="Value" 
                                value={p.value}
                                onChange={(e: any) => updateQueryParam(i, 'value', e.target.value)}
                                className="px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                                wrapperClassName="flex-1"
                              />
                            )}
                            <button onClick={() => removeQueryParam(i)} className="text-slate-400 hover:text-rose-500 p-1">
                              &times;
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2 pt-4 border-t border-slate-100">
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-medium text-slate-700">Headers</label>
                        <Button variant="ghost" size="sm" onClick={addHeader} className="h-7 text-xs">
                          <Plus className="w-3 h-3 mr-1" /> Add Header
                        </Button>
                      </div>
                      <div className="space-y-2">
                        {headers.length === 0 && (
                          <p className="text-sm text-slate-400 italic">No headers defined.</p>
                        )}
                        {headers.map((h: any, i: number) => (
                          <div key={i} className="flex items-center gap-2">
                            <input 
                              type="text" 
                              placeholder="Key" 
                              value={h.name}
                              onChange={(e) => updateHeader(i, 'name', e.target.value)}
                              className="w-1/3 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                            />
                            <select
                              value={h.valueType || 'manual'}
                              onChange={(e) => updateHeader(i, 'valueType', e.target.value)}
                              className="px-2 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                            >
                              <option value="manual">Manual</option>
                              <option value="vault">Vault Key</option>
                              <option value="pinned_response">Saved Response</option>
                              <option value="argument">Dynamic Variable</option>
                            </select>
                            {h.valueType === 'vault' ? (
                              <select 
                                value={h.value}
                                onChange={(e) => updateHeader(i, 'value', e.target.value)}
                                className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                              >
                                <option value="">Select Vault Secret...</option>
                                {vaultSecrets.map(secret => (
                                  <option key={secret.id} value={secret.id}>
                                    {secret.service} ({secret.keyPrefix})
                                  </option>
                                ))}
                              </select>
                            ) : h.valueType === 'pinned_response' ? (
                              <select 
                                value={h.value}
                                onChange={(e) => updateHeader(i, 'value', e.target.value)}
                                className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                              >
                                <option value="">Select Response Key...</option>
                                {pinnedResponse && getObjectKeys(pinnedResponse).map(k => (
                                  <option key={k} value={k}>{k}</option>
                                ))}
                              </select>
                            ) : h.valueType === 'argument' ? (
                              <select 
                                value={h.value}
                                onChange={(e) => updateHeader(i, 'value', e.target.value)}
                                className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                              >
                                <option value="">Select Dynamic Variable...</option>
                                {variables.map(v => (
                                  <option key={v.id} value={v.key}>{v.key}</option>
                                ))}
                              </select>
                            ) : (
                              <DynamicVariableInput 
                                placeholder="Value" 
                                value={h.value}
                                onChange={(e: any) => updateHeader(i, 'value', e.target.value)}
                                className="px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                                wrapperClassName="flex-1"
                              />
                            )}
                            <button onClick={() => removeHeader(i)} className="text-slate-400 hover:text-rose-500 p-1">
                              &times;
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                    
                    <div className="space-y-2 pt-4 border-t border-slate-100">
                      <div className="flex items-center justify-between">
                        <div>
                          <label className="text-sm font-medium text-slate-700">Request Body Schema</label>
                          <p className="text-xs text-slate-500">Construct JSON payload fields.</p>
                        </div>
                        <Button variant="ghost" size="sm" onClick={addRequestBodyParam} className="h-7 text-xs">
                          <Plus className="w-3 h-3 mr-1" /> Add Field
                        </Button>
                      </div>
                      <div className="space-y-2">
                        {!Array.isArray(requestBodyParams) || requestBodyParams.length === 0 ? (
                          <p className="text-sm text-slate-400 italic">No body parameters defined.</p>
                        ) : (
                          requestBodyParams.map((p: any, i: number) => (
                            <div key={i} className="flex items-center gap-2">
                              <input 
                                type="text" 
                                placeholder="Key (e.g. user.name)" 
                                value={p.name}
                                onChange={(e) => updateRequestBodyParam(i, 'name', e.target.value)}
                                className="w-1/3 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                              />
                              <select
                                value={p.valueType || 'manual'}
                                onChange={(e) => updateRequestBodyParam(i, 'valueType', e.target.value)}
                                className="px-2 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                              >
                                <option value="manual">Manual</option>
                                <option value="vault">Vault Key</option>
                                <option value="pinned_response">Saved Response</option>
                                <option value="argument">Dynamic Variable</option>
                              </select>
                              {p.valueType === 'vault' ? (
                                <select 
                                  value={p.value}
                                  onChange={(e) => updateRequestBodyParam(i, 'value', e.target.value)}
                                  className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                                >
                                  <option value="">Select Vault Secret...</option>
                                  {vaultSecrets.map(secret => (
                                    <option key={secret.id} value={secret.id}>
                                      {secret.service} ({secret.keyPrefix})
                                    </option>
                                  ))}
                                </select>
                              ) : p.valueType === 'pinned_response' ? (
                                <select 
                                  value={p.value}
                                  onChange={(e) => updateRequestBodyParam(i, 'value', e.target.value)}
                                  className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                                >
                                  <option value="">Select Response Key...</option>
                                  {pinnedResponse && getObjectKeys(pinnedResponse).map(k => (
                                    <option key={k} value={k}>{k}</option>
                                  ))}
                                </select>
                              ) : p.valueType === 'argument' ? (
                                <select 
                                  value={p.value}
                                  onChange={(e) => updateRequestBodyParam(i, 'value', e.target.value)}
                                  className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                                >
                                  <option value="">Select Dynamic Variable...</option>
                                  {variables.map(v => (
                                    <option key={v.id} value={v.key}>{v.key}</option>
                                  ))}
                                </select>
                              ) : (
                                <DynamicVariableInput 
                                  placeholder="Value" 
                                  value={p.value}
                                  onChange={(e: any) => updateRequestBodyParam(i, 'value', e.target.value)}
                                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                                  wrapperClassName="flex-1"
                                />
                              )}
                              <button onClick={() => removeRequestBodyParam(i)} className="text-slate-400 hover:text-rose-500 p-1">
                                &times;
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="w-1/2 flex flex-col gap-4">

            <Card className="flex-1 flex flex-col bg-[#0F111A] text-slate-300 border-slate-800">
              <CardHeader className="border-b border-slate-800 flex flex-row items-center justify-between py-3">
                <CardTitle className="text-slate-100 flex items-center gap-2 text-sm font-medium font-mono">
                  <FileJson className="w-4 h-4 text-emerald-400" />
                  {selectedTool?.config?.type === 'mcp' ? 'server.json' : 'parameters_schema.json'}
                </CardTitle>
              </CardHeader>
              <div className="flex-1 relative">
                {selectedTool?.config?.type === 'mcp' ? (
                  <DynamicVariableTextarea 
                    value={formServerJson}
                    onChange={(e: any) => setFormServerJson(e.target.value)}
                    className="w-full h-full font-mono text-sm p-6 focus:outline-none"
                    wrapperClassName="absolute inset-0 w-full h-full"
                    highlightClassName="text-slate-300"
                    spellCheck={false}
                  />
                ) : (
                  <DynamicVariableTextarea 
                    value={formSchema}
                    onChange={(e: any) => setFormSchema(e.target.value)}
                    className="w-full h-full font-mono text-sm p-6 focus:outline-none"
                    wrapperClassName="absolute inset-0 w-full h-full"
                    highlightClassName="text-slate-300"
                    spellCheck={false}
                  />
                )}
              </div>
            </Card>

            {selectedTool?.config?.type === 'mcp' && (
              <Card className="border-slate-200 shadow-sm shrink-0">
                <CardHeader className="py-3 border-b border-slate-100 bg-slate-50">
                  <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-slate-500" />
                    Authentication Setting
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 space-y-4">
                  <p className="text-xs text-slate-500">
                    If this MCP server requires an API Key to authenticate the connection, select it below.
                  </p>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Vault Secret</label>
                    <select
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-md text-sm text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      value={formVaultSecretId}
                      onChange={(e) => setFormVaultSecretId(e.target.value)}
                    >
                      <option value="">No Authentication Required</option>
                      {vaultSecrets.map(sec => {
                        const isExp = sec.isExpired || sec.tokenStatus === 'EXPIRED';
                        const isRev = sec.status === 'REVOKED';
                        const prefix = isExp ? '⚠️ [Expired] ' : isRev ? '🚫 [Revoked] ' : '🟢 [Active] ';
                        return (
                          <option key={sec.id} value={sec.id}>{prefix}{sec.service}</option>
                        );
                      })}
                    </select>
                  </div>
                </CardContent>
              </Card>
            )}

          </div>

      </div>
      )}
      {isEditing && (
        <div className="space-y-6">
          {(testResponse || pinnedResponse) && (
            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm">
              <CardHeader className="py-3 border-b border-slate-100 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-medium font-mono text-slate-900">
                  {testResponse ? 'Test Request & Response' : 'Pinned Response'}
                </CardTitle>
                <Button 
                  variant="secondary" 
                  size="sm" 
                  onClick={() => {
                    if (pinnedResponse && !testResponse) {
                      setPinnedResponse(null);
                    } else if (pinnedResponse && testResponse) {
                      setPinnedResponse(null);
                    } else {
                      setPinnedResponse(testResponse?.data || testResponse);
                    }
                  }}
                >
                  {pinnedResponse ? 'Unpin Response' : 'Pin Response'}
                </Button>
              </CardHeader>
              <CardContent className="p-0 flex flex-col">
                {testResponse?.request && (
                  <div className="border-b border-slate-100 bg-slate-50 p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${testResponse.request.method === "GET" ? "bg-blue-100 text-blue-700" : testResponse.request.method === "POST" ? "bg-emerald-100 text-emerald-700" : "bg-purple-100 text-purple-700"}`}>
                        {testResponse.request.method}
                      </span>
                      <span className="text-xs font-mono text-slate-700 break-all">{testResponse.request.url}</span>
                    </div>
                    {testResponse.request.body && Object.keys(testResponse.request.body).length > 0 && (
                      <div className="mt-2">
                        <span className="text-[10px] font-bold text-slate-500 uppercase">Request Body</span>
                        <pre className="mt-1 bg-white p-2 rounded border border-slate-200 text-[10px] font-mono overflow-auto max-h-32">
                          {JSON.stringify(testResponse.request.body, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
                <div className="p-4">
                  {testResponse?.response && (
                    <div className="mb-2 flex items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-500 uppercase">Response Status</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${testResponse.response.status >= 200 && testResponse.response.status < 300 ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                        {testResponse.response.status} {testResponse.response.statusText}
                      </span>
                    </div>
                  )}
                  <SmartJsonViewer 
                    data={testResponse?.response?.data || testResponse?.data || testResponse || pinnedResponse} 
                    maxHeight="max-h-[350px]"
                    title="API Response Payload"
                  />
                </div>
              </CardContent>

            </Card>
          )}

        </div>
      )}
        </div>
      </div>

      {/* Toast Notification for Re-auth & Credential updates */}
      {toolNotification && (
        <div className="fixed top-6 right-6 z-50 max-w-md w-full animate-in fade-in slide-in-from-top-4 duration-200">
          <div className={`p-4 rounded-2xl shadow-xl border flex items-start gap-3 backdrop-blur-md ${
            toolNotification.type === 'warning' 
              ? 'bg-amber-50/95 border-amber-300 text-amber-950 shadow-amber-500/10'
              : toolNotification.type === 'error'
              ? 'bg-rose-50/95 border-rose-300 text-rose-950 shadow-rose-500/10'
              : toolNotification.type === 'success'
              ? 'bg-emerald-50/95 border-emerald-300 text-emerald-950 shadow-emerald-500/10'
              : 'bg-blue-50/95 border-blue-300 text-blue-950 shadow-blue-500/10'
          }`}>
            <div className="mt-0.5 shrink-0">
              {toolNotification.type === 'warning' && <AlertTriangle className="w-5 h-5 text-amber-600" />}
              {toolNotification.type === 'error' && <AlertCircle className="w-5 h-5 text-rose-600" />}
              {toolNotification.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
              {toolNotification.type === 'info' && <Info className="w-5 h-5 text-blue-600" />}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-xs font-bold uppercase tracking-wider mb-1">{toolNotification.title}</h4>
              <p className="text-xs opacity-90 leading-relaxed">{toolNotification.message}</p>
              {toolNotification.action && (
                <button 
                  onClick={toolNotification.action.onClick}
                  className="mt-2 text-xs font-bold underline hover:opacity-80 transition-opacity flex items-center gap-1"
                >
                  {toolNotification.action.label} <ArrowRight className="w-3 h-3 inline" />
                </button>
              )}
            </div>
            <button 
              onClick={() => setToolNotification(null)}
              className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-black/5 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Manual API Key / Credential Re-authentication Modal */}
      {showApiKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                  <KeyRound className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-900 text-base">Re-authenticate Integration</h3>
              </div>
              <button 
                onClick={() => setShowApiKeyModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Enter or update the API Key / Bearer Token for <strong>{selectedTool?.config?.integrationName || selectedTool?.name}</strong>. This credential will be stored in your encrypted Vault and marked Active.
            </p>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">API Key / Secret Token</label>
              <div className="relative">
                <input
                  type={showManualKey ? 'text' : 'password'}
                  value={manualApiKey}
                  onChange={(e) => setManualApiKey(e.target.value)}
                  placeholder="e.g. sk_live_... or token"
                  className="w-full pl-3 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowManualKey(!showManualKey)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                >
                  {showManualKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {selectedTool?.config?.integrationName && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowApiKeyModal(false);
                    setSelectedIntegration(selectedTool.config?.integrationName || selectedTool.name);
                    setIntegrationModalOpen(true);
                  }}
                  className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  Configure multi-field connection settings <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button variant="ghost" size="sm" onClick={() => setShowApiKeyModal(false)}>
                Cancel
              </Button>
              <Button 
                variant="primary" 
                size="sm" 
                onClick={handleSaveManualApiKey}
                disabled={!manualApiKey.trim()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
              >
                Save &amp; Link Credential
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Google Cloud OAuth Credentials Modal */}
      <GoogleCredentialsModal
        isOpen={showGoogleModal}
        onClose={() => setShowGoogleModal(false)}
        onSuccess={() => {
          handleReauthenticateIntegration();
        }}
      />
    </div>
  );
}
