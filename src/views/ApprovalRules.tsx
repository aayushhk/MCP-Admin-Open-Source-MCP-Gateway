import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Plus, SlidersHorizontal, ArrowRight, Save, X, Trash2, Send, ExternalLink, CheckCircle2, AlertCircle, RefreshCw, ChevronDown, ChevronRight, Search, Zap, Cpu, Globe, Sliders, Pencil } from 'lucide-react';
import type { ApprovalRule } from '../types';
import { useDynamicVariables } from '../contexts/DynamicVariablesContext';
import { UnifiedToolSelector } from '../components/common/UnifiedToolSelector';
import { extractToolParams } from '../utils/schemaHelper';
import { PageHeader } from '../components/layout/PageHeader';
import { fetchToolsCached } from '../utils/toolCache';

export function ApprovalRules() {
  const { variables } = useDynamicVariables();
  const [rules, setRules] = useState<ApprovalRule[]>([]);
  const [tools, setTools] = useState<any[]>([]);
  const [servers, setServers] = useState<any[]>([]);
  const [automations, setAutomations] = useState<any[]>([]);
  const [formResponseMode, setFormResponseMode] = useState('ttd');
  const [formTtl, setFormTtl] = useState('30');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingRule, setEditingRule] = useState<ApprovalRule | null>(null);
  const [formToolName, setFormToolName] = useState('');
  
  const [conditionKey, setConditionKey] = useState('');
  const [conditionOperator, setConditionOperator] = useState('>');
  const [conditionValue, setConditionValue] = useState('');
  const [formCondition, setFormCondition] = useState(''); // Keep this for custom ones or when we merge them
  const [formAction, setFormAction] = useState('REQUIRE_APPROVAL');
  const [telegramPhone, setTelegramPhone] = useState('');
  const [formSecurityLevel, setFormSecurityLevel] = useState('HIGH');
  const [conditionType, setConditionType] = useState('all');
  const [jsCode, setJsCode] = useState('');

  const [filterText, setFilterText] = useState('');
  const [showFilter, setShowFilter] = useState(false);

  const [botInfo, setBotInfo] = useState<any>({});
  const [chatCheck, setChatCheck] = useState<any>({});
  const [telegramStatus, setTelegramStatus] = useState<any>(null);

  const [isToolDropdownOpen, setIsToolDropdownOpen] = useState(false);
  const [toolSearch, setToolSearch] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const toolDropdownRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (toolDropdownRef.current && !toolDropdownRef.current.contains(event.target as Node)) {
        setIsToolDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const groupedTools = React.useMemo(() => {
    return tools.reduce<Record<string, any[]>>((acc, tool) => {
      let groupName = 'Other Tools';
      let label = tool.name;

      if (tool.name.includes('__')) {
        const parts = tool.name.split('__');
        groupName = parts[0];
        label = parts.slice(1).join('__');
      } else if (tool.config?.type === 'mcp' || tool.config?.type === 'activepieces_app') {
        groupName = tool.name;
      }

      if (!acc[groupName]) acc[groupName] = [];
      acc[groupName].push({ ...tool, label });
      return acc;
    }, {});
  }, [tools]);

  const filteredGroups = React.useMemo(() => {
    const searchLower = toolSearch.toLowerCase();
    if (!searchLower) return groupedTools;
    
    const result: Record<string, any[]> = {};
    Object.entries(groupedTools).forEach(([groupName, groupTools]) => {
      if (groupName.toLowerCase().includes(searchLower)) {
        result[groupName] = groupTools as any[];
      } else {
        const matchingTools = (groupTools as any[]).filter(t => t.label.toLowerCase().includes(searchLower) || t.name.toLowerCase().includes(searchLower));
        if (matchingTools.length > 0) {
          result[groupName] = matchingTools;
        }
      }
    });
    return result;
  }, [groupedTools, toolSearch]);

  const fetchBotInfo = async () => {
    try {
      const res = await fetch('/api/telegram/info', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      if (res.ok) {
        const data = await res.json();
        setBotInfo(data);
      }
    } catch (e) {}
  };

  const fetchTelegramStatus = async () => {
    try {
      const res = await fetch('/api/telegram/status', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      if (res.ok) {
        const data = await res.json();
        setTelegramStatus(data);
      }
    } catch (e) {}
  };

  const checkTelegramChat = async (target: string) => {
    if (!target) {
      setChatCheck({});
      return;
    }
    try {
      const res = await fetch('/api/telegram/check-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({ target })
      });
      if (res.ok) {
        const data = await res.json();
        setChatCheck(data);
      }
    } catch (e) {}
  };

  const fetchRules = async () => {
    try {
      const res = await fetch('/api/rules', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      const data = await res.ok ? await res.json() : [];
      if (Array.isArray(data)) {
        setRules(data);
      } else {
        setRules([]);
      }
      
      const autoRes = await fetch('/api/automations', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      const autoData = await autoRes.ok ? await autoRes.json() : [];
      if (Array.isArray(autoData)) {
        setAutomations(autoData);
      } else {
        setAutomations([]);
      }
    } catch (error) {
      console.error(error);
      setRules([]);
    }
  };

  const fetchTools = async () => {
    try {
      const headers = { 
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` 
      };
      const [toolsData, serversRes, kbRes] = await Promise.all([
        fetchToolsCached('/api/tools?includeSubTools=true', headers),
        fetch('/api/mcp', { headers }),
        fetch('/api/kb', { headers })
      ]);

      const serversData = serversRes.ok ? await serversRes.json() : [];
      const kbData = kbRes.ok ? await kbRes.json() : [];

      const combinedTools: any[] = [];
      if (Array.isArray(toolsData)) {
        combinedTools.push(...toolsData.map(t => ({ ...t, serverId: t.serverId || 'master' })));
      }
      if (Array.isArray(kbData)) {
        combinedTools.push(...kbData.map(k => ({
          id: `query_kb_${k.id}`,
          name: `query_kb_${k.id}`,
          displayName: `Query KB: ${k.name}`,
          description: `Query Knowledge Base: ${k.name} (${k.description || ''})`,
          serverId: 'master',
          config: { type: 'knowledge-base' }
        })));
      }

      setTools(combinedTools);
      if (Array.isArray(serversData)) {
        setServers(serversData);
      } else {
        setServers([]);
      }
    } catch (error) {
      console.error(error);
      setTools([]);
      setServers([]);
    }
  };

  useEffect(() => {
    fetchRules();
    fetchTools();
    fetchBotInfo();
    fetchTelegramStatus();

    const handleToolsUpdated = () => {
      fetchTools();
    };
    window.addEventListener('tools-updated', handleToolsUpdated);
    window.addEventListener('tools-cache-updated', handleToolsUpdated);

    const preselected = sessionStorage.getItem('preselectedToolRule');
    if (preselected) {
      setFormToolName(preselected);
      setShowAddForm(true);
      sessionStorage.removeItem('preselectedToolRule');
    }

    const statusInterval = setInterval(fetchTelegramStatus, 30000);
    return () => {
      clearInterval(statusInterval);
      window.removeEventListener('tools-updated', handleToolsUpdated);
      window.removeEventListener('tools-cache-updated', handleToolsUpdated);
    };
  }, []);

  useEffect(() => {
    if (formAction === 'TELEGRAM_APPROVAL' && telegramPhone.trim()) {
      checkTelegramChat(telegramPhone.trim());
      const interval = setInterval(() => {
        checkTelegramChat(telegramPhone.trim());
        fetchTelegramStatus();
      }, 15000);
      return () => clearInterval(interval);
    } else {
      setChatCheck({});
    }
  }, [formAction, telegramPhone]);

  const handleDelete = async (id: string) => {
    try {
      await fetch(`/api/rules/${id}`, { 
        method: 'DELETE',
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      fetchRules();
    } catch (error) {
      console.error(error);
    }
  };

  const getToolVariables = (tool: any) => {
    if (!tool) return [];
    const params = extractToolParams(tool);
    return params.map((p, idx) => ({
      id: String(idx + 1),
      key: p.name,
      label: p.label,
      type: p.type === 'number' ? 'int' : p.type === 'boolean' ? 'boolean' : 'string',
      description: p.description,
      required: p.required
    }));
  };

  const selectedTool = tools.find(t => t.name === formToolName);
  const availableKeys = selectedTool ? getToolVariables(selectedTool) : [];

  const detectDataType = (key: string): 'string' | 'int' | 'boolean' => {
    if (!key) return 'string';
    // 1. Check global variables
    const gVar = variables.find(v => v.key === key);
    if (gVar) {
      if (gVar.type === 'number') return 'int';
      if (gVar.type === 'boolean') return 'boolean';
      return 'string';
    }
    // 2. Check tool schema properties
    if (selectedTool && selectedTool.schema) {
      const schemasToSearch = [
        selectedTool.schema.properties,
        selectedTool.schema.inputSchema?.properties,
        selectedTool.schema.input_schema?.properties,
        selectedTool.schema.api_schema?.request_body_schema?.properties
      ];
      for (const props of schemasToSearch) {
        if (props && typeof props === 'object' && (props as any)[key]) {
          const t = (props as any)[key].type;
          if (t === 'integer' || t === 'number') return 'int';
          if (t === 'boolean') return 'boolean';
          return 'string';
        }
      }
    }
    return 'string';
  };

  const selectedDataType = detectDataType(conditionKey);

  const getOperatorsForType = (type: 'string' | 'int' | 'boolean') => {
    switch (type) {
      case 'string':
        return [
          { value: '==', label: 'Equals (==)' },
          { value: '!=', label: 'Not Equals (!=)' },
          { value: 'starts_with', label: 'Starts With' },
          { value: 'ends_with', label: 'Ends With' },
          { value: 'contains', label: 'Contains' },
          { value: 'matches', label: 'Matches Regex' },
          { value: 'is_empty', label: 'Is Empty' },
          { value: 'is_not_empty', label: 'Is Not Empty' },
          { value: 'length_eq', label: 'Length Equals' },
          { value: 'length_gt', label: 'Length Greater Than' },
          { value: 'length_lt', label: 'Length Less Than' },
          { value: 'js', label: 'Advanced JS Filter' }
        ];
      case 'int':
        return [
          { value: '==', label: 'Equals (==)' },
          { value: '!=', label: 'Not Equals (!=)' },
          { value: '>', label: 'Greater Than (>)' },
          { value: '<', label: 'Less Than (<)' },
          { value: '>=', label: 'Greater Than or Equal (>=)' },
          { value: '<=', label: 'Less Than or Equal (<=)' },
          { value: 'js', label: 'Advanced JS Filter' }
        ];
      case 'boolean':
        return [
          { value: 'eq_true', label: 'Equals True' },
          { value: 'eq_false', label: 'Equals False' },
          { value: 'js', label: 'Advanced JS Filter' }
        ];
    }
  };

  useEffect(() => {
    if (!editingRule && formToolName && !conditionKey) {
      if (availableKeys.length > 0) {
        setConditionKey(availableKeys[0].key);
      }
    }
  }, [formToolName, availableKeys.length]);

  useEffect(() => {
    const ops = getOperatorsForType(selectedDataType);
    if (ops.length > 0) {
      const isValid = ops.some(op => op.value === conditionOperator);
      if (!isValid) {
        setConditionOperator(ops[0].value);
      }
    }
  }, [conditionKey, selectedDataType]);

  const resetFormState = () => {
    setShowAddForm(false);
    setEditingRule(null);
    setFormToolName('');
    setFormCondition('');
    setConditionKey('');
    setConditionValue('');
    setJsCode('');
    setFormAction('REQUIRE_APPROVAL');
    setTelegramPhone('');
    setFormSecurityLevel('HIGH');
    setConditionType('all');
    setFormResponseMode('ttd');
    setFormTtl('30');
  };

  const handleStartEdit = (rule: ApprovalRule) => {
    setEditingRule(rule);
    setShowAddForm(true);
    setFormToolName(rule.toolName);
    setFormAction(rule.action || 'REQUIRE_APPROVAL');
    setTelegramPhone(rule.telegramPhone || '');
    setFormSecurityLevel(rule.securityLevel || 'HIGH');
    setFormResponseMode(rule.responseMode || 'ttd');
    setFormTtl(String(rule.ttl || 30));

    // Parse condition
    if (!rule.condition || rule.condition === '*' || rule.condition === 'always') {
      setConditionType('all');
      setConditionKey('');
      setConditionValue('');
      setJsCode('');
      setConditionOperator('>');
    } else {
      try {
        const parsed = JSON.parse(rule.condition);
        setConditionType('specific');
        setConditionKey(parsed.key || '');
        setConditionOperator(parsed.operator || '==');
        setConditionValue(parsed.value !== undefined ? String(parsed.value) : '');
        setJsCode(parsed.jsCode || '');
      } catch (e) {
        setConditionType('specific');
        setConditionKey('');
        setConditionValue(rule.condition);
        setConditionOperator('==');
      }
    }
  };

  const handleSaveRule = async () => {
    let finalCondition = '*';
    if (conditionType === 'specific') {
      if (conditionKey) {
        const payload = {
          key: conditionKey,
          dataType: selectedDataType,
          operator: conditionOperator,
          value: conditionValue,
          jsCode: conditionOperator === 'js' ? jsCode : undefined
        };
        finalCondition = JSON.stringify(payload);
      } else if (conditionValue) {
        finalCondition = conditionValue;
      }
    }

    if (!formToolName || !finalCondition || !formAction) return;
    try {
      if (editingRule) {
        await fetch(`/api/rules/${editingRule.id}`, {
          method: 'PUT',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify({
            toolName: formToolName,
            condition: finalCondition,
            action: formAction,
            telegramPhone: telegramPhone,
            isActive: editingRule.isActive,
            responseMode: formResponseMode,
            ttl: parseInt(formTtl, 10) || 30,
            securityLevel: formSecurityLevel
          })
        });
      } else {
        await fetch('/api/rules', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
          },
          body: JSON.stringify({
            toolName: formToolName,
            condition: finalCondition,
            action: formAction,
            telegramPhone: telegramPhone,
            isActive: true,
            responseMode: formResponseMode,
            ttl: parseInt(formTtl, 10) || 30,
            securityLevel: formSecurityLevel
          })
        });
      }

      resetFormState();
      fetchRules();
    } catch (error) {
      console.error(error);
    }
  };

  const handleToggle = async (id: string, currentStatus: boolean) => {
    try {
      await fetch(`/api/rules/${id}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({ isActive: !currentStatus })
      });
      fetchRules();
    } catch (error) {
      console.error(error);
    }
  };

  const renderConditionText = (conditionStr: string) => {
    if (!conditionStr || conditionStr === '*') return 'All Cases';
    if (!conditionStr.startsWith('{')) return conditionStr;

    try {
      const cond = JSON.parse(conditionStr);
      const { key, dataType, operator, value, jsCode } = cond;
      
      const opLabels: Record<string, string> = {
        '==': 'equals',
        '!=': 'does not equal',
        'starts_with': 'starts with',
        'ends_with': 'ends with',
        'contains': 'contains',
        'matches': 'matches regex',
        'is_empty': 'is empty',
        'is_not_empty': 'is not empty',
        'length_eq': 'length equals',
        'length_gt': 'length >',
        'length_lt': 'length <',
        '>': 'is greater than',
        '<': 'is less than',
        '>=': 'is >=',
        '<=': 'is <=',
        'eq_true': 'is true',
        'eq_false': 'is false',
        'js': 'custom JS filter'
      };

      const opLabel = opLabels[operator] || operator;
      const dataTypeBadge = (
        <span className="text-[10px] font-mono bg-slate-100 text-slate-500 px-1 py-0.5 rounded uppercase font-bold mr-1.5">
          {dataType === 'int' ? 'int' : dataType}
        </span>
      );

      if (operator === 'is_empty' || operator === 'is_not_empty' || operator === 'eq_true' || operator === 'eq_false') {
        return (
          <span className="inline-flex items-center">
            {dataTypeBadge}
            <span className="font-semibold text-slate-800 font-mono">{key}</span>&nbsp;{opLabel}
          </span>
        );
      }

      if (operator === 'js') {
        return (
          <span className="inline-flex items-center">
            {dataTypeBadge}
            <span className="font-semibold text-slate-800 font-mono">{key}</span>&nbsp;passes&nbsp;
            <code className="text-xs bg-slate-100 px-1 rounded text-purple-600 font-mono font-medium max-w-xs truncate" title={jsCode || value}>
              {jsCode || value}
            </code>
          </span>
        );
      }

      return (
        <span className="inline-flex items-center">
          {dataTypeBadge}
          <span className="font-semibold text-slate-800 font-mono">{key}</span>&nbsp;{opLabel}&nbsp;
          <span className="font-medium text-blue-600 font-mono">"{value}"</span>
        </span>
      );
    } catch (e) {
      return conditionStr;
    }
  };

  const filteredRules = rules.filter(rule => 
    rule.toolName.toLowerCase().includes(filterText.toLowerCase()) || 
    rule.action.toLowerCase().includes(filterText.toLowerCase()) ||
    rule.condition.toLowerCase().includes(filterText.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Approval Rules"
        description="Configure variable thresholds, operator parameters, and governance for human-in-the-loop interventions."
        badge={`${rules.length} Rules`}
        badgeVariant="brand"
        icon={<Sliders className="w-5 h-5 text-indigo-600" />}
        actions={
          <Button variant="primary" className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs cursor-pointer" onClick={() => setShowAddForm(true)}>
            <Plus className="w-4 h-4" />
            New Rule
          </Button>
        }
      />

      {showAddForm && (
        <Card className={`border shadow-sm !overflow-visible ${editingRule ? 'border-indigo-300 bg-indigo-50/40 ring-1 ring-indigo-200' : 'border-blue-200 bg-blue-50/50'}`}>
          <CardHeader className={`flex flex-row items-center justify-between py-3 border-b ${editingRule ? 'border-indigo-100 bg-indigo-50/60' : 'border-blue-100'}`}>
            <div className="flex items-center gap-2">
              {editingRule ? (
                <div className="p-1.5 rounded-md bg-indigo-100 text-indigo-700">
                  <Pencil className="w-4 h-4" />
                </div>
              ) : (
                <div className="p-1.5 rounded-md bg-blue-100 text-blue-700">
                  <Plus className="w-4 h-4" />
                </div>
              )}
              <div>
                <CardTitle className={`text-sm font-semibold ${editingRule ? 'text-indigo-950' : 'text-blue-900'}`}>
                  {editingRule ? `Edit Approval Rule (${editingRule.id})` : 'Add New Logic Rule'}
                </CardTitle>
                {editingRule && (
                  <p className="text-[11px] text-indigo-600 font-medium">
                    Updating guardrail configuration for tool <span className="font-mono font-bold text-indigo-800">{editingRule.toolName}</span>
                  </p>
                )}
              </div>
            </div>
            <button onClick={resetFormState} className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-200/50 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </CardHeader>
          <CardContent className="p-4 flex flex-col gap-4">
            <div className="flex gap-4 items-end">
              <div className="flex-[2] space-y-1">
                <label className="text-xs font-medium text-slate-700">Tool / Action to Govern</label>
                <UnifiedToolSelector
                  selectedToolName={formToolName}
                  allTools={tools}
                  allServers={servers}
                  onToolCreated={fetchTools}
                  onSelect={(t) => {
                    setFormToolName(t.name);
                    setConditionKey('');
                  }}
                />
              </div>
              <div className="flex-1 space-y-1">
                <label className="text-xs font-medium text-slate-700">Action</label>
                <select
                  value={formAction}
                  onChange={(e) => setFormAction(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                >
                  <option value="REQUIRE_APPROVAL">Require Approval</option>
                  <option value="AUTO_APPROVE">Auto-Approve</option>
                  <option value="TELEGRAM_APPROVAL">Telegram Approval</option>
                  <option value="BLOCK">Block Execution</option>
                  <option value="CONNECT_AUTOMATION">Run Automation</option>
                </select>
              </div>
              {formAction === 'CONNECT_AUTOMATION' && (
                <div className="flex-[2] space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700">Automation Trigger Info</label>
                  </div>
                  <div className="text-xs text-slate-500 bg-slate-50 p-2 rounded border border-slate-200">
                    To connect an automation, go to the <strong>Automations</strong> tab, create an automation, and set its trigger to this Approval Rule.
                  </div>
                </div>
              )}
              {formAction === 'TELEGRAM_APPROVAL' && (
                <div className="flex-[2] space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700">Telegram Username/Chat ID</label>
                    {chatCheck.active !== undefined && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                        chatCheck.active ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-rose-100 text-rose-800 border border-rose-200'
                      }`}>
                        {chatCheck.active ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Chat ID Active ({chatCheck.chatId})
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-3 h-3 text-rose-600" />
                            Chat ID Inactive / Expired
                          </>
                        )}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2 items-center">
                    <input
                      type="text"
                      value={telegramPhone}
                      onChange={(e) => setTelegramPhone(e.target.value)}
                      placeholder="e.g. @username or 123456"
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const url = botInfo.helloUrl || (botInfo.botUsername ? `https://t.me/${botInfo.botUsername}?start=hello` : null);
                        if (url) {
                          window.open(url, '_blank', 'noopener,noreferrer');
                        } else {
                          alert('Telegram Bot Token not configured. Please add TELEGRAM_BOT_TOKEN in Settings/Secrets.');
                        }
                      }}
                      className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs rounded-md flex items-center gap-1.5 shrink-0 shadow-sm transition-colors"
                      title="Open Telegram and send 'hello' to link Chat ID"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Open Bot in Telegram (Hello)</span>
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </button>
                  </div>
                  {chatCheck.error && !chatCheck.active && telegramPhone.trim() && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded border border-amber-200 flex items-center gap-1.5 mt-1">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>{chatCheck.error}</span>
                    </p>
                  )}
                </div>
              )}
              <div className="flex-1 space-y-1">
                <label className="text-xs font-medium text-slate-700">Security Level</label>
                <select
                  value={formSecurityLevel}
                  onChange={(e) => setFormSecurityLevel(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                >
                  <option value="HIGH">High Risk</option>
                  <option value="MEDIUM">Medium Risk</option>
                  <option value="LOW">Low Risk</option>
                </select>
              </div>
              <div className="flex-1 space-y-1">
                <label className="text-xs font-medium text-slate-700">Response Mode</label>
                <select
                  value={formResponseMode}
                  onChange={(e) => setFormResponseMode(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                >
                  <option value="ttd">TTD (Wait for Response)</option>
                  <option value="anytime">Anytime (Notify Later)</option>
                </select>
              </div>
              {formResponseMode === 'ttd' && (
                <div className="w-24 space-y-1">
                  <label className="text-xs font-medium text-slate-700">TTL (sec)</label>
                  <input
                    type="number"
                    value={formTtl}
                    onChange={(e) => setFormTtl(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm"
                    min="1"
                  />
                </div>
              )}
            </div>
            
            <div className="p-4 bg-slate-50 border border-slate-100 rounded-lg space-y-3">
              <div className="flex justify-between items-center">
                <label className="text-xs font-medium text-slate-700">Rule Condition</label>
                <div className="flex gap-2">
                  <button 
                    onClick={() => setConditionType('all')}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${conditionType === 'all' ? 'bg-blue-100 text-blue-700 border border-blue-200' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}
                  >
                    All Cases
                  </button>
                  <button 
                    onClick={() => setConditionType('specific')}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${conditionType === 'specific' ? 'bg-blue-100 text-blue-700 border border-blue-200' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}
                  >
                    Specific Payload
                  </button>
                </div>
              </div>
              
              {conditionType === 'all' ? (
                <div className="text-sm text-slate-500 italic p-2 bg-white border border-slate-200/60 rounded-md">
                  This rule will apply to <strong>all executions</strong> of this tool.
                </div>
              ) : !formToolName ? (
                <div className="text-sm text-slate-500 italic p-2 bg-white border border-slate-200/60 rounded-md">
                  Please select a tool first to see its available variables.
                </div>
              ) : availableKeys.length > 0 ? (
                <div className="space-y-3">
                  {/* Parameter Reference Grid */}
                  <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-blue-600" />
                        Discovered Tool Parameters ({availableKeys.length}):
                      </span>
                      <span className="text-[10px] text-slate-400 font-normal">Click any parameter below to create a rule</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {availableKeys.map(v => (
                        <div
                          key={v.id}
                          onClick={() => setConditionKey(v.key)}
                          className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                            conditionKey === v.key 
                              ? 'bg-blue-50 border-blue-300 text-blue-900 shadow-2xs' 
                              : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100/70 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-0.5">
                            <span className="font-mono font-bold text-xs truncate">{v.key}</span>
                            <span className="text-[9px] px-1 py-0.2 bg-white border border-slate-200 rounded text-slate-500 font-sans uppercase">
                              {v.type}
                            </span>
                          </div>
                          {v.description && (
                            <p className="text-[10px] text-slate-500 line-clamp-1">
                              {v.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-4 items-center">
                    <div className="flex-1">
                      <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">Selected Parameter for Rule</label>
                      <select 
                        className="px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm w-full font-mono text-blue-600 font-medium"
                        value={conditionKey}
                        onChange={(e) => setConditionKey(e.target.value)}
                      >
                        <option value="">Select a variable...</option>
                        {availableKeys.map(v => (
                          <option key={v.id} value={v.key}>{v.key} ({v.type})</option>
                        ))}
                      </select>
                    </div>
                    
                    <div className="shrink-0 pt-5">
                      <Badge variant={selectedDataType === 'int' ? 'info' : selectedDataType === 'boolean' ? 'success' : 'default'} className="font-bold font-mono">
                        {selectedDataType === 'int' ? 'INT / NUMBER' : selectedDataType === 'boolean' ? 'BOOLEAN' : 'STRING'}
                      </Badge>
                    </div>

                    <div className="flex-1">
                      <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">Condition / Operator</label>
                      <select 
                        className="px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm w-full"
                        value={conditionOperator}
                        onChange={(e) => setConditionOperator(e.target.value)}
                      >
                        {getOperatorsForType(selectedDataType).map(op => (
                          <option key={op.value} value={op.value}>{op.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {conditionOperator === 'js' ? (
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Custom JS Filtering Function</label>
                      <textarea
                        rows={3}
                        placeholder="e.g. (value, args) => value.length > 5 && args.user === 'admin'"
                        value={jsCode}
                        onChange={(e) => setJsCode(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm font-mono text-purple-700"
                      />
                      <p className="text-[11px] text-slate-500">
                        Write a valid JavaScript arrow function. It receives <code>value</code> (the variable value) and <code>args</code> (the full payload) as arguments.
                      </p>
                    </div>
                  ) : (conditionOperator !== 'is_empty' && conditionOperator !== 'is_not_empty' && conditionOperator !== 'eq_true' && conditionOperator !== 'eq_false') ? (
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Match Value</label>
                      <input 
                        type="text" 
                        placeholder={selectedDataType === 'int' ? "e.g. 100" : "e.g. Apple-and2cats"}
                        value={conditionValue}
                        onChange={(e) => setConditionValue(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-md text-sm font-mono"
                      />
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="text-sm text-slate-500 italic p-2 bg-white border border-slate-200/60 rounded-md">
                  No dynamic variables or arguments found in this tool's schema structure.
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/60">
              <Button variant="ghost" size="sm" onClick={resetFormState}>
                Cancel
              </Button>
              <Button 
                variant="primary" 
                size="sm" 
                className={`gap-1.5 ${editingRule ? 'bg-indigo-600 hover:bg-indigo-700' : ''}`}
                onClick={handleSaveRule}
              >
                {editingRule ? (
                  <>
                    <Save className="w-4 h-4" />
                    Update Rule
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    Save Rule
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Active Logic</CardTitle>
          <div className="flex items-center gap-4">
            {showFilter && (
              <input
                type="text"
                placeholder="Filter rules..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="px-3 py-1 bg-white border border-slate-200 rounded-md text-sm outline-none focus:border-blue-400"
                autoFocus
              />
            )}
            <Button variant="ghost" size="sm" className="gap-2" onClick={() => setShowFilter(!showFilter)}>
              <SlidersHorizontal className="w-4 h-4" />
              Filter
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">Tool Name</th>
                  <th className="px-6 py-3">Condition (Payload)</th>
                  <th className="px-6 py-3">Action</th>
                  <th className="px-6 py-3">Security Level</th>
                  <th className="px-6 py-3">Mode</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRules.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                      No rules configured.
                    </td>
                  </tr>
                )}
                {filteredRules.map((rule) => (
                  <tr 
                    key={rule.id} 
                    className={`transition-colors ${
                      editingRule?.id === rule.id 
                        ? 'bg-indigo-50/70 ring-1 ring-inset ring-indigo-300' 
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-6 py-4 font-mono text-blue-600 font-medium">
                      {rule.toolName === '*' || rule.toolName === 'all' || rule.toolName === 'alltools' || rule.toolName === 'all_tools' ? (
                        <span className="bg-purple-100 text-purple-900 border border-purple-200 px-2 py-0.5 rounded font-bold text-xs">
                          🌐 All Tools (*)
                        </span>
                      ) : (
                        rule.toolName
                      )}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {renderConditionText(rule.condition)}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 font-medium">
                        <ArrowRight className="w-4 h-4 text-slate-400" />
                        {rule.action === 'REQUIRE_APPROVAL' && <span className="text-amber-600">Require Approval</span>}
                        {rule.action === 'AUTO_APPROVE' && <span className="text-emerald-600">Auto-Approve</span>}
                        {rule.action === 'TELEGRAM_APPROVAL' && (
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1.5 text-purple-600 font-medium">
                              <span>Telegram Approval {rule.telegramPhone ? `(${rule.telegramPhone})` : ''}</span>
                              {(() => {
                                const ruleStat = telegramStatus?.rulesStatus?.find((r: any) => r.ruleId === rule.id);
                                if (!ruleStat) return null;
                                return ruleStat.active ? (
                                  <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                    Active ({ruleStat.chatId})
                                  </span>
                                ) : (
                                  <span className="bg-rose-100 text-rose-800 text-[10px] font-bold px-1.5 py-0.5 rounded border border-rose-200 flex items-center gap-1">
                                    <AlertCircle className="w-2.5 h-2.5 text-rose-600" />
                                    Inactive / Expired
                                  </span>
                                );
                              })()}
                            </div>
                            {(() => {
                              const ruleStat = telegramStatus?.rulesStatus?.find((r: any) => r.ruleId === rule.id);
                              if (!ruleStat || !ruleStat.active) {
                                return (
                                  <button
                                    onClick={() => {
                                      const url = telegramStatus?.helloUrl || (telegramStatus?.botUsername ? `https://t.me/${telegramStatus.botUsername}?start=hello` : null) || (botInfo?.helloUrl);
                                      if (url) window.open(url, '_blank', 'noopener,noreferrer');
                                      else alert('Telegram Bot Token not configured in settings.');
                                    }}
                                    className="text-[11px] text-purple-700 hover:text-purple-900 font-semibold underline flex items-center gap-1 mt-0.5 bg-purple-50 hover:bg-purple-100 px-2 py-0.5 rounded border border-purple-200 w-fit transition-colors"
                                  >
                                    <Send className="w-3 h-3 text-purple-600" />
                                    <span>Send 'Hello' in Telegram</span>
                                    <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                                  </button>
                                );
                              }
                              return null;
                            })()}
                          </div>
                        )}
                        {rule.action === 'BLOCK' && <span className="text-rose-600">Block Execution</span>}
                        {rule.action === 'CONNECT_AUTOMATION' && (() => {
                          const linked = automations.find(a => {
                            const trig = a.trigger as any;
                            return trig?.type === 'approval' && trig?.config?.approvalRuleId === rule.id;
                          });
                          return (
                            <div className="flex flex-col gap-0.5">
                              <span className="text-indigo-600">Run Automation</span>
                              {linked ? (
                                <span className="text-[10px] text-slate-500 truncate max-w-[120px]">
                                  Linked: {linked.name}
                                </span>
                              ) : (
                                <span className="text-[10px] text-rose-500">Unlinked</span>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant={rule.securityLevel === 'HIGH' ? 'danger' : rule.securityLevel === 'MEDIUM' ? 'warning' : 'success'}>
                        {rule.securityLevel || 'HIGH'}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-slate-600">
                        {rule.responseMode === 'anytime' ? 'Anytime' : `TTD (${rule.ttl || 30}s)`}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2.5">
                        {rule.isActive ? (
                          <Badge variant="success">Active</Badge>
                        ) : (
                          <Badge variant="default">Disabled</Badge>
                        )}
                        <button 
                          className="text-xs font-semibold text-slate-500 hover:text-blue-600 px-2 py-1 rounded hover:bg-slate-100 transition-colors"
                          onClick={() => handleToggle(rule.id, rule.isActive)}
                          title="Toggle Active Status"
                        >
                          Toggle
                        </button>
                        <button 
                          className={`text-xs font-semibold px-2.5 py-1 rounded transition-colors flex items-center gap-1.5 ${
                            editingRule?.id === rule.id 
                              ? 'bg-indigo-600 text-white shadow-xs' 
                              : 'text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 border border-indigo-200'
                          }`}
                          onClick={() => handleStartEdit(rule)}
                          title="Edit Approval Rule"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{editingRule?.id === rule.id ? 'Editing' : 'Edit'}</span>
                        </button>
                        <button 
                          className="text-slate-400 hover:text-rose-600 p-1.5 rounded hover:bg-rose-50 transition-colors"
                          onClick={() => handleDelete(rule.id)}
                          title="Delete Rule"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
