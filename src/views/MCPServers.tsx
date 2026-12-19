import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { getTypeIcon } from '../utils/icons';
import { Server, Database, Globe, Network, Plus, Check, Trash2, Copy, Wrench, Play, Key, RefreshCw, HelpCircle, ArrowRight, Shield, Zap, Sparkles, Terminal, Edit3, Lock, X, CheckSquare, Square, Cpu, Layers, Workflow, CheckCircle2, Bot, Loader2 } from 'lucide-react';
import { TestAndDeploySidebar } from '../components/ui/Modals/TestAndDeploySidebar';
import { SYSTEM_MCP_TOOLS, SYSTEM_MCP_CATEGORIES, SystemMcpToolDef } from '../utils/systemMcpTools';
import { getIntegrationKeyAndName } from '../utils/schemaHelper';
import { McpCanvas } from '../components/mcp/McpCanvas';
import { PageHeader } from '../components/layout/PageHeader';
import { fetchToolsCached } from '../utils/toolCache';

interface MCPServersProps {
  onStartTest?: (server: any) => void;
  activeTestingServerId?: string;
  activeTestingServer?: any;
  onNavigateToTools?: () => void;
}

export function MCPServers({ onStartTest, activeTestingServerId, activeTestingServer, onNavigateToTools }: MCPServersProps = {}) {
  const [selectedCanvasServer, setSelectedCanvasServer] = useState<any | null>(null);

  const [servers, setServers] = useState<any[]>([]);
  const [tools, setTools] = useState<any[]>([]);
  const [kbs, setKBs] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [automations, setAutomations] = useState<any[]>([]);
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [serverApiKeys, setServerApiKeys] = useState<Record<string, string>>({});
  
  const [isCreating, setIsCreating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = useRef(false);
  const [editingServerId, setEditingServerId] = useState<string | null>(null);
  const [newServerName, setNewServerName] = useState('');
  const [skillDescription, setSkillDescription] = useState('');
  const [selectedTools, setSelectedTools] = useState<string[]>([]);
  const [isMasterServer, setIsMasterServer] = useState(false);
  const [selectedSystemTools, setSelectedSystemTools] = useState<string[]>([]);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const [activeTabs, setActiveTabs] = useState<Record<string, 'sse' | 'http'>>({});
  
  const [testingServer, setTestingServer] = useState<any | null>(null);

  const fetchServers = async () => {
    try {
      const res = await fetch('/api/mcp', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setServers(data);
      } else {
        setServers([]);
      }
    } catch (err) {
      console.error(err);
      setServers([]);
    }
  };

  const fetchKBs = async () => {
    try {
      const res = await fetch('/api/kb', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setKBs(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchTools = async () => {
    try {
      const headers = { 'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` };
      const data = await fetchToolsCached('/api/tools', headers);
      if (Array.isArray(data)) {
        setTools(data);
      } else {
        setTools([]);
      }
    } catch (err) {
      console.error(err);
      setTools([]);
    }
  };

  const fetchApiKeys = async () => {
    try {
      const res = await fetch('/api/keys', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setApiKeys(data.filter((k: any) => k.name !== 'Internal System Key'));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAgents = async () => {
    try {
      const res = await fetch('/api/agents', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setAgents(data);
      } else {
        setAgents([]);
      }
    } catch (err) {
      console.error('Failed to fetch agents:', err);
      setAgents([]);
    }
  };

  const fetchAutomations = async () => {
    try {
      const res = await fetch('/api/automations', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setAutomations(data);
      } else {
        setAutomations([]);
      }
    } catch (err) {
      console.error('Failed to fetch automations:', err);
      setAutomations([]);
    }
  };

  const getServerAttachments = (server: any) => {
    const rawTools = Array.isArray(server.tools) ? server.tools : [];
    const isMaster = Boolean(server.config?.isMaster || server.config?.systemMcpEnabled);
    const enabledSysTools: string[] = Array.isArray(server.config?.enabledSystemTools)
      ? server.config.enabledSystemTools
      : (isMaster ? SYSTEM_MCP_TOOLS.map(t => t.name) : []);

    const appsMap = new Map<string, { name: string; count: number; iconType: string; integrationName?: string }>();
    const automationsList: any[] = [];
    const agentsList: any[] = [];
    const kbsList: any[] = [];
    const customToolsList: any[] = [];
    const systemToolsList: string[] = [...enabledSysTools];

    for (const id of rawTools) {
      if (typeof id !== 'string') continue;

      // Check if it's an automation
      if (id.startsWith('auto_') || id.startsWith('run_automation_') || id.startsWith('get_automation_status_') || automations.some(a => a.id === id)) {
        const cleanId = id.replace(/^auto_/, '').replace(/^run_automation_/, '').replace(/^get_automation_status_/, '').split('__')[0];
        const matchedAuto = automations.find(a => a.id === cleanId || a.id === id);
        automationsList.push({
          id,
          cleanId,
          name: matchedAuto?.name || cleanId.replace(/_/g, ' '),
          stepsCount: matchedAuto?.steps?.length || 0,
        });
        continue;
      }

      // Check if it's an agent
      if (id.startsWith('agent_') || agents.some(a => a.id === id || `agent_${a.id}` === id || id.replace('agent_', '') === a.id.replace('agent_', ''))) {
        const cleanId = id.replace(/^agent_/, '');
        const matchedAgent = agents.find(a => a.id === cleanId || a.id === id);
        agentsList.push({
          id,
          cleanId,
          name: matchedAgent?.name || `Agent (${cleanId})`,
          model: matchedAgent?.modelConfig?.modelName || 'gpt-4o-mini',
        });
        continue;
      }

      // Check if it's a KB
      if (id.startsWith('kb_') || id.startsWith('query_kb_') || kbs.some(k => k.id === id || `kb_${k.name}` === id)) {
        const cleanId = id.replace(/^query_kb_/, '').replace(/^kb_/, '');
        const matchedKb = kbs.find(k => k.id === cleanId || k.name === cleanId || k.id === id);
        kbsList.push({
          id,
          cleanId,
          name: matchedKb?.name || matchedKb?.title || `KB: ${cleanId}`,
        });
        continue;
      }

      // Check if it's a system tool
      if (id === 'search_web' || id === 'fetch_url' || id.startsWith('sys_') || SYSTEM_MCP_TOOLS.some(st => st.name === id)) {
        if (!systemToolsList.includes(id)) {
          systemToolsList.push(id);
        }
        continue;
      }

      // Check tools (integrations/apps vs custom webhooks)
      const isSubToolId = id.includes('__');
      const baseId = isSubToolId ? id.split('__')[0] : id;
      const resolvedMeta = server.resolvedToolMeta?.[baseId] || server.resolvedToolMeta?.[id];

      const matchedTool = tools.find(t => 
        t.id === id || 
        t.name === id || 
        t.id === baseId ||
        t.name === baseId ||
        (t.id && typeof t.id === 'string' && (t.id.toLowerCase() === id.toLowerCase() || t.id.toLowerCase() === baseId.toLowerCase())) || 
        (t.name && typeof t.name === 'string' && (t.name.toLowerCase() === id.toLowerCase() || t.name.toLowerCase() === baseId.toLowerCase()))
      );
      const isCustomWebhook = matchedTool ? (
        matchedTool.type === 'custom_tool' ||
        matchedTool.type === 'webhook' ||
        (matchedTool.config as any)?.type === 'custom_tool' ||
        (matchedTool.config as any)?.type === 'webhook' ||
        Boolean((matchedTool.config as any)?.url) ||
        Boolean(matchedTool.url)
      ) : false;

      const intMeta = (matchedTool && !isCustomWebhook) ? getIntegrationKeyAndName(matchedTool) : null;

      if (matchedTool) {
        const tConfig = matchedTool.config || {};
        const tName = matchedTool.name || '';

        if (isCustomWebhook) {
          customToolsList.push({
            id,
            name: matchedTool.displayName || matchedTool.name || id,
            description: matchedTool.description
          });
        } else if (
          intMeta || 
          resolvedMeta?.iconType === 'integration' ||
          tConfig.type === 'activepieces_app' || 
          tConfig.type === 'integration' || 
          tConfig.type === 'activepieces_subtool' || 
          tConfig.type === 'oauth' || 
          tConfig.integrationName ||
          id.startsWith('integration_')
        ) {
          const appKey = intMeta?.displayName || 
            resolvedMeta?.displayName ||
            (matchedTool.displayName && !/^tool[_-\s]/i.test(matchedTool.displayName) ? matchedTool.displayName.split(/\s+[–—-]\s+/)[0] : null) || 
            (matchedTool.name && !/^tool[_-\s]/i.test(matchedTool.name) ? matchedTool.name.split(/\s+[–—-]\s+/)[0] : null) || 
            'App Integration';

          const hasExplicitSubTools = !isSubToolId && rawTools.some((r: any) => typeof r === 'string' && r.startsWith(`${matchedTool.id}__`));
          const actionsCount = isSubToolId
            ? 1
            : hasExplicitSubTools
              ? 0
              : (Array.isArray(tConfig.enabledTools) && tConfig.enabledTools.length > 0 ? tConfig.enabledTools.length : 1);

          const existing = appsMap.get(appKey);
          if (existing) {
            existing.count += actionsCount;
          } else {
            appsMap.set(appKey, {
              name: appKey,
              count: actionsCount,
              iconType: 'integration',
              integrationName: intMeta?.key || resolvedMeta?.key || tConfig.integrationName || appKey
            });
          }
        } else if (tConfig.type === 'mcp' || tConfig.type === 'mcp_subtool' || tName.startsWith('mcp_') || id.startsWith('mcp_')) {
          const appKey = matchedTool.displayName || tName.replace(/^mcp_/, '') || 'MCP Client';
          const existing = appsMap.get(appKey);
          if (existing) {
            existing.count += 1;
          } else {
            appsMap.set(appKey, {
              name: appKey,
              count: 1,
              iconType: 'mcp',
              integrationName: appKey
            });
          }
        } else {
          customToolsList.push({
            id,
            name: matchedTool.displayName || matchedTool.name || id,
            description: matchedTool.description
          });
        }
      } else {
        // Fallback check using server.resolvedToolMeta or ID itself
        const dummyTool = { id, name: id, config: resolvedMeta ? { integrationName: resolvedMeta.key, type: 'integration' } : {} };
        const idIntMeta = getIntegrationKeyAndName(dummyTool) || (resolvedMeta ? { key: resolvedMeta.key, displayName: resolvedMeta.displayName } : null);
        if (idIntMeta) {
          const appKey = idIntMeta.displayName;
          const actionsCount = isSubToolId ? 1 : (resolvedMeta?.enabledCount || 1);
          const existing = appsMap.get(appKey);
          if (existing) {
            existing.count += actionsCount;
          } else {
            appsMap.set(appKey, {
              name: appKey,
              count: actionsCount,
              iconType: resolvedMeta?.iconType || 'integration',
              integrationName: idIntMeta.key
            });
          }
        } else {
          customToolsList.push({
            id,
            name: id,
            description: 'Custom Endpoint'
          });
        }
      }
    }

    const appsList = Array.from(appsMap.values());
    const totalAppsCount = appsList.length;
    const totalCapabilitiesCount = appsList.length + automationsList.length + agentsList.length + kbsList.length + customToolsList.length + (isMaster || systemToolsList.length > 0 ? systemToolsList.length : 0);
    const totalActionsCount = 
      appsList.reduce((acc, a) => acc + a.count, 0) + 
      automationsList.length + 
      agentsList.length + 
      kbsList.length + 
      customToolsList.length + 
      systemToolsList.length;

    return {
      appsList,
      totalAppsCount,
      automationsList,
      agentsList,
      kbsList,
      customToolsList,
      systemToolsList,
      totalCapabilitiesCount,
      totalActionsCount
    };
  };

  const getServerApiKey = (serverId: string, serverConfig?: any) => {
    if (serverApiKeys[serverId]) return serverApiKeys[serverId];
    const saved = localStorage.getItem(`mcp_api_key_${serverId}`);
    if (saved && apiKeys.some(k => k.keyHash === saved)) return saved;
    if (serverConfig?.selectedApiKeyHash && apiKeys.some(k => k.keyHash === serverConfig.selectedApiKeyHash)) {
      return serverConfig.selectedApiKeyHash;
    }
    if (apiKeys.length > 0) return apiKeys[0].keyHash;
    return '';
  };

  const handleSelectApiKeyForServer = async (serverId: string, keyHash: string, server: any) => {
    setServerApiKeys(prev => ({ ...prev, [serverId]: keyHash }));
    localStorage.setItem(`mcp_api_key_${serverId}`, keyHash);
    try {
      const currentConfig = server.config || {};
      await fetch(`/api/mcp/${serverId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          name: server.name,
          tools: server.tools,
          skillDescription: server.skillDescription,
          config: { ...currentConfig, selectedApiKeyHash: keyHash }
        })
      });
    } catch (err) {
      console.error('Failed to save selected API key on server:', err);
    }
  };

  useEffect(() => {
    fetchServers();
    fetchTools();
    fetchKBs();
    fetchAgents();
    fetchAutomations();
    fetchApiKeys();

    const handleServersUpdated = () => fetchServers();
    window.addEventListener('servers-updated', handleServersUpdated);
    return () => window.removeEventListener('servers-updated', handleServersUpdated);
  }, []);

  // Sync testingServer if it gets updated (e.g. deployed/undeployed)
  useEffect(() => {
    if (testingServer) {
      const updated = servers.find(s => s.id === testingServer.id);
      if (updated && JSON.stringify(updated) !== JSON.stringify(testingServer)) {
        setTestingServer(updated);
      }
    } else if (activeTestingServer && onStartTest) {
      const updated = servers.find(s => s.id === activeTestingServer.id);
      if (updated && JSON.stringify(updated) !== JSON.stringify(activeTestingServer)) {
        onStartTest(updated);
      }
    }
  }, [servers, testingServer, activeTestingServer, onStartTest]);

  const handleQuickCreateApiKey = async (targetServerId?: string) => {
    try {
      const name = `MCP Key (${new Date().toLocaleDateString()})`;
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({ name })
      });
      const data = await res.json();
      if (data.apiKey) {
        await fetchApiKeys();
        if (targetServerId) {
          setServerApiKeys(prev => ({ ...prev, [targetServerId]: data.apiKey }));
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateServer = async () => {
    if (isSavingRef.current || isSaving || !newServerName || (selectedTools.length === 0 && selectedSystemTools.length === 0)) return;

    isSavingRef.current = true;
    setIsSaving(true);
    try {
      const payload = { 
        name: newServerName, 
        tools: selectedTools,
        skillDescription: skillDescription,
        config: {
          isMaster: isMasterServer,
          systemMcpEnabled: isMasterServer || selectedSystemTools.length > 0,
          enabledSystemTools: selectedSystemTools
        }
      };

      let targetServerId = editingServerId;
      if (editingServerId) {
        await fetch(`/api/mcp/${editingServerId}`, {
          method: 'PUT',
          headers: { 
            'Content-Type': 'application/json',
             'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify(payload)
        });
      } else {
        const res = await fetch('/api/mcp', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
             'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify(payload)
        });
        const created = await res.json().catch(() => null);
        if (created?.id) {
          targetServerId = created.id;
        }
      }

      // Sync targetMcpServerId on attached agents
      if (targetServerId) {
        for (const ag of agents) {
          const isSelected = selectedTools.includes(ag.id) || selectedTools.includes(`agent_${ag.id}`) || selectedTools.some(id => id.replace('agent_', '') === ag.id.replace('agent_', ''));
          if (isSelected) {
            const cleanToolName = ag.mcpTriggerConfig?.toolName || `ask_agent_${ag.name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
            fetch(`/api/agents/${ag.id}`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
              },
              body: JSON.stringify({
                triggerType: 'mcp_server',
                mcpTriggerConfig: {
                  ...(ag.mcpTriggerConfig || {}),
                  targetMcpServerId: targetServerId,
                  toolName: cleanToolName,
                  toolDescription: ag.mcpTriggerConfig?.toolDescription || ag.description || `Autonomous AI Agent: ${ag.name}`
                }
              })
            }).catch(e => console.warn('Failed to sync agent trigger config:', e));
          }
        }
      }

      setIsCreating(false);
      setEditingServerId(null);
      setNewServerName('');
      setSkillDescription('');
      setSelectedTools([]);
      setIsMasterServer(false);
      setSelectedSystemTools([]);
      await fetchServers();
    } catch (err) {
      console.error('Failed to create/update MCP server:', err);
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleEditServer = (server: any) => {
    setSelectedCanvasServer(server);
  };

  const handleDeleteServer = async (id: string) => {
    try {
      await fetch(`/api/mcp/${id}`, {
        method: 'DELETE',
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      fetchServers();
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleDeploy = async (server: any) => {
    const isCurrentlyDeployed = !!server.config?.isDeployed;
    const endpoint = isCurrentlyDeployed ? `/api/mcp/${server.id}/undeploy` : `/api/mcp/${server.id}/deploy`;
    try {
      await fetch(endpoint, {
        method: 'POST',
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      fetchServers();
    } catch (err) {
      console.error(err);
    }
  };

  const handleCopyLink = (id: string, type: 'sse' | 'http' = 'sse') => {
    const keyToUse = getServerApiKey(id) || 'YOUR_API_KEY';
    const link = `${window.location.origin}/api/mcp/${id}/${type}?apiKey=${keyToUse}`;
    navigator.clipboard.writeText(link);
    setCopiedLink(id);
    setTimeout(() => setCopiedLink(null), 2000);
  };

  const toggleTool = (toolId: string) => {
    setSelectedTools(prev => 
      prev.includes(toolId) ? prev.filter(id => id !== toolId) : [...prev, toolId]
    );
  };

  const toggleAgent = (agentId: string) => {
    const prefixedId = agentId.startsWith('agent_') ? agentId : `agent_${agentId}`;
    const rawId = agentId.replace(/^agent_/, '');
    setSelectedTools(prev => {
      if (prev.includes(prefixedId) || prev.includes(rawId)) {
        return prev.filter(id => id !== prefixedId && id !== rawId);
      } else {
        return [...prev, prefixedId];
      }
    });
  };

  const isAgentSelected = (agentId: string) => {
    const prefixedId = agentId.startsWith('agent_') ? agentId : `agent_${agentId}`;
    const rawId = agentId.replace(/^agent_/, '');
    return selectedTools.includes(prefixedId) || selectedTools.includes(rawId);
  };

  const toggleSystemTool = (toolName: string) => {
    setSelectedSystemTools(prev => 
      prev.includes(toolName) ? prev.filter(t => t !== toolName) : [...prev, toolName]
    );
  };

  const autoTools = ['save_automation', 'edit_automation'];
  const webTools = ['search_web', 'fetch_url'];
  
  const hasAuto = autoTools.every(t => selectedSystemTools.includes(t));
  const hasWeb = webTools.every(t => selectedSystemTools.includes(t));

  const toggleAuto = () => {
    if (hasAuto) {
      setSelectedSystemTools(prev => prev.filter(t => !autoTools.includes(t)));
    } else {
      setSelectedSystemTools(prev => [...new Set([...prev, ...autoTools])]);
    }
  };

  const toggleWeb = () => {
    if (hasWeb) {
      setSelectedSystemTools(prev => prev.filter(t => !webTools.includes(t)));
    } else {
      setSelectedSystemTools(prev => [...new Set([...prev, ...webTools])]);
    }
  };

  const renderDefaultSystemBundles = () => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
      <label className={`flex items-center gap-3 p-3.5 border rounded-xl cursor-pointer transition-colors ${hasAuto ? 'bg-indigo-50 border-indigo-300 ring-2 ring-indigo-500/20 shadow-sm' : 'bg-white border-slate-200 hover:bg-slate-50'}`}>
        <div className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${hasAuto ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-slate-300'}`}>
          {hasAuto && <Check className="w-3.5 h-3.5 text-white" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-slate-900 truncate">Automations Module</div>
          <div className="text-[11px] text-slate-500 font-medium mt-0.5 truncate">save_automation, edit_automation</div>
        </div>
        <input type="checkbox" className="hidden" checked={hasAuto} onChange={toggleAuto} />
      </label>

      <label className={`flex items-center gap-3 p-3.5 border rounded-xl cursor-pointer transition-colors ${hasWeb ? 'bg-indigo-50 border-indigo-300 ring-2 ring-indigo-500/20 shadow-sm' : 'bg-white border-slate-200 hover:bg-slate-50'}`}>
        <div className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${hasWeb ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-slate-300'}`}>
          {hasWeb && <Check className="w-3.5 h-3.5 text-white" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-slate-900 truncate">Web Search Module</div>
          <div className="text-[11px] text-slate-500 font-medium mt-0.5 truncate">search_web, fetch_url</div>
        </div>
        <input type="checkbox" className="hidden" checked={hasWeb} onChange={toggleWeb} />
      </label>
    </div>
  );

  const handleSelectAllSystemTools = () => {
    setSelectedSystemTools(SYSTEM_MCP_TOOLS.map(t => t.name));
  };

  const handleDeselectAllSystemTools = () => {
    setSelectedSystemTools([]);
  };

  if (selectedCanvasServer) {
    return (
      <McpCanvas
        server={selectedCanvasServer}
        onSaveServer={async (updatedServer: any) => {
          const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
          const isNew = !updatedServer.id;
          const url = isNew ? '/api/mcp' : `/api/mcp/${updatedServer.id}`;
          const method = isNew ? 'POST' : 'PUT';
          const res = await fetch(url, {
            method,
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(updatedServer)
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to save MCP server');
          }
          const saved = await res.json();
          const finalSavedServer = {
            ...updatedServer,
            id: saved?.id || updatedServer.id
          };
          setSelectedCanvasServer(finalSavedServer);
          await fetchServers();
          return finalSavedServer;
        }}
        onBackToList={() => {
          setSelectedCanvasServer(null);
          fetchServers();
        }}
        onNavigateToTools={onNavigateToTools}
      />
    );
  }

  return (
    <div className="w-full h-full flex-1 flex flex-col overflow-y-auto px-6 sm:px-8 py-6 text-slate-900">
      <div className="w-full space-y-6 pb-12">
        <PageHeader
          title="MCP Servers"
          description="Design, build, and deploy Model Context Protocol endpoints on an interactive visual canvas."
          badge={`${servers.length} Active`}
          actions={
            <button 
              onClick={() => {
                setSelectedCanvasServer({
                  name: 'New MCP Server Bundle',
                  tools: [],
                  skillDescription: '',
                  config: {
                    isMasterServer: false,
                    selectedSystemTools: [],
                    canvasLayout: {
                      gatewayPosition: { x: 60, y: 140 },
                      serverPosition: { x: 440, y: 120 },
                      toolsPosition: { x: 880, y: 80 }
                    }
                  }
                });
              }}
              className="flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create MCP Server (Canvas)
            </button>
          }
        />

      {isCreating ? (
        <Card className="border-slate-200/80 shadow-md rounded-2xl overflow-hidden">
          <CardHeader className="bg-slate-50/70 border-b border-slate-100 pb-4">
            <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Server className="w-4 h-4 text-indigo-600" />
              {editingServerId ? 'Edit MCP Server Configuration' : 'Create New MCP Server Bundle'}
            </CardTitle>
            <p className="text-xs text-slate-500">Expose selected tools and system platform operations through an SSE / JSON-RPC server interface.</p>
          </CardHeader>
          <CardContent className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700">Server Name</label>
                  <input 
                    type="text" 
                    placeholder="e.g. Production Infrastructure MCP Server"
                    value={newServerName}
                    onChange={(e) => setNewServerName(e.target.value)}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium"
                  />
                </div>

                {/* Master Server Checkbox below Server Name */}
                <div className="p-3.5 bg-gradient-to-r from-indigo-50/80 to-purple-50/80 border border-indigo-200/80 rounded-xl flex items-start gap-3 transition-all hover:border-indigo-300">
                  <input 
                    type="checkbox" 
                    id="master-server-checkbox"
                    checked={isMasterServer}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsMasterServer(checked);
                      if (checked) {
                        if (selectedSystemTools.length === 0) {
                          setSelectedSystemTools(SYSTEM_MCP_TOOLS.map(t => t.name));
                        }
                        setActiveFilter('system_mcp');
                      } else if (activeFilter === 'system_mcp') {
                        setActiveFilter('all');
                      }
                    }}
                    className="mt-0.5 w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer shrink-0"
                  />
                  <label htmlFor="master-server-checkbox" className="cursor-pointer select-none space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-xs text-indigo-950 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-indigo-600" />
                        Enable Master / System MCP Gateway
                      </span>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-full border border-indigo-200">
                        Unify Tools
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Enables the dedicated <strong>System MCP</strong> tab to choose internal management tools (Automations, Governance & Approvals, Dynamic Variables, Knowledge Bases, and Audits) directly inside this server.
                    </p>
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700">Skill Instructions (Markdown Context)</label>
                <textarea 
                  placeholder="Describe guidance for LLM agent routing (retrieved via get_skill_md tool)"
                  value={skillDescription}
                  onChange={(e) => setSkillDescription(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 min-h-[120px] font-mono"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700">Attach Tools & Capabilities</span>
                    {isMasterServer && (
                      <span className="text-[10px] font-mono font-bold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full border border-indigo-200">
                        System MCP Active
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono">
                    <span className="text-indigo-600 font-bold">
                      {selectedTools.length + selectedSystemTools.length} total tools
                    </span>
                    <span className="text-slate-400 font-normal">
                      ({selectedTools.length} custom, {selectedSystemTools.length} system)
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                  {[
                    { id: 'all', label: 'All Custom Tools' },
                    { id: 'agents', label: `🤖 Agents (${agents.length})` },
                    { id: 'default_system', label: 'Default System Tools' },
                    ...(isMasterServer ? [{ id: 'system_mcp', label: `✨ Master System MCP (${selectedSystemTools.length}/${SYSTEM_MCP_TOOLS.length})` }] : []),
                    { id: 'webhook', label: 'Webhooks' },
                    { id: 'integration', label: 'Integrations' },
                    { id: 'mcp', label: 'MCP Servers' },
                    { id: 'kb', label: 'Knowledge Bases' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setActiveFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        activeFilter === f.id
                          ? f.id === 'system_mcp' ? 'bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-300' : 'bg-slate-900 text-white shadow-sm'
                          : f.id === 'system_mcp' ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-black border border-indigo-200' : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              
              {/* SYSTEM MCP TOOLS TAB VIEW */}
              {activeFilter === 'system_mcp' && (
                <div className="space-y-4 pt-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-indigo-50/60 rounded-xl border border-indigo-100">
                    <div className="text-xs text-indigo-950 font-medium">
                      Select which internal Master MCP tools from the API documentation should be exposed through this server.
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleSelectAllSystemTools}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                      >
                        Select All ({SYSTEM_MCP_TOOLS.length})
                      </button>
                      <button
                        type="button"
                        onClick={handleDeselectAllSystemTools}
                        className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Deselect All
                      </button>
                    </div>
                  </div>

                  <div className="space-y-6">
                    {SYSTEM_MCP_CATEGORIES.map(cat => {
                      const catTools = SYSTEM_MCP_TOOLS.filter(t => t.category === cat.id);
                      if (catTools.length === 0) return null;
                      const selectedInCat = catTools.filter(t => selectedSystemTools.includes(t.name)).length;

                      return (
                        <div key={cat.id} className="space-y-2.5">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                            <span className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                              <Workflow className="w-3.5 h-3.5 text-indigo-600" />
                              {cat.label}
                            </span>
                            <span className="text-[11px] font-mono font-bold text-slate-500">
                              {selectedInCat}/{catTools.length} selected
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {catTools.map(tool => {
                              const isSelected = selectedSystemTools.includes(tool.name);
                              return (
                                <div
                                  key={tool.name}
                                  onClick={() => toggleSystemTool(tool.name)}
                                  className={`p-3.5 rounded-xl border cursor-pointer flex items-start gap-3 transition-all ${
                                    isSelected
                                      ? 'bg-indigo-50/90 border-indigo-300 ring-2 ring-indigo-500/20 shadow-xs'
                                      : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                                  }`}
                                >
                                  <div className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                    isSelected ? 'bg-indigo-600 border-indigo-600' : 'border-slate-300 bg-white'
                                  }`}>
                                    {isSelected && <Check className="w-3 h-3 text-white" />}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="font-mono font-bold text-xs text-slate-900 truncate">
                                      {tool.name}
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                                      {tool.description}
                                    </p>
                                    {tool.inputSchema?.required && tool.inputSchema.required.length > 0 && (
                                      <div className="mt-2 text-[10px] font-mono text-slate-400 truncate">
                                        Req: {tool.inputSchema.required.join(', ')}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* DEFAULT SYSTEM TOOLS TAB VIEW */}
              {activeFilter === 'default_system' && (
                <div className="pt-4">
                  {renderDefaultSystemBundles()}
                </div>
              )}

              {/* CUSTOM TOOLS GRID VIEW */}
              {activeFilter !== 'system_mcp' && activeFilter !== 'default_system' && (
                <div className="pt-2">
                  {activeFilter === 'all' && (
                    <div className="mb-6 pt-2">
                      <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">System Defaults</div>
                      {renderDefaultSystemBundles()}
                      <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 mt-6 border-t border-slate-100 pt-4">Custom Tools</div>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {(() => {
                    const filteredItems = [
                      ...agents.map(a => ({...a, itemType: 'agent'})),
                      ...tools.map(t => ({...t, itemType: 'tool'})),
                      ...kbs.map(k => ({...k, itemType: 'kb'}))
                    ].filter(item => {
                      if (activeFilter === 'agents') return item.itemType === 'agent';
                      if (item.itemType === 'agent') return activeFilter === 'all';

                      const isMcp = item.config?.type === 'mcp' || item.config?.type === 'mcp_subtool' || (Boolean(item.name) && item.name.startsWith('mcp_')) || (Boolean(item.serverId) && item.serverId !== 'master');
                      const isKb = item.itemType === 'kb' || item.config?.type === 'knowledge-base' || item.config?.type === 'kb' || (Boolean(item.name) && item.name.startsWith('query_kb_'));
                      const isIntegration = Boolean(getIntegrationKeyAndName(item)) || item.config?.type === 'integration' || item.config?.type === 'activepieces_app' || item.config?.type === 'activepieces' || item.config?.type === 'activepieces_subtool' || item.config?.type === 'oauth' || item.config?.isIntegration === true || Boolean(item.config?.integrationName) || Boolean(item.parentToolId) || (Boolean(item.name) && item.name.includes('__') && !isMcp && !isKb);
                      const isWebhook = !isMcp && !isIntegration && !isKb;

                      if (activeFilter === 'all') return true;
                      if (activeFilter === 'kb') return isKb;
                      if (activeFilter === 'webhook') return isWebhook;
                      if (activeFilter === 'mcp') return isMcp;
                      if (activeFilter === 'integration') return isIntegration;
                      return false;
                    });
                    
                    if (filteredItems.length === 0) {
                      if (activeFilter === 'agents') {
                        return (
                          <div className="col-span-full py-12 text-center flex flex-col items-center">
                            <div className="w-12 h-12 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center mb-4">
                              <Bot className="w-6 h-6 text-purple-600" />
                            </div>
                            <h3 className="text-sm font-bold text-slate-800">No AI Agents found</h3>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                              Create autonomous AI agents in the Agents Studio with multi-step tools to expose them as callable MCP tools.
                            </p>
                          </div>
                        );
                      }

                      return (
                        <div className="col-span-full py-12 text-center flex flex-col items-center">
                           <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mb-4">
                             <Wrench className="w-6 h-6 text-slate-400" />
                           </div>
                           <h3 className="text-sm font-bold text-slate-800">No tools found</h3>
                           <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">No tools or integrations match this filter. Create a new tool to attach it.</p>
                           {onNavigateToTools && (
                             <button onClick={() => { setIsCreating(false); onNavigateToTools(); }} className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 shadow-sm transition-colors cursor-pointer">
                               Add New Tool
                             </button>
                           )}
                        </div>
                      );
                    }
                    
                    return filteredItems.map(item => {
                    if (item.itemType === 'agent') {
                      const isSelected = isAgentSelected(item.id);
                      const modelName = item.modelConfig?.modelName || 'gpt-4o-mini';
                      const toolsCount = Array.isArray(item.tools) ? item.tools.length : 0;
                      return (
                        <div 
                          key={`agent_${item.id}`} 
                          onClick={() => toggleAgent(item.id)}
                          className={`p-3.5 rounded-xl border cursor-pointer flex items-start gap-3 transition-all ${
                            isSelected 
                              ? 'bg-purple-50/90 border-purple-300 ring-2 ring-purple-500/20 shadow-sm' 
                              : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                          }`}
                        >
                          <div className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected ? 'bg-purple-600 border-purple-600' : 'border-slate-300 bg-white'
                          }`}>
                            {isSelected && <Check className="w-3 h-3 text-white" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-xs text-slate-900 truncate flex items-center gap-1.5">
                              <div className="w-5 h-5 rounded-md bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                                <Bot className="w-3.5 h-3.5 text-purple-600" />
                              </div>
                              <span className="truncate">{item.name}</span>
                              <span className="text-[9px] font-bold uppercase tracking-wider bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded border border-purple-200 shrink-0">
                                Agent
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 line-clamp-1 mt-1">
                              {item.description || item.systemPrompt || 'Autonomous reasoning agent with connected tools'}
                            </div>
                            <div className="flex items-center gap-2 mt-1.5 text-[10px] text-slate-400">
                              <span className="font-mono text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-100">
                                {modelName}
                              </span>
                              <span>•</span>
                              <span>{toolsCount} tool{toolsCount === 1 ? '' : 's'}</span>
                              <span>•</span>
                              <span className={item.status === 'active' ? 'text-emerald-600 font-semibold' : 'text-slate-400'}>
                                {item.status || 'active'}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    const isSelected = selectedTools.includes(item.id);
                    const isMcp = item.config?.type === 'mcp' || item.config?.type === 'mcp_subtool' || (Boolean(item.name) && item.name.startsWith('mcp_')) || (Boolean(item.serverId) && item.serverId !== 'master');
                    const isKb = item.itemType === 'kb' || item.config?.type === 'knowledge-base' || item.config?.type === 'kb' || (Boolean(item.name) && item.name.startsWith('query_kb_'));
                    const isIntegration = item.config?.type === 'integration' || item.config?.type === 'activepieces_app' || item.config?.type === 'activepieces' || item.config?.type === 'activepieces_subtool' || Boolean(item.config?.integrationName) || (Boolean(item.name) && item.name.includes('__') && !isMcp && !isKb);
                    const itemType = isKb ? 'kb' : isMcp ? 'mcp' : isIntegration ? 'integration' : 'webhook';

                    return (
                      <div 
                        key={item.id} 
                        onClick={() => toggleTool(item.id)}
                        className={`p-3.5 rounded-xl border cursor-pointer flex items-start gap-3 transition-all ${
                          isSelected 
                            ? 'bg-indigo-50/80 border-indigo-300 ring-2 ring-indigo-500/20 shadow-sm' 
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                        }`}
                      >
                        <div className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected ? 'bg-indigo-600 border-indigo-600' : 'border-slate-300 bg-white'
                        }`}>
                          {isSelected && <Check className="w-3 h-3 text-white" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-xs text-slate-900 truncate flex items-center gap-1.5">
                            <div className="w-3.5 h-3.5 flex items-center justify-center scale-75 shrink-0 origin-left opacity-75">{getTypeIcon(itemType, item.config?.integrationName || item.name)}</div>
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{item.description || 'No description'}</div>
                        </div>
                      </div>
                    );
                  });
                })()}
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-4 border-t border-slate-100">
              <button 
                onClick={handleCreateServer} 
                disabled={isSaving || !newServerName || (selectedTools.length === 0 && selectedSystemTools.length === 0)}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer flex items-center gap-2"
              >
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingServerId ? (isSaving ? 'Updating...' : 'Update Server') : (isSaving ? 'Saving...' : 'Save MCP Server')}
              </button>
              <button 
                onClick={() => {
                  setIsCreating(false);
                  setEditingServerId(null);
                  setIsMasterServer(false);
                  setSelectedSystemTools([]);
                }}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-all cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Stats Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs flex items-center gap-3.5 hover:border-slate-300 transition-all">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
                <Server className="w-5 h-5 text-indigo-600" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-slate-900 leading-tight">{servers.length}</div>
                <div className="text-xs font-semibold text-slate-500">Total Servers</div>
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs flex items-center gap-3.5 hover:border-slate-300 transition-all">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-slate-900 leading-tight">
                  {servers.reduce((sum, s) => sum + getServerAttachments(s).totalAppsCount, 0)}
                </div>
                <div className="text-xs font-semibold text-slate-500">Connected Apps</div>
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs flex items-center gap-3.5 hover:border-slate-300 transition-all">
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shrink-0">
                <Workflow className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-slate-900 leading-tight">
                  {servers.reduce((sum, s) => {
                    const att = getServerAttachments(s);
                    return sum + att.automationsList.length + att.agentsList.length;
                  }, 0)}
                </div>
                <div className="text-xs font-semibold text-slate-500">Automations & Agents</div>
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs flex items-center gap-3.5 hover:border-slate-300 transition-all">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-slate-900 leading-tight">
                  {servers.filter(s => s.config?.isDeployed !== false).length}
                </div>
                <div className="text-xs font-semibold text-slate-500">Active Endpoints</div>
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-2xs flex items-center gap-3.5 hover:border-slate-300 transition-all">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-slate-900 leading-tight">
                  {servers.filter(s => s.config?.isMaster || s.config?.systemMcpEnabled).length}
                </div>
                <div className="text-xs font-semibold text-slate-500">Master Gateways</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {servers.length === 0 ? (
              <div className="col-span-full text-center p-12 bg-white rounded-2xl border border-slate-200 border-dashed">
                <Server className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-base font-bold text-slate-900">No MCP Servers Configured</h3>
                <p className="text-xs text-slate-500 mt-1">Bundle tools, automations, agents, and apps into an MCP server to expose them to external AI assistants.</p>
                <button 
                  onClick={() => setIsCreating(true)}
                  className="mt-5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow transition-all cursor-pointer"
                >
                  Create First Server
                </button>
              </div>
            ) : (
              servers.map(server => {
                const attachments = getServerAttachments(server);
                const isTesting = activeTestingServerId === server.id || testingServer?.id === server.id;
                const isDeployed = server.config?.isDeployed !== false;
                const isMaster = Boolean(server.config?.isMaster || server.config?.systemMcpEnabled);
                const currentTab = activeTabs[server.id] || 'sse';
                const selectedKeyHash = getServerApiKey(server.id, server.config);
                const endpointUrl = `${window.location.origin}/api/mcp/${server.id}/${currentTab}?apiKey=${selectedKeyHash || 'YOUR_API_KEY'}`;

                return (
                  <div 
                    key={server.id} 
                    className="bg-white border border-slate-200/90 shadow-2xs rounded-2xl overflow-hidden hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between"
                  >
                    <div>
                      {/* Card Header */}
                      <div className="p-5 pb-4 border-b border-slate-100 bg-slate-50/50">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-base font-bold text-slate-900 truncate tracking-tight">{server.name}</h3>
                              {isMaster && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-100 text-indigo-800 border border-indigo-200 flex items-center gap-1 shadow-2xs">
                                  <Zap className="w-3 h-3 text-indigo-600" />
                                  Master Gateway
                                </span>
                              )}
                              {/* STATUS BADGE ONLY */}
                              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-2xs ${
                                isDeployed 
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${isDeployed ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                                {isDeployed ? 'Deployed (Live)' : 'Draft'}
                              </span>
                            </div>

                            {/* Summary Counts Bar */}
                            <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500 pt-0.5">
                              <span className="font-semibold text-indigo-600 font-mono">
                                {attachments.totalCapabilitiesCount} {attachments.totalCapabilitiesCount === 1 ? 'Capability' : 'Capabilities'}
                                {attachments.totalActionsCount > attachments.totalCapabilitiesCount ? ` (${attachments.totalActionsCount} actions)` : ''}
                              </span>
                              {attachments.totalAppsCount > 0 && (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100 font-medium">
                                  {attachments.totalAppsCount} {attachments.totalAppsCount === 1 ? 'App' : 'Apps'}
                                </span>
                              )}
                              {attachments.automationsList.length > 0 && (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-100 font-medium">
                                  {attachments.automationsList.length} {attachments.automationsList.length === 1 ? 'Automation' : 'Automations'}
                                </span>
                              )}
                              {attachments.agentsList.length > 0 && (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-100 font-medium">
                                  {attachments.agentsList.length} {attachments.agentsList.length === 1 ? 'Agent' : 'Agents'}
                                </span>
                              )}
                              {attachments.kbsList.length > 0 && (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-100 font-medium">
                                  {attachments.kbsList.length} KB
                                </span>
                              )}
                              {server.skillDescription && (
                                <span className="text-[10px] font-bold uppercase tracking-wider bg-purple-100/70 text-purple-800 px-2 py-0.5 rounded-full border border-purple-200">
                                  Skills Context
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Top Right Quick Actions */}
                          <div className="flex items-center gap-1 shrink-0">
                            <button 
                              onClick={() => handleEditServer(server)}
                              className="text-slate-400 hover:text-indigo-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                              title="Edit Server in Canvas"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => handleDeleteServer(server.id)}
                              className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                              title="Delete Server"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="p-5 space-y-4">
                        {/* Exposed Attachments & Apps */}
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Exposed Capabilities & Apps</span>
                          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                             {/* Connected Apps / Integrations */}
                             {attachments.appsList.map(app => (
                               <span 
                                 key={`app_${app.name}`}
                                 className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50/80 border border-blue-200 text-blue-900 text-xs font-medium shadow-2xs"
                               >
                                 <div className="w-3.5 h-3.5 flex items-center justify-center scale-75 shrink-0 origin-left">
                                   {getTypeIcon(app.iconType, app.integrationName || app.name)}
                                 </div>
                                 <span className="font-semibold">{app.name} ({app.count} {app.count === 1 ? 'tool' : 'tools'})</span>
                               </span>
                             ))}

                            {/* Automations */}
                            {attachments.automationsList.map(auto => (
                              <span 
                                key={`auto_${auto.id}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50/90 border border-emerald-200 text-emerald-900 text-xs font-medium shadow-2xs"
                              >
                                <Workflow className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span className="font-semibold truncate max-w-[150px]">{auto.name}</span>
                                <span className="text-[9px] bg-emerald-200/80 text-emerald-900 px-1.5 py-0.2 rounded font-sans font-bold">
                                  Workflow
                                </span>
                              </span>
                            ))}

                            {/* Agents */}
                            {attachments.agentsList.map(agent => (
                              <span 
                                key={`agent_${agent.id}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-50/90 border border-purple-200 text-purple-900 text-xs font-medium shadow-2xs"
                              >
                                <Bot className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                                <span className="font-semibold truncate max-w-[140px]">{agent.name}</span>
                                <span className="text-[9px] bg-purple-200/80 text-purple-900 px-1.5 py-0.2 rounded font-sans font-bold">
                                  Agent
                                </span>
                              </span>
                            ))}

                            {/* Knowledge Bases */}
                            {attachments.kbsList.map(kb => (
                              <span 
                                key={`kb_${kb.id}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50/90 border border-amber-200 text-amber-900 text-xs font-medium shadow-2xs"
                              >
                                <Database className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span className="font-semibold truncate max-w-[140px]">{kb.name}</span>
                                <span className="text-[9px] bg-amber-200/80 text-amber-900 px-1.5 py-0.2 rounded font-sans font-bold">
                                  KB
                                </span>
                              </span>
                            ))}

                            {/* Master / System Tools */}
                            {attachments.systemToolsList.length > 0 && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-mono font-bold shadow-2xs">
                                <Zap className="w-3 h-3 text-indigo-600 shrink-0" />
                                {attachments.systemToolsList.length} System Tools
                              </span>
                            )}

                            {/* Custom Endpoint Tools */}
                            {attachments.customToolsList.map(t => (
                              <span 
                                key={`custom_${t.id}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-xs font-mono"
                              >
                                <Wrench className="w-3 h-3 text-slate-500" />
                                <span className="truncate max-w-[130px]">{t.name}</span>
                              </span>
                            ))}

                            {attachments.totalCapabilitiesCount === 0 && (
                              <span className="text-xs text-slate-400 italic py-1">
                                No tools, apps, or automations attached yet. Open Canvas to design.
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Endpoint Stream Section (Without API key selector) */}
                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Endpoint Stream</span>
                            {/* SSE / HTTP Switch */}
                            <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                              <button
                                onClick={() => setActiveTabs(prev => ({ ...prev, [server.id]: 'sse' }))}
                                className={`px-2.5 py-0.5 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                                  currentTab === 'sse'
                                    ? 'bg-white text-indigo-700 shadow-2xs'
                                    : 'text-slate-500 hover:text-slate-700'
                                }`}
                              >
                                SSE
                              </button>
                              <button
                                onClick={() => setActiveTabs(prev => ({ ...prev, [server.id]: 'http' }))}
                                className={`px-2.5 py-0.5 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                                  currentTab === 'http'
                                    ? 'bg-white text-indigo-700 shadow-2xs'
                                    : 'text-slate-500 hover:text-slate-700'
                                }`}
                              >
                                HTTP
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <code className="flex-1 px-3.5 py-2.5 bg-slate-950 text-emerald-400 border border-slate-800 rounded-xl font-mono text-[11px] truncate select-all shadow-inner">
                              {endpointUrl}
                            </code>
                            <button 
                              onClick={() => handleCopyLink(server.id, currentTab)} 
                              className={`p-2.5 rounded-xl border transition-all shrink-0 cursor-pointer flex items-center justify-center ${
                                copiedLink === server.id
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                                  : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                              }`}
                              title={currentTab === 'http' ? "Copy HTTP URL" : "Copy SSE URL"}
                            >
                              {copiedLink === server.id ? (
                                <Check className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Card Footer: 2 Buttons (Open Canvas Builder & Test Panel) */}
                    <div className="p-4 border-t border-slate-100 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button 
                        className="py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
                        onClick={() => setSelectedCanvasServer(server)}
                      >
                        <Wrench className="w-4 h-4" />
                        Open Canvas Builder
                      </button>
                      <button 
                        className={`py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          isTesting 
                            ? 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-md shadow-emerald-500/20' 
                            : 'bg-slate-900 hover:bg-slate-800 text-white shadow-md shadow-slate-900/10'
                        }`} 
                        onClick={() => {
                          if (onStartTest) {
                            onStartTest(server);
                          } else {
                            setTestingServer(server);
                          }
                        }}
                      >
                        <Play className="w-4 h-4" />
                        {isTesting ? 'Active in Test Panel' : 'Test Panel'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {testingServer && !onStartTest && (
        <TestAndDeploySidebar 
          isOpen={true} 
          server={testingServer} 
          mode="server"
          allTools={tools}
          onClose={() => setTestingServer(null)}
          onUpdate={fetchServers}
        />
      )}
      </div>
    </div>
  );
}


