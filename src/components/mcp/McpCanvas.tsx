import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { 
  ArrowLeft, Play, Save, Share2, Settings, Server, Bot, Cpu, Database, 
  Wrench, Globe, Plus, X, Check, Sparkles, ZoomIn, ZoomOut, Maximize2,
  Trash2, Sliders, ExternalLink, Code2, AlertCircle, Move, MousePointer, 
  ChevronDown, ChevronUp, ChevronRight, CheckCircle2, FileCode, CheckSquare, Square, 
  Zap, Key, Terminal, Copy, Shield, Layers, HelpCircle, Network, Search,
  Lock, Unlock, RefreshCw, Layers2, Eye, SlidersHorizontal, CheckCircle, Info,
  PowerOff, FileText
} from 'lucide-react';
import { getTypeIcon } from '../../utils/icons';
import { SYSTEM_MCP_TOOLS, SYSTEM_MCP_CATEGORIES, SystemMcpToolDef } from '../../utils/systemMcpTools';
import { McpToolPickerModal } from './McpToolPickerModal';
import { McpConfigExportModal } from './McpConfigExportModal';
import { TestAndDeploySidebar } from '../ui/Modals/TestAndDeploySidebar';
import { McpSettingsModal } from './McpSettingsModal';
import { SkillsEditorModal } from '../common/SkillsEditorModal';
import { generateMcpSkillsMarkdown } from '../../utils/mcpSkillsHelper';
import { getIntegrationKeyAndName, groupToolsByIntegration } from '../../utils/schemaHelper';

const getBezierPath = (x1: number, y1: number, x2: number, y2: number) => {
  const dx = Math.max(60, Math.abs(x2 - x1) * 0.45);
  const cx1 = x1 + (x2 >= x1 ? dx : -dx);
  const cx2 = x2 - (x2 >= x1 ? dx : -dx);
  return `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`;
};

export const AUTOMATION_ACTION_OPTIONS = [
  {
    key: 'execute',
    name: 'Execute Automation (Zero Token)',
    method: 'POST',
    endpoint: '/api/automations/{id}/execute',
    toolSuffix: 'POST /api/automations/{id}/execute',
    badge: 'POST /execute',
    color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    methodColor: 'bg-emerald-600 text-white',
    description: 'Deterministically execute an automation flow with input arguments. Evaluates step bindings, runs tools/code, and returns the final output.',
    params: 'id (string, required)'
  },
  {
    key: 'details',
    name: 'Get Automation Details',
    method: 'GET',
    endpoint: '/api/automations/{id}',
    toolSuffix: 'GET /api/automations/{id}',
    badge: 'GET /{id}',
    color: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    methodColor: 'bg-blue-600 text-white',
    description: 'Retrieve full details, steps, parameter bindings, and trigger settings for an automation flow.',
    params: 'id (string, required)'
  },
  {
    key: 'runs',
    name: 'Get Automation Execution Runs',
    method: 'GET',
    endpoint: '/api/automations/{id}/runs',
    toolSuffix: 'GET /api/automations/{id}/runs',
    badge: 'GET /runs',
    color: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
    methodColor: 'bg-indigo-600 text-white',
    description: 'Retrieve execution run logs, history, and status for this automation flow.',
    params: 'id (string, required)'
  },
  {
    key: 'toggle',
    name: 'Toggle Automation Active/Draft State',
    method: 'POST',
    endpoint: '/api/automations/{id}/toggle',
    toolSuffix: 'POST /api/automations/{id}/toggle',
    badge: 'POST /toggle',
    color: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    methodColor: 'bg-purple-600 text-white',
    description: 'Enable or disable the automation schedule and active triggers.',
    params: 'id (string, required)'
  },
  {
    key: 'steps',
    name: 'Get Automation Steps',
    method: 'GET',
    endpoint: '/api/automations/{id}/steps',
    toolSuffix: 'GET /api/automations/{id}/steps',
    badge: 'GET /steps',
    color: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    methodColor: 'bg-cyan-600 text-white',
    description: 'Get individual configured step details and action schemas.',
    params: 'id (string, required)'
  },
  {
    key: 'execute_step',
    name: 'Execute Single Step (Atomic)',
    method: 'POST',
    endpoint: '/api/automations/{id}/steps/{stepId}/execute',
    toolSuffix: 'POST /steps/{stepId}/execute',
    badge: 'POST /steps/{stepId}/execute',
    color: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    methodColor: 'bg-amber-600 text-white',
    description: 'Execute an isolated step with provided input without executing the entire workflow.',
    params: 'id (string, required), stepId (string, required)'
  },
  {
    key: 'test',
    name: 'Run Automation Test (Dry-Run)',
    method: 'POST',
    endpoint: '/api/automations/{id}/test',
    toolSuffix: 'POST /api/automations/{id}/test',
    badge: 'POST /test',
    color: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
    methodColor: 'bg-orange-600 text-white',
    description: 'Run a dry-run test execution for this automation workflow to verify step bindings and outputs.',
    params: 'id (string, required)'
  }
];

interface McpCanvasProps {
  server: any;
  onSaveServer: (updatedServer: any) => Promise<void>;
  onBackToList: () => void;
  onNavigateView?: (view: string) => void;
  onNavigateToTools?: () => void;
}

