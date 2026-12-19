import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { 
  ArrowLeft, Play, Save, Share2, Settings, MessageSquare, 
  Server, Bot, Cpu, Database, Wrench, Globe, Plus, X, Check, 
  Sparkles, ZoomIn, ZoomOut, Maximize2, HelpCircle, Trash2, Sliders, 
  ExternalLink, Code2, AlertCircle, Move, MousePointer, ChevronDown, 
  ChevronRight, CheckCircle2, FileCode, CheckSquare, Square, Zap,
  Lock, Unlock, Network, Search, Layers, FileText, SlidersHorizontal
} from 'lucide-react';
import { AiAgent, AgentToolItem } from '../../types';
import { getTypeIcon } from '../../utils/icons';
import { getIntegrationKeyAndName, groupToolsByIntegration } from '../../utils/schemaHelper';
import { AUTOMATION_ACTION_OPTIONS } from '../mcp/McpCanvas';
import { AgentToolPickerModal } from './AgentToolPickerModal';
import { AgentMcpTriggerModal } from './AgentMcpTriggerModal';
import { AgentWidgetEmbedModal } from './AgentWidgetEmbedModal';
import { AgentSettingsModal } from './AgentSettingsModal';
import { AgentTestDrawer } from './AgentTestDrawer';
import { AgentSkillsModal } from './AgentSkillsModal';

const getBezierPath = (x1: number, y1: number, x2: number, y2: number) => {
  const dx = Math.max(60, Math.abs(x2 - x1) * 0.45);
  const cx1 = x1 + (x2 >= x1 ? dx : -dx);
  const cx2 = x2 - (x2 >= x1 ? dx : -dx);
  return `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`;
};

interface AgentCanvasProps {
  agent: AiAgent;
  onSaveAgent: (updatedAgent: AiAgent) => Promise<void>;
  onBackToList: () => void;
  onNavigateView: (view: 'tools' | 'knowledge-bases' | 'mcp' | 'vault') => void;
}