export function McpCanvas({
  server: initialServer,
  onSaveServer,
  onBackToList,
  onNavigateView,
  onNavigateToTools
}: McpCanvasProps) {
  const [server, setServer] = useState<any>({ ...initialServer });
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = useRef(false);

  useEffect(() => {
    if (initialServer) {
      setServer((prev: any) => ({
        ...prev,
        ...initialServer,
        id: initialServer.id || prev.id
      }));
    }
  }, [initialServer]);

  // Modal / Drawer Toggles
  const [toolPickerOpen, setToolPickerOpen] = useState(false);
  const [toolPickerTab, setToolPickerTab] = useState<'integrations' | 'mcp' | 'webhook' | 'agents' | 'kb' | 'automations' | 'web_search'>('integrations');
  const [configExportOpen, setConfigExportOpen] = useState(false);
  const [testDrawerOpen, setTestDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [skillsModalOpen, setSkillsModalOpen] = useState(false);
  const [apiKeyDropdownOpen, setApiKeyDropdownOpen] = useState(false);

  // Copied indicator
  const [copiedEndpoint, setCopiedEndpoint] = useState<string | null>(null);

  // Search & Category Filters for Master Tools Node
  const [masterSearch, setMasterSearch] = useState('');
  const [masterCategory, setMasterCategory] = useState<string>('all');

  // Automation Allowed Actions Drawer / Popover
  const [editingAutomationActionsId, setEditingAutomationActionsId] = useState<string | null>(null);

  // Data fetching
  const [availableTools, setAvailableTools] = useState<any[]>([]);
  const [availableKBs, setAvailableKBs] = useState<any[]>([]);
  const [availableAgents, setAvailableAgents] = useState<any[]>([]);
  const [availableAutomations, setAvailableAutomations] = useState<any[]>([]);
  const [apiKeys, setApiKeys] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
    const headers = { 'Authorization': `Bearer ${token}` };

    fetch('/api/tools?includeSubTools=true', { headers })
      .then(r => r.ok ? r.json() : [])
      .then(d => setAvailableTools(Array.isArray(d) ? d : []))
      .catch(() => {});

    fetch('/api/kb', { headers })
      .then(r => r.ok ? r.json() : [])
      .then(d => setAvailableKBs(Array.isArray(d) ? d : []))
      .catch(() => {});

    fetch('/api/agents', { headers })
      .then(r => r.ok ? r.json() : [])
      .then(d => setAvailableAgents(Array.isArray(d) ? d : []))
      .catch(() => {});

    fetch('/api/automations', { headers })
      .then(r => r.ok ? r.json() : [])
      .then(d => setAvailableAutomations(Array.isArray(d) ? d : []))
      .catch(() => {});

    fetch('/api/keys', { headers })
      .then(r => r.ok ? r.json() : [])
      .then(d => setApiKeys(Array.isArray(d) ? d.filter((k: any) => k.name !== 'Internal System Key') : []))
      .catch(() => {});
  }, []);

  // Canvas Zoom & Pan
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [isSpacePressed, setIsSpacePressed] = useState(false);

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;

  const isPanningRef = useRef(false);
  const panStartRef = useRef({ mouseX: 0, mouseY: 0, panX: 0, panY: 0 });

  // 7 Freely Movable Attachment Nodes + Gateway + API Key + Core Server Node + Master Node
  const [gatewayPos, setGatewayPos] = useState(server.config?.canvasLayout?.gatewayPosition || { x: 40, y: 100 });
  const [apiKeyPos, setApiKeyPos] = useState(server.config?.canvasLayout?.apiKeyPosition || { x: 40, y: 440 });
  const [corePos, setCorePos] = useState(server.config?.canvasLayout?.serverPosition || { x: 420, y: 160 });

  // 7 Independent Category Node Positions (freely draggable)
  const [integrationsPos, setIntegrationsPos] = useState(server.config?.canvasLayout?.integrationsPosition || { x: 920, y: 40 });
  const [mcpClientsPos, setMcpClientsPos] = useState(server.config?.canvasLayout?.mcpClientsPosition || { x: 920, y: 320 });
  const [automationsPos, setAutomationsPos] = useState(server.config?.canvasLayout?.automationsPosition || { x: 920, y: 600 });
  const [kbsPos, setKbsPos] = useState(server.config?.canvasLayout?.kbsPosition || { x: 920, y: 920 });
  const [agentsPos, setAgentsPos] = useState(server.config?.canvasLayout?.agentsPosition || { x: 1380, y: 40 });
  const [webSearchPos, setWebSearchPos] = useState(server.config?.canvasLayout?.webSearchPosition || { x: 1380, y: 320 });
  const [webhooksPos, setWebhooksPos] = useState(server.config?.canvasLayout?.webhooksPosition || { x: 1380, y: 600 });
  const [masterToolsPos, setMasterToolsPos] = useState(server.config?.canvasLayout?.masterToolsPosition || { x: 1380, y: 920 });

  const [draggingNode, setDraggingNode] = useState<string | null>(null);

  const draggingNodeRef = useRef<{
    nodeType: string;
    startMouseX: number;
    startMouseY: number;
    startNodeX: number;
    startNodeY: number;
    zoom: number;
  } | null>(null);

  const origin = window.location.origin;
  const sseUrl = `${origin}/api/mcp/${server.id}/sse`;
  const httpUrl = `${origin}/api/mcp/${server.id}/http`;

  // Selected API Key logic
  const serverConfig = (server.config || {}) as any;
  const designatedKeyId = serverConfig.selectedApiKeyId || '';
  const enforceSpecificApiKey = Boolean(serverConfig.enforceSpecificApiKey);

  const selectedApiKeyObject = useMemo(() => {
    if (!designatedKeyId) return null;
    return apiKeys.find((k: any) => k.id === designatedKeyId) || null;
  }, [apiKeys, designatedKeyId]);

  const handleSelectApiKey = (keyId: string) => {
    const keyObj = apiKeys.find((k: any) => k.id === keyId);
    const updated = {
      ...server,
      config: {
        ...serverConfig,
        selectedApiKeyId: keyId,
        selectedApiKeyName: keyObj ? keyObj.name : '',
        selectedApiKeyHash: keyObj ? (keyObj.keyHash || keyObj.token) : '',
        enforceSpecificApiKey: keyId ? true : false
      }
    };
    setServer(updated);
    setHasUnsavedChanges(true);
  };

  const handleToggleEnforceApiKey = (enforce: boolean) => {
    const updated = {
      ...server,
      config: {
        ...serverConfig,
        enforceSpecificApiKey: enforce
      }
    };
    setServer(updated);
    setHasUnsavedChanges(true);
  };

  // Master System Gateway state & active tools
  const isMasterEnabled = Boolean(
    server.config?.isMasterServer || 
    server.config?.systemMcpEnabled || 
    server.isMasterServer || 
    server.id === 'master'
  );

  const enabledSystemTools = useMemo(() => {
    if (Array.isArray(server.config?.enabledSystemTools)) {
      return server.config.enabledSystemTools;
    }
    return isMasterEnabled ? SYSTEM_MCP_TOOLS.map(t => t.name) : [];
  }, [server.config?.enabledSystemTools, isMasterEnabled]);

  const filteredMasterTools = useMemo(() => {
    const q = masterSearch.toLowerCase().trim();
    return SYSTEM_MCP_TOOLS.filter(t => {
      const matchCat = masterCategory === 'all' || t.category === masterCategory;
      const matchQuery = !q || 
        t.name.toLowerCase().includes(q) || 
        t.label.toLowerCase().includes(q) || 
        t.description.toLowerCase().includes(q) || 
        t.categoryLabel.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [masterSearch, masterCategory]);

  const handleToggleMasterTool = (toolName: string) => {
    const current = [...enabledSystemTools];
    const next = current.includes(toolName)
      ? current.filter(t => t !== toolName)
      : [...current, toolName];

    const updated = {
      ...server,
      config: {
        ...server.config,
        isMasterServer: true,
        systemMcpEnabled: true,
        enabledSystemTools: next
      }
    };
    setServer(updated);
    setHasUnsavedChanges(true);
  };

  const handleSelectAllMasterTools = () => {
    const updated = {
      ...server,
      config: {
        ...server.config,
        isMasterServer: true,
        systemMcpEnabled: true,
        enabledSystemTools: SYSTEM_MCP_TOOLS.map(t => t.name)
      }
    };
    setServer(updated);
    setHasUnsavedChanges(true);
  };

  const handleDeselectAllMasterTools = () => {
    const updated = {
      ...server,
      config: {
        ...server.config,
        enabledSystemTools: []
      }
    };
    setServer(updated);
    setHasUnsavedChanges(true);
  };

  const handleEnableMasterMode = () => {
    const updated = {
      ...server,
      config: {
        ...server.config,
        isMasterServer: true,
        systemMcpEnabled: true,
        enabledSystemTools: SYSTEM_MCP_TOOLS.map(t => t.name)
      }
    };
    setServer(updated);
    setHasUnsavedChanges(true);
  };

  const handleDisableMasterMode = () => {
    const updated = {
      ...server,
      config: {
        ...server.config,
        isMasterServer: false,
        systemMcpEnabled: false,
        enabledSystemTools: []
      }
    };
    setServer(updated);
    setHasUnsavedChanges(true);
  };

  // Helper for per-automation allowed actions
  const getAutomationAllowedActions = (autoId: string): string[] => {
    const cleanId = autoId.replace(/^auto_/, '').split('__')[0];
    const settings = server.config?.automationActionSettings || {};
    if (Array.isArray(settings[cleanId])) return settings[cleanId];
    if (Array.isArray(settings[autoId])) return settings[autoId];
    if (server.config?.automationConfigs?.[cleanId]?.allowedActions) return server.config.automationConfigs[cleanId].allowedActions;
    return ['execute', 'details', 'runs']; // default allowed actions
  };

  const handleToggleAutomationAction = (autoId: string, actionKey: string) => {
    const cleanId = autoId.replace(/^auto_/, '').split('__')[0];
    const currentActions = getAutomationAllowedActions(cleanId);
    const nextActions = currentActions.includes(actionKey)
      ? currentActions.filter(a => a !== actionKey)
      : [...currentActions, actionKey];

    const updated = {
      ...server,
      config: {
        ...server.config,
        automationActionSettings: {
          ...(server.config?.automationActionSettings || {}),
          [cleanId]: nextActions
        }
      }
    };
    setServer(updated);
    setHasUnsavedChanges(true);
  };

  const handleSetAllAutomationActions = (autoId: string, actions: string[]) => {
    const cleanId = autoId.replace(/^auto_/, '').split('__')[0];
    const updated = {
      ...server,
      config: {
        ...server.config,
        automationActionSettings: {
          ...(server.config?.automationActionSettings || {}),
          [cleanId]: actions
        }
      }
    };
    setServer(updated);
    setHasUnsavedChanges(true);
  };

  // Group currently attached tools into categories
  const attachedCategorized = useMemo(() => {
    const selectedIds = (server.tools || []) as string[];
    
    const integrations: any[] = [];
    const mcpClients: any[] = [];
    const webhooks: any[] = [];
    const agents: any[] = [];
    const kbs: any[] = [];
    const webSearch: any[] = [];
    const automations: any[] = [];

    const toolMap = new Map<string, any>();
    availableTools.forEach(t => {
      if (t.id) toolMap.set(t.id, t);
      if (t.name) toolMap.set(t.name, t);
    });

    for (const id of selectedIds) {
      if (
        id === 'search_web' || 
        id === 'fetch_url' || 
        id.startsWith('sys_')
      ) {
        const found = SYSTEM_MCP_TOOLS.find(t => t.name === id);
        webSearch.push(found || { name: id, label: id.replace(/_/g, ' ') });
        continue;
      }

      if (id.startsWith('auto_') || id.startsWith('run_automation_') || id.startsWith('get_automation_status_') || availableAutomations.some(a => a.id === id)) {
        const cleanAutoId = id.replace(/^auto_/, '').split('__')[0];
        const matchedAuto = availableAutomations.find(a => a.id === cleanAutoId || a.id === id);
        const allowedActions = getAutomationAllowedActions(cleanAutoId);

        automations.push({
          id,
          cleanId: cleanAutoId,
          name: matchedAuto ? matchedAuto.name : id.replace(/^run_automation_/, '').replace(/^get_automation_status_/, '').replace(/_/g, ' '),
          description: matchedAuto?.description,
          stepCount: matchedAuto?.steps?.length || 0,
          allowedActions,
          operation: id.includes('__status') || id.startsWith('get_automation_status_') ? 'Status & Logs' : 'Execute Workflow'
        });
        continue;
      }

      if (id.startsWith('agent_') || availableAgents.some(a => a.id === id || `agent_${a.id}` === id)) {
        const cleanAgentId = id.replace(/^agent_/, '');
        const matchedAgent = availableAgents.find(a => a.id === cleanAgentId || a.id === id);
        agents.push({
          id,
          name: matchedAgent ? matchedAgent.name : `Agent (${cleanAgentId})`,
          description: matchedAgent?.description
        });
        continue;
      }

      if (id.startsWith('query_kb_') || availableKBs.some(k => k.id === id || `kb_${k.name}` === id)) {
        const cleanKbId = id.replace(/^query_kb_/, '').replace(/^kb_/, '');
        const matchedKb = availableKBs.find(k => k.id === cleanKbId || k.name === cleanKbId || k.id === id);
        kbs.push({
          id,
          name: matchedKb ? (matchedKb.name || matchedKb.title) : `KB: ${cleanKbId}`,
          description: matchedKb?.description
        });
        continue;
      }

      const baseToolId = id.includes('__') ? id.split('__')[0] : id;
      const actionSuffix = id.includes('__') ? id.split('__').slice(1).join('__') : '';
      const resolvedMeta = (server as any).resolvedToolMeta?.[baseToolId] || (server as any).resolvedToolMeta?.[id];
      const toolObj = toolMap.get(id) || toolMap.get(baseToolId) || (resolvedMeta ? {
        id,
        name: actionSuffix ? actionSuffix.replace(/_/g, ' ') : resolvedMeta.displayName,
        displayName: actionSuffix ? actionSuffix.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) : resolvedMeta.displayName,
        config: {
          type: resolvedMeta.iconType === 'mcp' ? 'mcp_subtool' : 'activepieces_subtool',
          integrationName: resolvedMeta.key
        }
      } : { id, name: id });
      const tConfig = toolObj.config || {};
      const tName = toolObj.name || id || '';
      const intMeta = getIntegrationKeyAndName(toolObj);

      const isCustomWebhook =
        toolObj.type === 'custom_tool' ||
        toolObj.type === 'webhook' ||
        toolObj.type === 'custom_api' ||
        tConfig.type === 'custom_tool' ||
        tConfig.type === 'webhook' ||
        tConfig.type === 'custom_api' ||
        Boolean(tConfig.url) ||
        Boolean(tConfig.webhookUrl) ||
        Boolean(toolObj.url) ||
        Boolean(toolObj.webhookUrl);

      if (isCustomWebhook) {
        webhooks.push({
          id,
          name: toolObj.displayName || tName,
          description: toolObj.description || 'Custom Endpoint'
        });
      } else if (
        tConfig.type === 'mcp_subtool' || 
        tConfig.type === 'mcp' || 
        tName.startsWith('mcp_') || 
        tName.startsWith('MCP_Client_') ||
        id.startsWith('mcp_')
      ) {
        mcpClients.push({
          id,
          name: toolObj.displayName || tName,
          description: toolObj.description
        });
      } else if (
        intMeta ||
        resolvedMeta?.iconType === 'integration' ||
        tConfig.type === 'activepieces_subtool' ||
        tConfig.type === 'activepieces_app' ||
        tConfig.type === 'activepieces' ||
        tConfig.type === 'integration' ||
        tConfig.type === 'oauth' ||
        tConfig.isIntegration === true ||
        Boolean(tConfig.integrationName) ||
        tName.startsWith('integration_') ||
        id.startsWith('integration_') ||
        (tName.includes('__') && !tName.startsWith('mcp_') && !tName.startsWith('MCP_Client_'))
      ) {
        const cleanSubToolName = (toolObj.id === baseToolId && actionSuffix)
          ? actionSuffix.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())
          : (toolObj.displayName || tName);
        integrations.push({
          id,
          name: cleanSubToolName,
          description: toolObj.description,
          integrationName: intMeta?.key || resolvedMeta?.key || tConfig.integrationName || tName.split('__')[0] || 'integration',
          integrationDisplayName: intMeta?.displayName || resolvedMeta?.displayName || tConfig.integrationName || 'Integration',
          rawTool: toolObj
        });
      } else {
        webhooks.push({
          id,
          name: toolObj.displayName || tName,
          description: toolObj.description || 'Custom Endpoint'
        });
      }
    }

    const groupedIntegrations = groupToolsByIntegration(integrations);
    const totalCount = integrations.length + mcpClients.length + webhooks.length + agents.length + kbs.length + automations.length + webSearch.length + (isMasterEnabled ? enabledSystemTools.length : 0);

    return {
      integrations,
      groupedIntegrations,
      mcpClients,
      webhooks,
      agents,
      kbs,
      automations,
      webSearch,
      totalCount
    };
  }, [server.tools, availableTools, availableKBs, availableAgents, availableAutomations, enabledSystemTools, isMasterEnabled, server.config?.automationActionSettings]);

  const handleToggleTool = (toolId: string) => {
    const current = (server.tools || []) as string[];
    const next = current.includes(toolId)
      ? current.filter(id => id !== toolId)
      : [...current, toolId];

    setServer({
      ...server,
      tools: next
    });
    setHasUnsavedChanges(true);
  };

  const handleRemoveTool = (toolId: string) => {
    const current = (server.tools || []) as string[];
    setServer({
      ...server,
      tools: current.filter(id => id !== toolId)
    });
    setHasUnsavedChanges(true);
  };

  const handleSelectAllTools = (toolIds: string[]) => {
    const current = new Set((server.tools || []) as string[]);
    toolIds.forEach(id => current.add(id));
    setServer({
      ...server,
      tools: Array.from(current)
    });
    setHasUnsavedChanges(true);
  };

  const handleDeselectAllTools = (toolIds: string[]) => {
    const toRemove = new Set(toolIds);
    const current = (server.tools || []) as string[];
    setServer({
      ...server,
      tools: current.filter(id => !toRemove.has(id))
    });
    setHasUnsavedChanges(true);
  };

  const openPickerForCategory = (tab: 'integrations' | 'mcp' | 'webhook' | 'agents' | 'kb' | 'automations' | 'web_search') => {
    setToolPickerTab(tab);
    setToolPickerOpen(true);
  };

  const handleSave = async () => {
    if (isSavingRef.current || isSaving) return;
    isSavingRef.current = true;
    setIsSaving(true);
    try {
      const updatedLayout = {
        gatewayPosition: gatewayPos,
        apiKeyPosition: apiKeyPos,
        serverPosition: corePos,
        integrationsPosition: integrationsPos,
        mcpClientsPosition: mcpClientsPos,
        automationsPosition: automationsPos,
        kbsPosition: kbsPos,
        agentsPosition: agentsPos,
        webSearchPosition: webSearchPos,
        webhooksPosition: webhooksPos,
        masterToolsPosition: masterToolsPos
      };
      const serverToSave = {
        ...server,
        config: {
          ...server.config,
          canvasLayout: updatedLayout
        }
      };
      const saved: any = await onSaveServer(serverToSave);
      if (saved && typeof saved === 'object' && saved.id) {
        setServer((prev: any) => ({ ...prev, ...serverToSave, id: saved.id }));
      }
      setHasUnsavedChanges(false);
    } catch (err) {
      console.error('Failed to save MCP server:', err);
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };

  // Node Dragging Start
  const handleMouseDownNode = (e: React.MouseEvent, nodeType: string) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea, select, a, [role="button"], .no-drag')) {
      return;
    }

    e.stopPropagation();
    let startX = 0;
    let startY = 0;
    if (nodeType === 'gateway') { startX = gatewayPos.x; startY = gatewayPos.y; }
    else if (nodeType === 'apiKey') { startX = apiKeyPos.x; startY = apiKeyPos.y; }
    else if (nodeType === 'core') { startX = corePos.x; startY = corePos.y; }
    else if (nodeType === 'integrations') { startX = integrationsPos.x; startY = integrationsPos.y; }
    else if (nodeType === 'mcpClients') { startX = mcpClientsPos.x; startY = mcpClientsPos.y; }
    else if (nodeType === 'automations') { startX = automationsPos.x; startY = automationsPos.y; }
    else if (nodeType === 'kbs') { startX = kbsPos.x; startY = kbsPos.y; }
    else if (nodeType === 'agents') { startX = agentsPos.x; startY = agentsPos.y; }
    else if (nodeType === 'webSearch') { startX = webSearchPos.x; startY = webSearchPos.y; }
    else if (nodeType === 'webhooks') { startX = webhooksPos.x; startY = webhooksPos.y; }
    else if (nodeType === 'masterTools') { startX = masterToolsPos.x; startY = masterToolsPos.y; }

    draggingNodeRef.current = {
      nodeType,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startNodeX: startX,
      startNodeY: startY,
      zoom: zoomRef.current
    };
    setDraggingNode(nodeType);
  };

  // Canvas Mouse Down (Panning)
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea, select, a, [role="button"], .no-drag')) {
      return;
    }

    if (e.button === 0 || e.button === 1 || isSpacePressed) {
      if (e.button === 1 || isSpacePressed) {
        e.preventDefault();
      }
      isPanningRef.current = true;
      setIsPanning(true);
      panStartRef.current = {
        mouseX: e.clientX,
        mouseY: e.clientY,
        panX: panRef.current.x,
        panY: panRef.current.y
      };
    }
  };

  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (isPanningRef.current) {
        const dx = e.clientX - panStartRef.current.mouseX;
        const dy = e.clientY - panStartRef.current.mouseY;
        setPan({
          x: Math.round(panStartRef.current.panX + dx),
          y: Math.round(panStartRef.current.panY + dy)
        });
      } else if (draggingNodeRef.current) {
        const { nodeType, startMouseX, startMouseY, startNodeX, startNodeY, zoom: dragZoom } = draggingNodeRef.current;
        const dx = (e.clientX - startMouseX) / dragZoom;
        const dy = (e.clientY - startMouseY) / dragZoom;
        const newPos = {
          x: Math.round(startNodeX + dx),
          y: Math.round(startNodeY + dy)
        };

        if (nodeType === 'gateway') setGatewayPos(newPos);
        else if (nodeType === 'apiKey') setApiKeyPos(newPos);
        else if (nodeType === 'core') setCorePos(newPos);
        else if (nodeType === 'integrations') setIntegrationsPos(newPos);
        else if (nodeType === 'mcpClients') setMcpClientsPos(newPos);
        else if (nodeType === 'automations') setAutomationsPos(newPos);
        else if (nodeType === 'kbs') setKbsPos(newPos);
        else if (nodeType === 'agents') setAgentsPos(newPos);
        else if (nodeType === 'webSearch') setWebSearchPos(newPos);
        else if (nodeType === 'webhooks') setWebhooksPos(newPos);
        else if (nodeType === 'masterTools') setMasterToolsPos(newPos);

        setHasUnsavedChanges(true);
      }
    };

    const handleGlobalMouseUp = () => {
      if (isPanningRef.current) {
        isPanningRef.current = false;
        setIsPanning(false);
      }
      if (draggingNodeRef.current) {
        draggingNodeRef.current = null;
        setDraggingNode(null);
      }
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, []);

  // Wheel / Scroll Zoom & Pinch Zoom
  useEffect(() => {
    const el = canvasContainerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();

      const rect = el.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;

      if (e.ctrlKey || e.metaKey) {
        const zoomDelta = -e.deltaY * 0.008;
        const newZoom = Math.min(Math.max(0.3, zoomRef.current + zoomDelta), 2.5);

        const scaleChange = newZoom / zoomRef.current;
        const newPanX = pointerX - (pointerX - panRef.current.x) * scaleChange;
        const newPanY = pointerY - (pointerY - panRef.current.y) * scaleChange;

        setZoom(newZoom);
        setPan({ x: Math.round(newPanX), y: Math.round(newPanY) });
      } else {
        const newPanX = panRef.current.x - e.deltaX;
        const newPanY = panRef.current.y - e.deltaY;
        setPan({ x: Math.round(newPanX), y: Math.round(newPanY) });
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopiedEndpoint(type);
    setTimeout(() => setCopiedEndpoint(null), 2000);
  };

  const defaultSkillsMd = useMemo(() => {
    return generateMcpSkillsMarkdown(
      server,
      availableTools,
      availableKBs,
      availableAgents,
      availableAutomations
    );
  }, [server, availableTools, availableKBs, availableAgents, availableAutomations]);

  return (
    <div className="flex flex-col h-full w-full bg-slate-950 text-slate-100 overflow-hidden select-none">
      
      {/* Top Navbar */}
      <header className="h-16 px-6 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between z-30 shrink-0 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBackToList}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Back to MCP Servers"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Server className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white tracking-wide">{server.name || 'MCP Server'}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                  {server.id}
                </span>
              </div>
              <span className="text-[11px] text-slate-400">
                {attachedCategorized.totalCount} Capabilities & Endpoints Attached
              </span>
            </div>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {/* Header Deploy / Undeploy Action Button */}
          <button
            type="button"
            onClick={async () => {
              const isCurrentlyDeployed = serverConfig.isDeployed !== false;
              const nextDeployed = !isCurrentlyDeployed;
              const updated = {
                ...server,
                config: {
                  ...serverConfig,
                  isDeployed: nextDeployed
                }
              };
              setServer(updated);
              await onSaveServer(updated);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs ${
              serverConfig.isDeployed !== false
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/40'
                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-emerald-500/20 hover:text-emerald-300 hover:border-emerald-500/40'
            }`}
            title={serverConfig.isDeployed !== false ? 'Server is Live. Click to Undeploy' : 'Server is Draft. Click to Deploy Live'}
          >
            <span className={`w-2 h-2 rounded-full ${serverConfig.isDeployed !== false ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
            {serverConfig.isDeployed !== false ? 'Deployed (Live)' : 'Deploy Server'}
          </button>

          {/* View / Edit SKILLS.md Header Button */}
          <button
            type="button"
            onClick={() => setSkillsModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="View and customize SKILLS.md for this MCP server"
          >
            <FileText className="w-3.5 h-3.5 text-sky-400" />
            SKILLS.md
          </button>

          {/* Test Server - Opens Unified Test Panel */}
          <button
            type="button"
            onClick={() => setTestDrawerOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Open Test Panel"
          >
            <Play className="w-3.5 h-3.5 text-emerald-400" />
            Test Panel
          </button>

          <button
            type="button"
            onClick={() => setConfigExportOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileCode className="w-3.5 h-3.5 text-indigo-400" />
            Export Config
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Server Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <div className="h-4 w-px bg-slate-800 mx-1" />

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || !hasUnsavedChanges}
            className={`px-4 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer ${
              hasUnsavedChanges 
                ? 'bg-indigo-600 hover:bg-indigo-500 text-white ring-1 ring-indigo-400/50' 
                : 'bg-slate-800 text-slate-400 border border-slate-700'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving ? 'Saving...' : hasUnsavedChanges ? 'Save Changes' : 'Saved'}
          </button>
        </div>
      </header>

      {/* Main Full-Width Canvas Area */}
      <div 
        ref={canvasContainerRef}
        onMouseDown={handleCanvasMouseDown}
        className={`flex-1 relative overflow-hidden bg-radial from-slate-900/70 to-slate-950 ${
          isPanning || isSpacePressed ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, rgba(255,255,255,0.06) 1px, transparent 0)`,
          backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`
        }}
      >
        {/* Canvas Controls */}
        <div className="absolute bottom-6 left-6 z-20 flex items-center gap-1.5 p-1.5 rounded-xl bg-slate-900/90 border border-slate-800 backdrop-blur-md shadow-xl text-xs">
          <button
            type="button"
            onClick={() => setZoom(z => Math.min(2, z + 0.1))}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <span className="text-[11px] font-mono text-slate-300 px-1 min-w-[40px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom(z => Math.max(0.4, z - 0.1))}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            title="Reset View"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {/* Scalable & Pannable Viewport */}
        <div
          className="w-full h-full absolute inset-0 origin-top-left"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transition: isPanning ? 'none' : 'transform 0.05s ease-out'
          }}
        >
          {/* SVG Connection Lines — 7 DISTINCT STRINGS WITH VIBRANT COLOR GRADIENTS */}
          <svg className="w-full h-full absolute inset-0 pointer-events-none z-0 overflow-visible" style={{ overflow: 'visible' }}>
            <defs>
              <linearGradient id="grad_gateway" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#a855f7" stopOpacity="0.8" />
              </linearGradient>

              <linearGradient id="grad_apiKey" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0.8" />
              </linearGradient>

              <linearGradient id="grad_integrations" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="grad_mcpClients" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#a855f7" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="grad_automations" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="grad_kbs" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="grad_agents" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="grad_webSearch" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="grad_webhooks" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="grad_masterTools" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#e11d48" stopOpacity="0.9" />
              </linearGradient>
            </defs>

            {/* String 1: Gateway -> Core Server */}
            <path
              d={getBezierPath(gatewayPos.x + 320, gatewayPos.y + 120, corePos.x, corePos.y + 160)}
              fill="none"
              stroke="url(#grad_gateway)"
              strokeWidth="2.5"
              strokeDasharray="4 4"
            />

            {/* String 2: API Key -> Core Server */}
            <path
              d={getBezierPath(apiKeyPos.x + 320, apiKeyPos.y + 100, corePos.x, corePos.y + 200)}
              fill="none"
              stroke="url(#grad_apiKey)"
              strokeWidth="2.5"
            />

            {/* String 3: Core -> Integrations Node */}
            <path
              d={getBezierPath(corePos.x + 360, corePos.y + 100, integrationsPos.x, integrationsPos.y + 60)}
              fill="none"
              stroke="url(#grad_integrations)"
              strokeWidth="2.5"
            />

            {/* String 4: Core -> MCP Clients Node */}
            <path
              d={getBezierPath(corePos.x + 360, corePos.y + 130, mcpClientsPos.x, mcpClientsPos.y + 60)}
              fill="none"
              stroke="url(#grad_mcpClients)"
              strokeWidth="2.5"
            />

            {/* String 5: Core -> Automations Node */}
            <path
              d={getBezierPath(corePos.x + 360, corePos.y + 160, automationsPos.x, automationsPos.y + 60)}
              fill="none"
              stroke="url(#grad_automations)"
              strokeWidth="2.5"
            />

            {/* String 6: Core -> Knowledge Bases Node */}
            <path
              d={getBezierPath(corePos.x + 360, corePos.y + 190, kbsPos.x, kbsPos.y + 60)}
              fill="none"
              stroke="url(#grad_kbs)"
              strokeWidth="2.5"
            />

            {/* String 7: Core -> AI Agents Node */}
            <path
              d={getBezierPath(corePos.x + 360, corePos.y + 100, agentsPos.x, agentsPos.y + 60)}
              fill="none"
              stroke="url(#grad_agents)"
              strokeWidth="2.5"
            />

            {/* String 8: Core -> Web Search Node */}
            <path
              d={getBezierPath(corePos.x + 360, corePos.y + 140, webSearchPos.x, webSearchPos.y + 60)}
              fill="none"
              stroke="url(#grad_webSearch)"
              strokeWidth="2.5"
            />

            {/* String 9: Core -> Webhooks Node */}
            <path
              d={getBezierPath(corePos.x + 360, corePos.y + 180, webhooksPos.x, webhooksPos.y + 60)}
              fill="none"
              stroke="url(#grad_webhooks)"
              strokeWidth="2.5"
            />

            {/* String 10 (Optional): Core -> Master Tools Node */}
            {isMasterEnabled && (
              <path
                d={getBezierPath(corePos.x + 360, corePos.y + 220, masterToolsPos.x, masterToolsPos.y + 60)}
                fill="none"
                stroke="url(#grad_masterTools)"
                strokeWidth="2.5"
                strokeDasharray="5 3"
              />
            )}
          </svg>

          {/* ========================================================= */}
          {/* NODE 1: MCP Gateway Endpoints Node (Left Top) */}
          {/* ========================================================= */}
          <div
            style={{ transform: `translate(${gatewayPos.x}px, ${gatewayPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'gateway')}
            className={`w-[320px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'gateway' ? 'border-indigo-500 shadow-indigo-500/20 ring-2 ring-indigo-500/30' : 'border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="p-4 border-b border-slate-800 flex items-center justify-between cursor-move bg-slate-900/70 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  <Terminal className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">Protocol Gateway</h4>
                  <p className="text-[10px] text-slate-400">MCP Standard 2024-11-05</p>
                </div>
              </div>
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            </div>

            <div className="p-4 space-y-3.5 text-xs">
              <div>
                <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                  SSE Protocol Endpoint
                </label>
                <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl p-2 font-mono text-[11px] text-indigo-300">
                  <span className="truncate flex-1">{sseUrl}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(sseUrl, 'sse')}
                    className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
                    title="Copy SSE URL"
                  >
                    {copiedEndpoint === 'sse' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                  JSON-RPC HTTP Endpoint
                </label>
                <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl p-2 font-mono text-[11px] text-purple-300">
                  <span className="truncate flex-1">{httpUrl}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(httpUrl, 'http')}
                    className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
                    title="Copy HTTP URL"
                  >
                    {copiedEndpoint === 'http' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="p-2.5 bg-slate-950/60 border border-slate-800 rounded-xl flex items-center justify-between text-[11px]">
                <span className="text-slate-400 font-medium">Auto Reconnect</span>
                <span className="text-emerald-400 font-mono font-semibold">Enabled</span>
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* NODE 2: API Key / Security Node (Left Bottom) */}
          {/* ========================================================= */}
          <div
            style={{ transform: `translate(${apiKeyPos.x}px, ${apiKeyPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'apiKey')}
            className={`w-[320px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'apiKey' ? 'border-amber-500 shadow-amber-500/20 ring-2 ring-amber-500/30' : 'border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="p-4 border-b border-slate-800 flex items-center justify-between cursor-move bg-slate-900/70 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">Security & Access</h4>
                  <p className="text-[10px] text-slate-400">Bearer Token Authentication</p>
                </div>
              </div>
              <Shield className="w-4 h-4 text-amber-400" />
            </div>

            <div className="p-4 space-y-3.5 text-xs">
              <div>
                <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Designated API Key
                </label>
                
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setApiKeyDropdownOpen(!apiKeyDropdownOpen)}
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between text-left hover:border-slate-700 transition-colors cursor-pointer"
                  >
                    <div className="truncate">
                      {selectedApiKeyObject ? (
                        <div>
                          <span className="font-semibold text-slate-200 block truncate">{selectedApiKeyObject.name}</span>
                          <span className="font-mono text-[10px] text-amber-400/80 truncate block">
                            ••••••••{selectedApiKeyObject.token ? selectedApiKeyObject.token.slice(-4) : 'key'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500">Any valid workspace API Key</span>
                      )}
                    </div>
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
                  </button>

                  {apiKeyDropdownOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1.5 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-30 max-h-48 overflow-y-auto p-1 text-xs">
                      <button
                        type="button"
                        onClick={() => { handleSelectApiKey(''); setApiKeyDropdownOpen(false); }}
                        className={`w-full p-2 text-left rounded-lg transition-colors cursor-pointer ${
                          !designatedKeyId ? 'bg-indigo-600/20 text-indigo-300 font-semibold' : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        Any valid workspace API Key (Default)
                      </button>
                      {apiKeys.map(k => (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => { handleSelectApiKey(k.id); setApiKeyDropdownOpen(false); }}
                          className={`w-full p-2 text-left rounded-lg transition-colors cursor-pointer ${
                            designatedKeyId === k.id ? 'bg-amber-500/20 text-amber-300 font-semibold' : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <div className="font-medium text-slate-200">{k.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">••••••••{k.token ? k.token.slice(-4) : 'key'}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Enforce Specific Key Toggle */}
              <div className="p-3 bg-slate-950/70 border border-slate-800/80 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">Enforce Dedicated Key</span>
                  <input
                    type="checkbox"
                    checked={enforceSpecificApiKey}
                    onChange={(e) => handleToggleEnforceApiKey(e.target.checked)}
                    className="rounded border-slate-700 text-amber-500 focus:ring-amber-500 bg-slate-900 cursor-pointer"
                  />
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  {enforceSpecificApiKey 
                    ? 'Only requests bearing this specific key will be admitted.' 
                    : 'Any active key generated in API Vault is accepted.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigateView('vault')}
                className="w-full py-1.5 text-xs text-amber-400 hover:text-amber-300 hover:underline flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>Manage Keys in API Vault</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* ========================================================= */}
          {/* NODE 3: Central MCP Server Core Router Node */}
          {/* ========================================================= */}
          <div
            style={{ transform: `translate(${corePos.x}px, ${corePos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'core')}
            onDoubleClick={() => setSettingsOpen(true)}
            className={`w-[360px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'core' ? 'border-indigo-500 shadow-indigo-500/30 ring-2 ring-indigo-500/40' : 'border-indigo-500/40 hover:border-indigo-500'
            }`}
          >
            <div className="p-4 border-b border-slate-800 flex items-center justify-between cursor-move bg-slate-900/70 rounded-t-2xl">
              <div 
                className="flex items-center gap-2.5 cursor-pointer group"
                onClick={() => setSettingsOpen(true)}
                title="Click to open Server Settings"
              >
                <div className="p-2.5 rounded-xl bg-indigo-600 group-hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 transition-colors">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white group-hover:text-indigo-300 transition-colors flex items-center gap-1.5">
                    {server.name || 'MCP Server Router'}
                  </h3>
                  <p className="text-[11px] text-indigo-300">JSON-RPC & Tool Dispatcher</p>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSettingsOpen(true);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                title="Server Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 text-xs">
              <div
                onClick={() => setSettingsOpen(true)}
                className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-indigo-500/50 hover:bg-slate-950 transition-all cursor-pointer group"
                title="Click to edit server description"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-semibold text-slate-400 group-hover:text-indigo-300 transition-colors">
                    Server Metadata
                  </span>
                  <span className="text-[10px] text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 font-medium">
                    Configure <Sparkles className="w-2.5 h-2.5" />
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed line-clamp-2">
                  {server.description || 'Enterprise MCP Gateway routing tool dispatches across automations, APIs, and AI skills.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div 
                  onClick={() => setSettingsOpen(true)}
                  className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 hover:border-indigo-500/50 transition-all cursor-pointer group"
                  title="Click to configure transport protocols"
                >
                  <span className="text-[10px] text-slate-400 group-hover:text-indigo-300 transition-colors block">Transport</span>
                  <span className="text-xs font-semibold text-indigo-300 truncate block mt-0.5">
                    {server.config?.transport || 'SSE + HTTP Stream'}
                  </span>
                </div>
                <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Total Tools</span>
                  <span className="text-base font-bold text-white font-mono">{attachedCategorized.totalCount}</span>
                </div>
              </div>

              {/* MCP Settings & Test Buttons on the Node */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-700 transition-colors cursor-pointer"
                  title="MCP Server Transport & Network Settings"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-300" />
                  MCP Settings
                </button>

                <button
                  type="button"
                  onClick={() => setTestDrawerOpen(true)}
                  className="py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Test Dispatch
                </button>
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 7 FREELY MOVABLE ATTACHMENT CATEGORY NODES */}
          {/* ========================================================= */}

          {/* 1. Integrations Node (Movable Card) */}
          <div
            style={{ transform: `translate(${integrationsPos.x}px, ${integrationsPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'integrations')}
            className={`w-[420px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'integrations' ? 'border-amber-500 shadow-amber-500/30 ring-2 ring-amber-500/40' : 'border-amber-500/40 hover:border-amber-500'
            }`}
          >
            <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between cursor-move bg-slate-900/80 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Integrations & APIs</h4>
                  <p className="text-[10px] text-slate-400">Google Docs, Slack, GitHub, WordPress</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {attachedCategorized.integrations.length} Active
                </span>
                <button
                  type="button"
                  onClick={() => openPickerForCategory('integrations')}
                  className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                  title="Attach Integrations"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-3 text-xs max-h-72 overflow-y-auto">
              {attachedCategorized.groupedIntegrations && attachedCategorized.groupedIntegrations.length > 0 ? (
                attachedCategorized.groupedIntegrations.map(group => (
                  <div key={group.key} className="p-3 bg-slate-950/80 border border-amber-500/30 rounded-xl space-y-2 shadow-xs">
                    <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-5 h-5 flex items-center justify-center scale-90 shrink-0">
                          {getTypeIcon('integration', group.integrationName)}
                        </div>
                        <span className="text-amber-300 font-bold text-xs truncate">{group.displayName}</span>
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          {group.tools.length} {group.tools.length === 1 ? 'action' : 'actions'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const idsToRemove = group.tools.map(t => t.id);
                          handleDeselectAllTools(idsToRemove);
                        }}
                        className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md cursor-pointer shrink-0"
                        title={`Remove all ${group.displayName} actions`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="space-y-1.5 pl-1">
                      {group.tools.map(item => (
                        <div key={item.id} className="flex items-center justify-between p-2 bg-slate-900/70 rounded-lg border border-slate-800/80 hover:border-slate-700">
                          <div className="min-w-0 pr-2">
                            <span className="text-slate-200 font-medium block truncate text-[11px]">{item.displayName || item.name}</span>
                            {item.description && (
                              <span className="text-[10px] text-slate-400 truncate block">{item.description}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveTool(item.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md cursor-pointer shrink-0"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-5 border border-dashed border-slate-800 rounded-xl">
                  <p className="text-[11px] text-slate-500">No integrations attached yet.</p>
                  <button
                    type="button"
                    onClick={() => openPickerForCategory('integrations')}
                    className="mt-1.5 text-xs text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Connect Integrations
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 2. MCP Clients Node (Movable Card) */}
          <div
            style={{ transform: `translate(${mcpClientsPos.x}px, ${mcpClientsPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'mcpClients')}
            className={`w-[420px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'mcpClients' ? 'border-purple-500 shadow-purple-500/30 ring-2 ring-purple-500/40' : 'border-purple-500/40 hover:border-purple-500'
            }`}
          >
            <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between cursor-move bg-slate-900/80 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30">
                  <Network className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">MCP Client Tools</h4>
                  <p className="text-[10px] text-slate-400">Remote MCP server connections</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  {attachedCategorized.mcpClients.length} Active
                </span>
                <button
                  type="button"
                  onClick={() => openPickerForCategory('mcp')}
                  className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                  title="Attach MCP Clients"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-2 text-xs max-h-56 overflow-y-auto">
              {attachedCategorized.mcpClients.length > 0 ? (
                attachedCategorized.mcpClients.map(item => (
                  <div key={item.id} className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between">
                    <div className="min-w-0 pr-2">
                      <span className="text-slate-200 font-semibold block truncate">{item.name}</span>
                      <span className="text-[10px] text-slate-400 truncate block">{item.description}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveTool(item.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-center py-5 border border-dashed border-slate-800 rounded-xl">
                  <p className="text-[11px] text-slate-500">No MCP clients attached.</p>
                  <button
                    type="button"
                    onClick={() => openPickerForCategory('mcp')}
                    className="mt-1.5 text-xs text-purple-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Connect MCP Tools
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 3. Automations Node with Endpoints Configuration (Movable Card) */}
          <div
            style={{ transform: `translate(${automationsPos.x}px, ${automationsPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'automations')}
            className={`w-[440px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'automations' ? 'border-rose-500 shadow-rose-500/30 ring-2 ring-rose-500/40' : 'border-rose-500/40 hover:border-rose-500'
            }`}
          >
            <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between cursor-move bg-slate-900/80 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
                  <Cpu className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Automations & Workflows</h4>
                  <p className="text-[10px] text-slate-400">Configure allowed endpoints & zero-token actions</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  {attachedCategorized.automations.length} Active
                </span>
                <button
                  type="button"
                  onClick={() => openPickerForCategory('automations')}
                  className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                  title="Attach Automations"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-3 text-xs max-h-80 overflow-y-auto">
              {attachedCategorized.automations.length > 0 ? (
                attachedCategorized.automations.map(item => {
                  const allowedActions = item.allowedActions || ['execute', 'details', 'runs'];
                  return (
                    <div key={item.id} className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <Cpu className="w-4 h-4 text-rose-400 shrink-0" />
                          <div className="min-w-0">
                            <span className="text-slate-200 font-bold block truncate">{item.name}</span>
                            <span className="text-[10px] text-slate-400 block truncate">{item.description}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingAutomationActionsId(item.cleanId || item.id)}
                            className="px-2 py-1 rounded-md text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center gap-1 cursor-pointer"
                            title="Configure allowed action endpoints"
                          >
                            <SlidersHorizontal className="w-3 h-3 text-indigo-400" />
                            Endpoints ({allowedActions.length})
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveTool(item.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Allowed Action Badges */}
                      <div className="flex items-center gap-1 flex-wrap pt-1 border-t border-slate-900">
                        <span className="text-[10px] text-slate-500 font-medium">Allowed:</span>
                        {AUTOMATION_ACTION_OPTIONS.map(opt => {
                          const isAllowed = allowedActions.includes(opt.key);
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => handleToggleAutomationAction(item.cleanId || item.id, opt.key)}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-medium border transition-all cursor-pointer ${
                                isAllowed 
                                  ? opt.color 
                                  : 'bg-slate-900/60 text-slate-600 border-slate-800 line-through'
                              }`}
                              title={`${opt.name}: ${isAllowed ? 'Allowed (click to disable)' : 'Disabled (click to allow)'}`}
                            >
                              {opt.badge}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-5 border border-dashed border-slate-800 rounded-xl">
                  <p className="text-[11px] text-slate-500">No automations attached yet.</p>
                  <button
                    type="button"
                    onClick={() => openPickerForCategory('automations')}
                    className="mt-1.5 text-xs text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Connect Automation
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 4. Knowledge Bases Node (Movable Card) */}
          <div
            style={{ transform: `translate(${kbsPos.x}px, ${kbsPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'kbs')}
            className={`w-[420px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'kbs' ? 'border-blue-500 shadow-blue-500/30 ring-2 ring-blue-500/40' : 'border-blue-500/40 hover:border-blue-500'
            }`}
          >
            <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between cursor-move bg-slate-900/80 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Knowledge Bases (RAG)</h4>
                  <p className="text-[10px] text-slate-400">Vector search & knowledge retrieval</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  {attachedCategorized.kbs.length} Active
                </span>
                <button
                  type="button"
                  onClick={() => openPickerForCategory('kb')}
                  className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                  title="Attach Knowledge Bases"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-2 text-xs max-h-56 overflow-y-auto">
              {attachedCategorized.kbs.length > 0 ? (
                attachedCategorized.kbs.map(item => (
                  <div key={item.id} className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between">
                    <div className="min-w-0 pr-2">
                      <span className="text-slate-200 font-semibold block truncate">{item.name}</span>
                      <span className="text-[10px] text-slate-400 truncate block">{item.description}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveTool(item.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-center py-5 border border-dashed border-slate-800 rounded-xl">
                  <p className="text-[11px] text-slate-500">No knowledge bases attached.</p>
                  <button
                    type="button"
                    onClick={() => openPickerForCategory('kb')}
                    className="mt-1.5 text-xs text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Connect Knowledge Base
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 5. AI Sub-Agents Node (Movable Card) */}
          <div
            style={{ transform: `translate(${agentsPos.x}px, ${agentsPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'agents')}
            className={`w-[420px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'agents' ? 'border-emerald-500 shadow-emerald-500/30 ring-2 ring-emerald-500/40' : 'border-emerald-500/40 hover:border-emerald-500'
            }`}
          >
            <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between cursor-move bg-slate-900/80 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">AI Sub-Agents</h4>
                  <p className="text-[10px] text-slate-400">Autonomous reasoning delegate agents</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {attachedCategorized.agents.length} Active
                </span>
                <button
                  type="button"
                  onClick={() => openPickerForCategory('agents')}
                  className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                  title="Attach AI Agents"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-2 text-xs max-h-56 overflow-y-auto">
              {attachedCategorized.agents.length > 0 ? (
                attachedCategorized.agents.map(item => (
                  <div key={item.id} className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between">
                    <div className="min-w-0 pr-2">
                      <span className="text-slate-200 font-semibold block truncate">{item.name}</span>
                      <span className="text-[10px] text-slate-400 truncate block">{item.description}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveTool(item.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-center py-5 border border-dashed border-slate-800 rounded-xl">
                  <p className="text-[11px] text-slate-500">No agents attached.</p>
                  <button
                    type="button"
                    onClick={() => openPickerForCategory('agents')}
                    className="mt-1.5 text-xs text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Connect AI Agent
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 6. Web Search & Browsing Node (Movable Card) */}
          <div
            style={{ transform: `translate(${webSearchPos.x}px, ${webSearchPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'webSearch')}
            className={`w-[420px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'webSearch' ? 'border-sky-500 shadow-sky-500/30 ring-2 ring-sky-500/40' : 'border-sky-500/40 hover:border-sky-500'
            }`}
          >
            <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between cursor-move bg-slate-900/80 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30">
                  <Search className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Web Search & Browsing</h4>
                  <p className="text-[10px] text-slate-400">Live internet search & URL content fetcher</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                  {attachedCategorized.webSearch.length} Active
                </span>
                <button
                  type="button"
                  onClick={() => openPickerForCategory('web_search')}
                  className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                  title="Attach Web Search Tools"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-2 text-xs max-h-56 overflow-y-auto">
              {attachedCategorized.webSearch.length > 0 ? (
                attachedCategorized.webSearch.map(item => (
                  <div key={item.name || item.id} className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between">
                    <div className="min-w-0 pr-2">
                      <span className="text-slate-200 font-semibold block truncate">{item.label || item.name}</span>
                      <span className="text-[10px] text-slate-400 truncate block">{item.description}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveTool(item.name || item.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-center py-5 border border-dashed border-slate-800 rounded-xl">
                  <p className="text-[11px] text-slate-500">No search tools attached.</p>
                  <button
                    type="button"
                    onClick={() => openPickerForCategory('web_search')}
                    className="mt-1.5 text-xs text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Connect Search Tools
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 7. Webhooks & Endpoints Node (Movable Card) */}
          <div
            style={{ transform: `translate(${webhooksPos.x}px, ${webhooksPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'webhooks')}
            className={`w-[420px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'webhooks' ? 'border-cyan-500 shadow-cyan-500/30 ring-2 ring-cyan-500/40' : 'border-cyan-500/40 hover:border-cyan-500'
            }`}
          >
            <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between cursor-move bg-slate-900/80 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Webhooks & REST APIs</h4>
                  <p className="text-[10px] text-slate-400">Custom HTTP webhook tools</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  {attachedCategorized.webhooks.length} Active
                </span>
                <button
                  type="button"
                  onClick={() => openPickerForCategory('webhook')}
                  className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                  title="Attach Webhooks"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-2 text-xs max-h-56 overflow-y-auto">
              {attachedCategorized.webhooks.length > 0 ? (
                attachedCategorized.webhooks.map(item => (
                  <div key={item.id} className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between">
                    <div className="min-w-0 pr-2">
                      <span className="text-slate-200 font-semibold block truncate">{item.name}</span>
                      <span className="text-[10px] text-slate-400 truncate block">{item.description}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveTool(item.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-center py-5 border border-dashed border-slate-800 rounded-xl">
                  <p className="text-[11px] text-slate-500">No webhooks attached.</p>
                  <button
                    type="button"
                    onClick={() => openPickerForCategory('webhook')}
                    className="mt-1.5 text-xs text-cyan-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Connect Webhook
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Master Tools Node (When Enabled, Movable Card) */}
          {isMasterEnabled && (
            <div
              style={{ transform: `translate(${masterToolsPos.x}px, ${masterToolsPos.y}px)` }}
              onMouseDown={(e) => handleMouseDownNode(e, 'masterTools')}
              className={`w-[440px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
                draggingNode === 'masterTools' ? 'border-rose-500 shadow-rose-500/30 ring-2 ring-rose-500/40' : 'border-rose-500/40 hover:border-rose-500'
              }`}
            >
              <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between cursor-move bg-slate-900/80 rounded-t-2xl">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-bold text-white">Master System Tools</h4>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        {enabledSystemTools.length} / {SYSTEM_MCP_TOOLS.length} Active
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400">Platform governance & system endpoints</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {/* Disable Master Tools Button */}
                  <button
                    type="button"
                    onClick={handleDisableMasterMode}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer"
                    title="Disable Master System Tools"
                  >
                    <PowerOff className="w-3 h-3 text-rose-400" />
                    Disable Master Tools
                  </button>
                </div>
              </div>

              <div className="p-3.5 space-y-3 text-xs">
                {/* Search & Category Filter */}
                <div className="flex items-center justify-between gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={masterSearch}
                      onChange={(e) => setMasterSearch(e.target.value)}
                      placeholder="Filter master tools..."
                      className="w-full pl-7 pr-3 py-1 bg-slate-950 border border-slate-800 rounded-lg text-[11px] text-slate-200 placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleSelectAllMasterTools}
                      className="text-[10px] text-indigo-400 hover:underline cursor-pointer"
                    >
                      All
                    </button>
                    <span className="text-slate-600">/</span>
                    <button
                      type="button"
                      onClick={handleDeselectAllMasterTools}
                      className="text-[10px] text-slate-400 hover:underline cursor-pointer"
                    >
                      None
                    </button>
                  </div>
                </div>

                {/* Master Tools List */}
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {filteredMasterTools.map(tool => {
                    const isChecked = enabledSystemTools.includes(tool.name);
                    return (
                      <label
                        key={tool.name}
                        className={`flex items-center justify-between p-2 rounded-xl border transition-all cursor-pointer ${
                          isChecked 
                            ? 'bg-slate-950/80 border-indigo-500/40 text-slate-200' 
                            : 'bg-slate-950/40 border-slate-800/80 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleMasterTool(tool.name)}
                            className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 bg-slate-900 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <span className="text-xs font-semibold block truncate">{tool.label}</span>
                            <span className="text-[10px] text-slate-500 block truncate">{tool.description}</span>
                          </div>
                        </div>
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-800 text-slate-400 shrink-0">
                          {tool.categoryLabel}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Modals & Drawers */}
      <McpToolPickerModal
        isOpen={toolPickerOpen}
        onClose={() => setToolPickerOpen(false)}
        availableTools={availableTools}
        availableKBs={availableKBs}
        availableAgents={availableAgents}
        availableAutomations={availableAutomations}
        selectedTools={server.tools || []}
        selectedSystemTools={enabledSystemTools}
        isMasterServer={isMasterEnabled}
        initialTab={toolPickerTab}
        onToggleTool={handleToggleTool}
        onToggleSystemTool={handleToggleMasterTool}
        onSelectAllTools={handleSelectAllTools}
        onDeselectAllTools={handleDeselectAllTools}
      />

      <McpConfigExportModal
        isOpen={configExportOpen}
        onClose={() => setConfigExportOpen(false)}
        server={server}
        apiKeyHash={server.config?.selectedApiKeyHash}
      />

      <TestAndDeploySidebar
        isOpen={testDrawerOpen}
        onClose={() => setTestDrawerOpen(false)}
        server={server}
        mode="server"
        allTools={availableTools}
        onUpdate={async () => {}}
      />

      <McpSettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        server={server}
        apiKeys={apiKeys}
        onSaveConfig={(updated) => {
          setServer((prev: any) => ({
            ...prev,
            ...updated,
            config: {
              ...prev.config,
              ...updated
            }
          }));
          setHasUnsavedChanges(true);
        }}
      />

      {/* SkillsEditorModal for MCP Canvas */}
      <SkillsEditorModal
        isOpen={skillsModalOpen}
        onClose={() => setSkillsModalOpen(false)}
        title="skills.md — MCP Server Capabilities Specification"
        subtitle={`Dynamically synthesized from attached capabilities and tool schemas for ${server.name || 'MCP Server'}.`}
        defaultGeneratedMarkdown={defaultSkillsMd}
        customMarkdown={server.config?.customSkillsMd}
        onSaveMarkdown={(updatedMd) => {
          setServer((prev: any) => ({
            ...prev,
            config: {
              ...prev.config,
              customSkillsMd: updatedMd
            }
          }));
          setHasUnsavedChanges(true);
        }}
        entityName={server.name || 'mcp-server'}
        totalActiveSkills={attachedCategorized.totalCount}
      />

      {/* Dedicated Automation Allowed Actions Configuration Modal */}
      {editingAutomationActionsId && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setEditingAutomationActionsId(null)}
        >
          <div 
            className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <span>Configure Allowed Actions</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Select which automation operations this MCP server exposes.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingAutomationActionsId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Automation Info */}
            <div className="p-5 border-b border-slate-800/80 bg-slate-950/30">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-rose-300 uppercase tracking-wider">Attached Workflow</span>
                  <h4 className="text-sm font-bold text-white mt-0.5">
                    {availableAutomations.find((a: any) => a.id === editingAutomationActionsId)?.name || 
                     attachedCategorized.automations.find((a: any) => a.cleanId === editingAutomationActionsId || a.id === editingAutomationActionsId)?.name || 
                     editingAutomationActionsId}
                  </h4>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSetAllAutomationActions(editingAutomationActionsId, AUTOMATION_ACTION_OPTIONS.map(o => o.key))}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs font-semibold border border-indigo-500/30 transition-colors cursor-pointer"
                  >
                    Allow All (7)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetAllAutomationActions(editingAutomationActionsId, ['execute'])}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 text-xs font-medium border border-slate-700 transition-colors cursor-pointer"
                  >
                    Execute Only
                  </button>
                </div>
              </div>
            </div>

            {/* Options List */}
            <div className="p-5 max-h-80 overflow-y-auto space-y-3">
              {AUTOMATION_ACTION_OPTIONS.map((opt) => {
                const isAllowed = getAutomationAllowedActions(editingAutomationActionsId).includes(opt.key);
                return (
                  <div
                    key={opt.key}
                    onClick={() => handleToggleAutomationAction(editingAutomationActionsId, opt.key)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isAllowed 
                        ? 'bg-slate-950/80 border-rose-500/40 shadow-sm' 
                        : 'bg-slate-950/30 border-slate-800/70 opacity-60 hover:opacity-100 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5">
                          {isAllowed ? (
                            <CheckCircle2 className="w-4 h-4 text-rose-400" />
                          ) : (
                            <div className="w-4 h-4 rounded-full border border-slate-600" />
                          )}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-white">{opt.name}</span>
                            <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${opt.methodColor}`}>
                              {opt.method}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            {opt.description}
                          </p>
                          <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500 pt-0.5">
                            <span>Endpoint: <code className="text-slate-300">{opt.endpoint}</code></span>
                          </div>
                        </div>
                      </div>

                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                        isAllowed ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-slate-800 text-slate-500'
                      }`}>
                        {isAllowed ? 'Exposed' : 'Hidden'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                {getAutomationAllowedActions(editingAutomationActionsId).length} of {AUTOMATION_ACTION_OPTIONS.length} operations exposed via MCP
              </span>
              <button
                type="button"
                onClick={() => setEditingAutomationActionsId(null)}
                className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