export function AgentCanvas({
  agent: initialAgent,
  onSaveAgent,
  onBackToList,
  onNavigateView
}: AgentCanvasProps) {
  const [agent, setAgent] = useState<AiAgent>({ ...initialAgent });
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Modal / Drawer toggles
  const [toolPickerOpen, setToolPickerOpen] = useState(false);
  const [toolPickerTab, setToolPickerTab] = useState<'web_search' | 'webhooks' | 'integrations' | 'mcp' | 'mcp_servers' | 'kb' | 'automations'>('web_search');
  const [mcpTriggerOpen, setMcpTriggerOpen] = useState(false);
  const [widgetEmbedOpen, setWidgetEmbedOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [testDrawerOpen, setTestDrawerOpen] = useState(false);
  const [skillsModalOpen, setSkillsModalOpen] = useState(false);
  const [editingAutomationActionsId, setEditingAutomationActionsId] = useState<string | null>(null);

  // Automation endpoint accordion states
  const [expandedAutomations, setExpandedAutomations] = useState<Record<string, boolean>>({});

  // Zoom & Pan state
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

  // Touch tracking for pinch-to-zoom & pan
  const touchTrackingRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    initialPanX: number;
    initialPanY: number;
    initialDistance: number;
    initialZoom: number;
    focalX: number;
    focalY: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    initialPanX: 0,
    initialPanY: 0,
    initialDistance: 0,
    initialZoom: 1,
    focalX: 0,
    focalY: 0
  });

  // 7 Freely Movable Attachment Nodes + Trigger + Core Agent Node
  const [triggerPos, setTriggerPos] = useState(agent.canvasLayout?.triggerPosition || { x: 60, y: 220 });
  const [agentPos, setAgentPos] = useState(agent.canvasLayout?.agentPosition || { x: 420, y: 220 });

  // 7 Independent Category Node Positions
  const [integrationsPos, setIntegrationsPos] = useState((agent.canvasLayout as any)?.integrationsPosition || { x: 920, y: 40 });
  const [mcpClientsPos, setMcpClientsPos] = useState((agent.canvasLayout as any)?.mcpClientsPosition || { x: 920, y: 320 });
  const [automationsPos, setAutomationsPos] = useState((agent.canvasLayout as any)?.automationsPosition || { x: 920, y: 600 });
  const [kbsPos, setKbsPos] = useState((agent.canvasLayout as any)?.kbsPosition || { x: 920, y: 920 });
  const [mcpServersPos, setMcpServersPos] = useState((agent.canvasLayout as any)?.mcpServersPosition || { x: 1380, y: 40 });
  const [webSearchPos, setWebSearchPos] = useState((agent.canvasLayout as any)?.webSearchPosition || { x: 1380, y: 320 });
  const [webhooksPos, setWebhooksPos] = useState((agent.canvasLayout as any)?.webhooksPosition || { x: 1380, y: 600 });

  const [draggingNode, setDraggingNode] = useState<string | null>(null);

  const draggingNodeRef = useRef<{
    nodeType: string;
    startMouseX: number;
    startMouseY: number;
    startNodeX: number;
    startNodeY: number;
    zoom: number;
  } | null>(null);

  // Public / Private status
  const chatConfig = agent.chatTriggerConfig || { enabled: true, isPublic: true };
  const isPublicAgent = chatConfig.isPublic !== false;

  const handleTogglePublicPrivate = (makePublic: boolean) => {
    setAgent(prev => ({
      ...prev,
      chatTriggerConfig: {
        ...(prev.chatTriggerConfig || { enabled: true }),
        isPublic: makePublic
      }
    }));
    setHasUnsavedChanges(true);
  };

  // Group attached tools into the 7 categories for AI Agent
  const attachedCategorized = useMemo(() => {
    const rawTools = agent.tools || [];
    
    const integrations: AgentToolItem[] = [];
    const mcpClients: AgentToolItem[] = [];
    const webhooks: AgentToolItem[] = [];
    const mcpServers: AgentToolItem[] = [];
    const kbs: AgentToolItem[] = [];
    const webSearch: AgentToolItem[] = [];
    const automations: AgentToolItem[] = [];

    for (const tool of rawTools) {
      const isCustomWebhook =
        tool.type === 'custom_tool' ||
        tool.type === 'webhook' ||
        tool.type === 'custom_api' ||
        (tool.config as any)?.type === 'custom_tool' ||
        (tool.config as any)?.type === 'webhook' ||
        (tool.config as any)?.type === 'custom_api' ||
        Boolean((tool.config as any)?.url) ||
        Boolean((tool.config as any)?.webhookUrl) ||
        Boolean((tool as any).url) ||
        Boolean((tool as any).webhookUrl);

      const isMcpServer =
        tool.type === 'mcp_server' ||
        tool.type === 'mcp_gateway' ||
        (tool.id && (tool.id.startsWith('mcp_server_') || tool.id.startsWith('mcp_gw_')));

      const isMcpClient =
        tool.type === 'mcp_client' ||
        tool.type === 'mcp_tool' ||
        Boolean((tool as any).mcpServerId) ||
        (tool.id && (tool.id.startsWith('mcp_client_') || (tool.id.startsWith('mcp_') && !isMcpServer))) ||
        (tool.config as any)?.type === 'mcp_subtool' ||
        (tool.config as any)?.type === 'mcp';

      if (isMcpServer) {
        mcpServers.push(tool);
      } else if (isMcpClient) {
        mcpClients.push(tool);
      } else if (
        tool.type === 'default_system' || 
        tool.type === 'web_search' || 
        tool.name === 'search_web' || 
        tool.name === 'fetch_url' ||
        (tool.id && tool.id.startsWith('sys_'))
      ) {
        webSearch.push(tool);
      } else if (tool.type === 'automation' || Boolean((tool as any).automationId) || (tool.id && (tool.id.startsWith('automation_') || tool.id.startsWith('auto_')))) {
        automations.push(tool);
      } else if (tool.type === 'kb' || (tool.id && (tool.id.startsWith('kb_') || tool.id.startsWith('query_kb_')))) {
        kbs.push(tool);
      } else if (isCustomWebhook) {
        webhooks.push(tool);
      } else if (
        tool.type === 'integration' || 
        tool.type === 'activepieces_app' ||
        tool.type === 'activepieces_subtool' ||
        tool.type === 'activepieces' ||
        tool.type === 'oauth' ||
        (tool.id && tool.id.startsWith('integration_')) ||
        Boolean((tool as any).integrationName) ||
        Boolean((tool.config as any)?.integrationName) ||
        Boolean(getIntegrationKeyAndName(tool))
      ) {
        integrations.push(tool);
      } else {
        webhooks.push(tool);
      }
    }

    const groupedIntegrations = groupToolsByIntegration(integrations);

    return {
      integrations,
      groupedIntegrations,
      mcpClients,
      webhooks,
      mcpServers,
      kbs,
      webSearch,
      automations,
      totalCount: rawTools.length
    };
  }, [agent.tools]);

  const handleAddTool = (tool: AgentToolItem) => {
    setAgent(prev => {
      const existing = prev.tools || [];
      const filtered = existing.filter(t => t.id !== tool.id && t.name !== tool.name);
      return {
        ...prev,
        tools: [...filtered, tool]
      };
    });
    setHasUnsavedChanges(true);
  };

  const handleAddTools = (tools: AgentToolItem[]) => {
    setAgent(prev => {
      const existing = prev.tools || [];
      const newIds = new Set(tools.map(t => t.id));
      const newNames = new Set(tools.map(t => t.name));
      const filtered = existing.filter(t => !newIds.has(t.id) && !newNames.has(t.name));
      return {
        ...prev,
        tools: [...filtered, ...tools]
      };
    });
    setHasUnsavedChanges(true);
  };

  const handleRemoveTool = (toolId: string) => {
    setAgent(prev => ({
      ...prev,
      tools: (prev.tools || []).filter(t => t.id !== toolId && t.name !== toolId)
    }));
    setHasUnsavedChanges(true);
  };

  const handleToggleToolOperation = (toolId: string, opId: string) => {
    setAgent(prev => {
      const updatedTools = (prev.tools || []).map(t => {
        if (t.id !== toolId && t.name !== toolId) return t;
        const currentOps = t.enabledOperations || (t.subOperations ? t.subOperations.map(o => o.id) : [opId]);
        const nextOps = currentOps.includes(opId)
          ? currentOps.filter(id => id !== opId)
          : [...currentOps, opId];
        return {
          ...t,
          enabledOperations: nextOps
        };
      });
      return { ...prev, tools: updatedTools };
    });
    setHasUnsavedChanges(true);
  };

  const getAutomationAllowedActions = (tool: AgentToolItem): string[] => {
    if (Array.isArray(tool.allowedActions) && tool.allowedActions.length > 0) return tool.allowedActions;
    if (Array.isArray(tool.enabledOperations) && tool.enabledOperations.length > 0) return tool.enabledOperations;
    return ['execute', 'details', 'runs'];
  };

  const handleToggleAutomationAction = (toolId: string, actionKey: string) => {
    setAgent(prev => {
      const updatedTools = (prev.tools || []).map(t => {
        if (t.id !== toolId && t.name !== toolId) return t;
        const current = getAutomationAllowedActions(t);
        const next = current.includes(actionKey)
          ? current.filter(a => a !== actionKey)
          : [...current, actionKey];
        return {
          ...t,
          allowedActions: next,
          enabledOperations: next
        };
      });
      return { ...prev, tools: updatedTools };
    });
    setHasUnsavedChanges(true);
  };

  const handleSetAllAutomationActions = (toolId: string, actions: string[]) => {
    setAgent(prev => {
      const updatedTools = (prev.tools || []).map(t => {
        if (t.id !== toolId && t.name !== toolId) return t;
        return {
          ...t,
          allowedActions: actions,
          enabledOperations: actions
        };
      });
      return { ...prev, tools: updatedTools };
    });
    setHasUnsavedChanges(true);
  };

  const openPickerForCategory = (tab: 'web_search' | 'webhooks' | 'integrations' | 'mcp' | 'mcp_servers' | 'kb' | 'automations') => {
    setToolPickerTab(tab);
    setToolPickerOpen(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updatedLayout = {
        triggerPosition: triggerPos,
        agentPosition: agentPos,
        integrationsPosition: integrationsPos,
        mcpClientsPosition: mcpClientsPos,
        automationsPosition: automationsPos,
        kbsPosition: kbsPos,
        mcpServersPosition: mcpServersPos,
        webSearchPosition: webSearchPos,
        webhooksPosition: webhooksPos
      };
      const agentToSave = {
        ...agent,
        canvasLayout: updatedLayout
      };
      await onSaveAgent(agentToSave);
      setHasUnsavedChanges(false);
    } catch (err) {
      console.error('Failed to save agent:', err);
    } finally {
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
    if (nodeType === 'trigger') { startX = triggerPos.x; startY = triggerPos.y; }
    else if (nodeType === 'agent') { startX = agentPos.x; startY = agentPos.y; }
    else if (nodeType === 'integrations') { startX = integrationsPos.x; startY = integrationsPos.y; }
    else if (nodeType === 'mcpClients') { startX = mcpClientsPos.x; startY = mcpClientsPos.y; }
    else if (nodeType === 'automations') { startX = automationsPos.x; startY = automationsPos.y; }
    else if (nodeType === 'kbs') { startX = kbsPos.x; startY = kbsPos.y; }
    else if (nodeType === 'mcpServers') { startX = mcpServersPos.x; startY = mcpServersPos.y; }
    else if (nodeType === 'webSearch') { startX = webSearchPos.x; startY = webSearchPos.y; }
    else if (nodeType === 'webhooks') { startX = webhooksPos.x; startY = webhooksPos.y; }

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

        if (nodeType === 'trigger') setTriggerPos(newPos);
        else if (nodeType === 'agent') setAgentPos(newPos);
        else if (nodeType === 'integrations') setIntegrationsPos(newPos);
        else if (nodeType === 'mcpClients') setMcpClientsPos(newPos);
        else if (nodeType === 'automations') setAutomationsPos(newPos);
        else if (nodeType === 'kbs') setKbsPos(newPos);
        else if (nodeType === 'mcpServers') setMcpServersPos(newPos);
        else if (nodeType === 'webSearch') setWebSearchPos(newPos);
        else if (nodeType === 'webhooks') setWebhooksPos(newPos);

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

  // Keyboard space listener for pan cursor
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        setIsSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  return (
    <div className="flex flex-col h-full w-full bg-slate-950 text-slate-100 overflow-hidden select-none">
      
      {/* Top Navbar */}
      <header className="h-16 px-6 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between z-30 shrink-0 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBackToList}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Back to AI Agents"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-white tracking-tight">
                {agent.name || 'AI Agent Workflow'}
              </h2>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                (agent as any).isActive !== false && (agent as any).status !== 'draft'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}>
                {(agent as any).isActive !== false && (agent as any).status !== 'draft' ? 'Active' : 'Draft'}
              </span>
            </div>
            <p className="text-xs text-slate-400 flex items-center gap-2">
              <span>Reasoning Engine: <code className="text-indigo-300 font-mono">{agent.modelConfig?.modelName || 'gpt-4o-mini'}</code></span>
              <span className="text-slate-600">•</span>
              <span>{attachedCategorized.totalCount} Capabilities Connected</span>
            </p>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {/* View / Edit SKILLS.md header button */}
          <button
            type="button"
            onClick={() => setSkillsModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="View & customize generated SKILLS.md"
          >
            <FileText className="w-3.5 h-3.5 text-sky-400" />
            View / Edit SKILLS.md
          </button>

          <button
            type="button"
            onClick={() => setTestDrawerOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md shadow-indigo-900/30 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Run Test Chat
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Agent Settings"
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
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white ring-1 ring-emerald-400/50' 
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
          {/* Bezier Connection Lines — 7 DISTINCT STRINGS WITH VIBRANT COLOR GRADIENTS */}
          <svg className="w-full h-full absolute inset-0 pointer-events-none z-0 overflow-visible" style={{ overflow: 'visible' }}>
            <defs>
              <linearGradient id="grad_trigger" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#818cf8" stopOpacity="0.85" />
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

              <linearGradient id="grad_mcpServers" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="grad_webSearch" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="grad_webhooks" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.9" />
              </linearGradient>
            </defs>

            {/* String 0: Trigger -> Agent Node */}
            <path
              d={getBezierPath(triggerPos.x + 320, triggerPos.y + 120, agentPos.x, agentPos.y + 160)}
              fill="none"
              stroke="url(#grad_trigger)"
              strokeWidth="2.5"
              strokeDasharray="4 4"
            />

            {/* String 1: Agent -> Integrations Node */}
            <path
              d={getBezierPath(agentPos.x + 360, agentPos.y + 100, integrationsPos.x, integrationsPos.y + 60)}
              fill="none"
              stroke="url(#grad_integrations)"
              strokeWidth="2.5"
            />

            {/* String 2: Agent -> MCP Clients Node */}
            <path
              d={getBezierPath(agentPos.x + 360, agentPos.y + 130, mcpClientsPos.x, mcpClientsPos.y + 60)}
              fill="none"
              stroke="url(#grad_mcpClients)"
              strokeWidth="2.5"
            />

            {/* String 3: Agent -> Automations Node */}
            <path
              d={getBezierPath(agentPos.x + 360, agentPos.y + 160, automationsPos.x, automationsPos.y + 60)}
              fill="none"
              stroke="url(#grad_automations)"
              strokeWidth="2.5"
            />

            {/* String 4: Agent -> Knowledge Bases Node */}
            <path
              d={getBezierPath(agentPos.x + 360, agentPos.y + 190, kbsPos.x, kbsPos.y + 60)}
              fill="none"
              stroke="url(#grad_kbs)"
              strokeWidth="2.5"
            />

            {/* String 5: Agent -> MCP Servers Node */}
            <path
              d={getBezierPath(agentPos.x + 360, agentPos.y + 100, mcpServersPos.x, mcpServersPos.y + 60)}
              fill="none"
              stroke="url(#grad_mcpServers)"
              strokeWidth="2"
              strokeDasharray="6 3"
            />

            {/* String 6: Agent -> Web Search Node */}
            <path
              d={getBezierPath(agentPos.x + 360, agentPos.y + 140, webSearchPos.x, webSearchPos.y + 60)}
              fill="none"
              stroke="url(#grad_webSearch)"
              strokeWidth="2.5"
            />

            {/* String 7: Agent -> Webhooks Node */}
            <path
              d={getBezierPath(agentPos.x + 360, agentPos.y + 180, webhooksPos.x, webhooksPos.y + 60)}
              fill="none"
              stroke="url(#grad_webhooks)"
              strokeWidth="2.5"
            />
          </svg>

          {/* NODE 1: Trigger / Access Control Node */}
          <div
            style={{ transform: `translate(${triggerPos.x}px, ${triggerPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'trigger')}
            className={`w-[320px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'trigger' ? 'border-indigo-500 shadow-indigo-500/20 ring-2 ring-indigo-500/30' : 'border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="p-4 border-b border-slate-800 flex items-center justify-between cursor-move bg-slate-900/70 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl border ${
                  (agent.triggerType || 'chat') === 'chat'
                    ? 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30'
                    : 'bg-purple-500/20 text-purple-400 border-purple-500/30'
                }`}>
                  {(agent.triggerType || 'chat') === 'chat' ? (
                    <MessageSquare className="w-4 h-4" />
                  ) : (
                    <Server className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">Execution Trigger</h4>
                  <p className="text-[10px] text-slate-400">
                    {(agent.triggerType || 'chat') === 'chat' ? 'Chat Widget & Public API' : 'MCP Tool Trigger'}
                  </p>
                </div>
              </div>
              {(agent.triggerType || 'chat') === 'chat' && (
                isPublicAgent ? (
                  <span title="Public access enabled">
                    <Unlock className="w-4 h-4 text-emerald-400" />
                  </span>
                ) : (
                  <span title="Private (owner only)">
                    <Lock className="w-4 h-4 text-amber-400" />
                  </span>
                )
              )}
            </div>

            <div className="p-4 space-y-3.5 text-xs">
              {/* Trigger Mode Switch */}
              <div className="grid grid-cols-2 p-1 bg-slate-950 border border-slate-800 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setAgent(prev => ({ ...prev, triggerType: 'chat' }));
                    setHasUnsavedChanges(true);
                  }}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    (agent.triggerType || 'chat') === 'chat'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Chat Widget
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAgent(prev => ({ ...prev, triggerType: 'mcp_server' }));
                    setHasUnsavedChanges(true);
                  }}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    agent.triggerType === 'mcp_server'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <Server className="w-3.5 h-3.5" />
                  MCP Server
                </button>
              </div>

              {/* Chat trigger options */}
              {(agent.triggerType || 'chat') === 'chat' ? (
                <div className="space-y-2.5">
                  <div className="p-3 bg-slate-950/70 border border-slate-800/80 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-300">Public Access</span>
                      <input
                        type="checkbox"
                        checked={isPublicAgent}
                        onChange={(e) => handleTogglePublicPrivate(e.target.checked)}
                        className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 bg-slate-900 cursor-pointer"
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {isPublicAgent 
                        ? 'Anyone with link or embedded widget can chat with this agent.'
                        : 'Requires authenticated session and token.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setWidgetEmbedOpen(true)}
                    className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-indigo-300 hover:text-white text-xs font-medium rounded-xl border border-slate-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    Widget Embed Code & URLs
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="p-3 bg-slate-950/70 border border-slate-800/80 rounded-xl space-y-1.5">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                      Target MCP Gateway
                    </span>
                    <span className="text-xs font-mono text-purple-300 truncate block">
                      {(agent.mcpTriggerConfig as any)?.targetServerName || (agent.mcpTriggerConfig as any)?.targetMcpServerName || 'Default Gateway'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setMcpTriggerOpen(true)}
                    className="w-full py-2 bg-purple-600/20 hover:bg-purple-600/30 text-purple-200 text-xs font-medium rounded-xl border border-purple-500/30 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    Configure MCP Expose Tool
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* NODE 2: Central AI Agent Reasoning Engine Node */}
          <div
            style={{ transform: `translate(${agentPos.x}px, ${agentPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'agent')}
            onDoubleClick={() => setSettingsOpen(true)}
            className={`w-[360px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'agent' ? 'border-indigo-500 shadow-indigo-500/30 ring-2 ring-indigo-500/40' : 'border-indigo-500/40 hover:border-indigo-500'
            }`}
          >
            <div className="p-4 border-b border-slate-800 flex items-center justify-between cursor-move bg-slate-900/70 rounded-t-2xl">
              <div 
                className="flex items-center gap-2.5 cursor-pointer group"
                onClick={() => setSettingsOpen(true)}
                title="Click to open Agent Settings"
              >
                <div className="p-2.5 rounded-xl bg-indigo-600 group-hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 transition-colors">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white group-hover:text-indigo-300 transition-colors flex items-center gap-1.5">
                    {agent.name || 'AI Agent'}
                  </h3>
                  <p className="text-[11px] text-indigo-300">Autonomous Reasoning Engine</p>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSettingsOpen(true);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                title="Agent Settings & Persona"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 text-xs">
              <div
                onClick={() => setSettingsOpen(true)}
                className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-indigo-500/50 hover:bg-slate-950 transition-all cursor-pointer group"
                title="Click to edit system instructions and persona prompt"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-semibold text-slate-400 group-hover:text-indigo-300 transition-colors">
                    Persona & System Prompt
                  </span>
                  <span className="text-[10px] text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 font-medium">
                    Configure <Sparkles className="w-2.5 h-2.5" />
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed line-clamp-3">
                  {agent.systemPrompt || agent.description || 'Configured autonomous agent with multi-step reasoning, tool dispatching, and conversation memory.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div 
                  onClick={() => setSettingsOpen(true)}
                  className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 hover:border-indigo-500/50 transition-all cursor-pointer group"
                  title="Click to configure foundation model and provider credentials"
                >
                  <span className="text-[10px] text-slate-400 group-hover:text-indigo-300 transition-colors block">Active Model</span>
                  <span className="text-xs font-semibold text-indigo-300 truncate block mt-0.5">
                    {agent.modelConfig?.modelName || 'gpt-4o-mini'}
                  </span>
                </div>
                <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Capabilities</span>
                  <span className="text-base font-bold text-white font-mono">{attachedCategorized.totalCount}</span>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setTestDrawerOpen(true)}
                  className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Test Live Agent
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
                  <p className="text-[10px] text-slate-400">Google Workspace, Slack, GitHub, CRM</p>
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
                  title="Attach Integration Actions"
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
                          group.tools.forEach(t => handleRemoveTool(t.id));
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
                  <p className="text-[10px] text-slate-400">Remote MCP endpoints & client tools</p>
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
                      <span className="text-slate-200 font-semibold block truncate">{item.displayName || item.name}</span>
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
                  <p className="text-[11px] text-slate-500">No MCP client tools attached.</p>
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
                  <p className="text-[10px] text-slate-400">Configure allowed endpoints and action policies</p>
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
                  title="Attach Automation Workflows"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-3 text-xs max-h-80 overflow-y-auto">
              {attachedCategorized.automations.length > 0 ? (
                attachedCategorized.automations.map(item => {
                  const allowedActions = getAutomationAllowedActions(item);
                  return (
                    <div key={item.id} className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <Cpu className="w-4 h-4 text-rose-400 shrink-0" />
                          <div className="min-w-0">
                            <span className="text-slate-200 font-bold block truncate">{item.displayName || item.name}</span>
                            <span className="text-[10px] text-slate-400 block truncate">{item.description}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingAutomationActionsId(item.id)}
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
                              onClick={() => handleToggleAutomationAction(item.id, opt.key)}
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
                  <p className="text-[10px] text-slate-400">Semantic vector search & document retrieval</p>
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
                      <span className="text-slate-200 font-semibold block truncate">{item.displayName || item.name}</span>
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

          {/* 5. MCP Servers Node (Movable Card) */}
          <div
            style={{ transform: `translate(${mcpServersPos.x}px, ${mcpServersPos.y}px)` }}
            onMouseDown={(e) => handleMouseDownNode(e, 'mcpServers')}
            className={`w-[420px] rounded-2xl bg-slate-900/95 border backdrop-blur-xl shadow-2xl absolute z-10 transition-shadow select-none ${
              draggingNode === 'mcpServers' ? 'border-violet-500 shadow-violet-500/30 ring-2 ring-violet-500/40' : 'border-violet-500/40 hover:border-violet-500'
            }`}
          >
            <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between cursor-move bg-slate-900/80 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-violet-500/20 text-violet-400 border border-violet-500/30">
                  <Server className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">MCP Gateways</h4>
                  <p className="text-[10px] text-slate-400">Expose full MCP server capabilities</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/20 text-violet-300 border border-violet-500/30">
                  {attachedCategorized.mcpServers.length} Active
                </span>
                <button
                  type="button"
                  onClick={() => openPickerForCategory('mcp_servers')}
                  className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                  title="Attach MCP Servers"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-2 text-xs max-h-56 overflow-y-auto">
              {attachedCategorized.mcpServers.length > 0 ? (
                attachedCategorized.mcpServers.map(item => (
                  <div key={item.id} className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between">
                    <div className="min-w-0 pr-2">
                      <span className="text-slate-200 font-semibold block truncate">{item.displayName || item.name}</span>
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
                  <p className="text-[11px] text-slate-500">No MCP servers attached.</p>
                  <button
                    type="button"
                    onClick={() => openPickerForCategory('mcp_servers')}
                    className="mt-1.5 text-xs text-violet-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Connect MCP Server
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
                  <p className="text-[10px] text-slate-400">Live Web Search & URL Content Scraper</p>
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
                  <div key={item.id} className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between">
                    <div className="min-w-0 pr-2">
                      <span className="text-slate-200 font-semibold block truncate">{item.displayName || item.name}</span>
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
                  <p className="text-[11px] text-slate-500">No search tools attached.</p>
                  <button
                    type="button"
                    onClick={() => openPickerForCategory('web_search')}
                    className="mt-1.5 text-xs text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Web Search Tools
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
              draggingNode === 'webhooks' ? 'border-emerald-500 shadow-emerald-500/30 ring-2 ring-emerald-500/40' : 'border-emerald-500/40 hover:border-emerald-500'
            }`}
          >
            <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between cursor-move bg-slate-900/80 rounded-t-2xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Webhooks & REST APIs</h4>
                  <p className="text-[10px] text-slate-400">Custom HTTP endpoints & webhooks</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {attachedCategorized.webhooks.length} Active
                </span>
                <button
                  type="button"
                  onClick={() => openPickerForCategory('webhooks')}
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
                      <span className="text-slate-200 font-semibold block truncate">{item.displayName || item.name}</span>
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
                    onClick={() => openPickerForCategory('webhooks')}
                    className="mt-1.5 text-xs text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Connect Webhook
                  </button>
                </div>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* Popups and Modals */}
      <AgentToolPickerModal
        isOpen={toolPickerOpen}
        onClose={() => setToolPickerOpen(false)}
        onAddTool={handleAddTool}
        onAddTools={handleAddTools}
        alreadyAttachedToolIds={(agent.tools || []).map(t => t.id || t.name)}
        initialTab={toolPickerTab}
        onNavigateView={onNavigateView}
      />

      <AgentWidgetEmbedModal
        isOpen={widgetEmbedOpen}
        onClose={() => setWidgetEmbedOpen(false)}
        agentId={agent.id}
        agentName={agent.name}
        config={agent.chatTriggerConfig || {}}
        onUpdateConfig={(cfg) => {
          setAgent(prev => ({ ...prev, chatTriggerConfig: cfg }));
          setHasUnsavedChanges(true);
        }}
      />

      <AgentMcpTriggerModal
        isOpen={mcpTriggerOpen}
        onClose={() => setMcpTriggerOpen(false)}
        agentName={agent.name}
        currentConfig={agent.mcpTriggerConfig}
        onSave={(cfg) => {
          setAgent(prev => ({ ...prev, mcpTriggerConfig: cfg }));
          setHasUnsavedChanges(true);
        }}
        onNavigateMcpView={() => onNavigateView('mcp')}
      />

      <AgentSettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        agentName={agent.name}
        systemPrompt={agent.systemPrompt || ''}
        onChangeSystemPrompt={(prompt) => {
          setAgent(prev => ({ ...prev, systemPrompt: prompt }));
          setHasUnsavedChanges(true);
        }}
        modelConfig={agent.modelConfig}
        onChangeModelConfig={(cfg) => {
          setAgent(prev => ({ ...prev, modelConfig: cfg }));
          setHasUnsavedChanges(true);
        }}
        memoryConfig={agent.memoryConfig}
        onChangeMemoryConfig={(cfg) => {
          setAgent(prev => ({ ...prev, memoryConfig: cfg }));
          setHasUnsavedChanges(true);
        }}
        maxSteps={agent.maxSteps}
        onChangeMaxSteps={(steps) => {
          setAgent(prev => ({ ...prev, maxSteps: steps }));
          setHasUnsavedChanges(true);
        }}
        onSaveSettings={async (settings) => {
          const updatedAgent: AiAgent = {
            ...agent,
            systemPrompt: settings.systemPrompt,
            modelConfig: settings.modelConfig,
            memoryConfig: settings.memoryConfig,
            maxSteps: settings.maxSteps
          };
          setAgent(updatedAgent);
          setHasUnsavedChanges(false);
          try {
            await onSaveAgent(updatedAgent);
          } catch (err) {
            console.error('Failed to auto-save agent settings:', err);
          }
        }}
        onNavigateVault={() => onNavigateView('vault')}
      />

      <AgentTestDrawer
        isOpen={testDrawerOpen}
        onClose={() => setTestDrawerOpen(false)}
        agent={agent}
      />

      <AgentSkillsModal
        isOpen={skillsModalOpen}
        onClose={() => setSkillsModalOpen(false)}
        agent={agent}
        onSaveSkillsMd={async (updatedMd) => {
          const updatedAgent = { ...agent, customSkillsMd: updatedMd };
          setAgent(updatedAgent);
          setHasUnsavedChanges(true);
          try {
            await onSaveAgent(updatedAgent);
            setHasUnsavedChanges(false);
          } catch (err) {
            console.error('Failed to auto-save skills.md:', err);
          }
        }}
      />

      {/* Automation Action Endpoints Configuration Modal */}
      {editingAutomationActionsId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            {/* Header */}
            <div className="p-4 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Automation Endpoint Controls</h3>
                  <h4 className="text-xs text-rose-400 font-medium">
                    {attachedCategorized.automations.find((a: any) => a.id === editingAutomationActionsId)?.displayName || 
                     attachedCategorized.automations.find((a: any) => a.id === editingAutomationActionsId)?.name || 
                     editingAutomationActionsId}
                  </h4>
                </div>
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

            {/* Options List */}
            <div className="p-5 max-h-80 overflow-y-auto space-y-3">
              {AUTOMATION_ACTION_OPTIONS.map((opt) => {
                const autoItem = (agent.tools || []).find(t => t.id === editingAutomationActionsId || t.name === editingAutomationActionsId);
                const allowedList = autoItem ? getAutomationAllowedActions(autoItem) : ['execute', 'details', 'runs'];
                const isAllowed = allowedList.includes(opt.key);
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
                {(() => {
                  const autoItem = (agent.tools || []).find(t => t.id === editingAutomationActionsId || t.name === editingAutomationActionsId);
                  const allowedList = autoItem ? getAutomationAllowedActions(autoItem) : ['execute', 'details', 'runs'];
                  return `${allowedList.length} of ${AUTOMATION_ACTION_OPTIONS.length} operations exposed to Agent`;
                })()}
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
