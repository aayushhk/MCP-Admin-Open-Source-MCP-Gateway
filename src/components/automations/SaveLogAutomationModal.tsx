import React, { useState, useEffect, useMemo } from 'react';
import { 
  Zap, X, Play, Plus, Trash2, ArrowUp, ArrowDown, ChevronDown, ChevronRight,
  Layers, Code2, Server, Globe, Clock, CheckCircle2, AlertCircle, Copy, Check,
  Sparkles, Variable, FileJson, ArrowRight, Shield, ExternalLink, RefreshCw
} from 'lucide-react';
import { Automation, AutomationStep, AutomationTriggerType } from '../../types';

interface SaveLogAutomationModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedLogs: Array<{
    id: string;
    toolName: string;
    payload: any;
    responsePayload?: any;
    serverId?: string;
    serverName?: string;
    timestamp?: string;
    duration?: number | null;
    action?: string;
    status?: string;
    actor?: string;
  }>;
  onSaved?: (automation: Automation, openCanvas?: boolean, runTest?: boolean) => void;
  userId?: string;
}

// Clean internal telemetry keys
function sanitizePayload(raw: any): Record<string, any> {
  if (!raw || typeof raw !== 'object') return {};
  const cleaned: Record<string, any> = {};
  const ignoredKeys = new Set([
    '__apiKeyId', '__apiKeyName', '__duration', '__statusCode', 
    '__ttl', '__responseMode', '__userId', '__taskId', '__origin'
  ]);

  for (const [k, v] of Object.entries(raw)) {
    if (!ignoredKeys.has(k)) {
      cleaned[k] = v;
    }
  }
  return cleaned;
}

export function SaveLogAutomationModal({
  isOpen,
  onClose,
  selectedLogs,
  onSaved,
  userId = localStorage.getItem('githubUsername') || 'admin'
}: SaveLogAutomationModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggerType, setTriggerType] = useState<AutomationTriggerType>('manual');
  const [cronExpression, setCronExpression] = useState('0 9 * * *');
  const [cronScheduleDesc, setCronScheduleDesc] = useState('Every day at 9:00 AM');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [selectedMcpServerId, setSelectedMcpServerId] = useState<string>('master');
  const [mcpServers, setMcpServers] = useState<any[]>([]);

  const [steps, setSteps] = useState<AutomationStep[]>([]);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [stepJsonModes, setStepJsonModes] = useState<Record<string, boolean>>({});
  const [expandedOutputs, setExpandedOutputs] = useState<Record<string, boolean>>({});
  const [copiedVar, setCopiedVar] = useState<string | null>(null);

  const [outputTemplateType, setOutputTemplateType] = useState<'last_step' | 'all_steps' | 'custom'>('last_step');
  const [customOutputTemplate, setCustomOutputTemplate] = useState<string>('{\n  "status": "success",\n  "data": "{{last_step}}"\n}');

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<Automation | null>(null);

  // Load MCP servers for custom MCP tool trigger selection
  useEffect(() => {
    if (!isOpen) return;
    const fetchServers = async () => {
      try {
        const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
        const res = await fetch('/api/mcp', { 
          headers: { 
            
            'Authorization': `Bearer ${token}`
          } 
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) setMcpServers(data);
        }
      } catch (e) {
        console.error('Failed to load MCP servers:', e);
      }
    };
    fetchServers();
  }, [isOpen, userId]);

  // Initialize steps from selected logs
  useEffect(() => {
    if (!isOpen || selectedLogs.length === 0) return;

    // Sort by timestamp if available
    const sorted = [...selectedLogs].sort((a, b) => {
      if (a.timestamp && b.timestamp) {
        return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      }
      return 0;
    });

    const initSteps: AutomationStep[] = sorted.map((log, idx) => {
      const stepId = `step_${idx + 1}`;
      const cleanArgs = sanitizePayload(log.payload);
      const readableTool = (log.toolName || 'tool')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, c => c.toUpperCase());

      return {
        id: stepId,
        name: `${readableTool}`,
        type: 'tool',
        serverId: log.serverId || 'master',
        toolName: log.toolName || 'tool_action',
        params: cleanArgs,
        onError: 'stop',
        notes: log.responsePayload ? JSON.stringify(log.responsePayload, null, 2) : undefined
      };
    });

    setSteps(initSteps);
    setActiveStepIndex(0);

    // Auto-generate a descriptive workflow title
    const toolNames = sorted.map(l => l.toolName).filter(Boolean);
    const uniqueTools = Array.from(new Set(toolNames));
    if (uniqueTools.length === 1) {
      setName(`Automated ${uniqueTools[0].replace(/_/g, ' ')} Pipeline`);
    } else if (uniqueTools.length > 1) {
      const titleTools = uniqueTools.slice(0, 3).map(t => t.replace(/_/g, ' ')).join(' → ');
      setName(`${titleTools} Workflow`);
    } else {
      setName(`Pipeline Flow (${selectedLogs.length} Steps)`);
    }

    setDescription(`Deterministic zero-token automation constructed from ${selectedLogs.length} recorded tool execution(s).`);
    setSaveSuccess(null);
    setErrorMsg(null);
  }, [isOpen, selectedLogs]);

  // Live extract discovered {{input.variable}} references across all step parameters
  const extractedInputVars = useMemo(() => {
    const vars = new Set<string>();
    const regex = /\{\{input\.([a-zA-Z0-9_]+)\}\}/g;
    
    for (const step of steps) {
      const paramStr = JSON.stringify(step.params || {});
      let match;
      while ((match = regex.exec(paramStr)) !== null) {
        vars.add(match[1]);
      }
    }
    return Array.from(vars);
  }, [steps]);

  // Step movement handlers
  const moveStep = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= steps.length) return;

    const newSteps = [...steps];
    const temp = newSteps[index];
    newSteps[index] = newSteps[targetIndex];
    newSteps[targetIndex] = temp;

    // Renumber step IDs
    const renumbered = newSteps.map((s, idx) => ({
      ...s,
      id: `step_${idx + 1}`
    }));

    setSteps(renumbered);
    setActiveStepIndex(targetIndex);
  };

  const removeStep = (index: number) => {
    if (steps.length <= 1) return;
    const newSteps = steps.filter((_, idx) => idx !== index).map((s, idx) => ({
      ...s,
      id: `step_${idx + 1}`
    }));
    setSteps(newSteps);
    setActiveStepIndex(Math.max(0, index - 1));
  };

  const addCustomCodeStep = (afterIndex: number) => {
    const newSteps = [...steps];
    const newStep: AutomationStep = {
      id: `step_${afterIndex + 2}`,
      name: 'Data Transformation',
      type: 'transform',
      code: `// Access previous steps via steps.step_1.output, input.paramName, etc.\nreturn {\n  transformed: steps.step_${afterIndex + 1}?.output\n};`,
      onError: 'stop'
    };
    newSteps.splice(afterIndex + 1, 0, newStep);
    
    const renumbered = newSteps.map((s, idx) => ({
      ...s,
      id: `step_${idx + 1}`
    }));
    setSteps(renumbered);
    setActiveStepIndex(afterIndex + 1);
  };

  const updateStepParam = (stepIndex: number, paramKey: string, value: any) => {
    const newSteps = [...steps];
    const currentParams = { ...(newSteps[stepIndex].params || {}) };
    currentParams[paramKey] = value;
    newSteps[stepIndex] = { ...newSteps[stepIndex], params: currentParams };
    setSteps(newSteps);
  };

  const parameterizeValue = (stepIndex: number, paramKey: string, customVarName?: string) => {
    const varName = customVarName || paramKey;
    updateStepParam(stepIndex, paramKey, `{{input.${varName}}}`);
  };

  const bindToPreviousStepOutput = (stepIndex: number, paramKey: string, prevStepId: string, outputKeyPath?: string) => {
    const path = outputKeyPath ? `{{${prevStepId}.output.${outputKeyPath}}}` : `{{${prevStepId}.output}}`;
    updateStepParam(stepIndex, paramKey, path);
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedVar(id);
    setTimeout(() => setCopiedVar(null), 2000);
  };

  // Compile final trigger configuration
  const buildTriggerConfig = () => {
    const inputSchemaObj: Record<string, any> = {};
    for (const v of extractedInputVars) {
      inputSchemaObj[v] = {
        type: 'string',
        description: `Dynamic parameter for ${v}`,
        required: true
      };
    }

    if (triggerType === 'schedule') {
      return {
        type: 'schedule',
        config: {
          cron: cronExpression,
          scheduleDescription: cronScheduleDesc,
          inputSchema: inputSchemaObj
        }
      };
    }

    if (triggerType === 'webhook') {
      return {
        type: 'webhook',
        config: {
          webhookSecret: webhookSecret || undefined,
          inputSchema: inputSchemaObj
        }
      };
    }

    // Manual or MCP Server trigger
    return {
      type: 'manual',
      config: {
        mcpServerId: selectedMcpServerId,
        exposeAsTool: selectedMcpServerId !== 'none',
        inputSchema: inputSchemaObj
      }
    };
  };

  // Compile final output template
  const buildOutputTemplate = () => {
    if (outputTemplateType === 'last_step') {
      const lastStepId = steps[steps.length - 1]?.id || 'step_1';
      return { result: `{{${lastStepId}.output}}` };
    }
    if (outputTemplateType === 'all_steps') {
      return { result: '{{steps}}' };
    }
    try {
      return JSON.parse(customOutputTemplate);
    } catch {
      return { result: '{{steps}}' };
    }
  };

  const handleSave = async (options: { openCanvas?: boolean; runTest?: boolean } = {}) => {
    if (!name.trim()) {
      setErrorMsg('Please enter a name for the automation');
      return;
    }
    if (steps.length === 0) {
      setErrorMsg('The automation must contain at least one step');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    const autoId = `auto_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
    const newAutomation: Automation = {
      id: autoId,
      userId,
      name: name.trim(),
      description: description.trim(),
      trigger: buildTriggerConfig() as any,
      steps: steps.map(s => ({
        ...s,
        notes: undefined // remove internal preview note
      })),
      outputTemplate: buildOutputTemplate(),
      status: 'active',
      executionCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    try {
      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
      const res = await fetch('/api/automations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(newAutomation)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to save automation');
      }

      const saved = await res.json();
      setSaveSuccess(saved);

      if (onSaved) {
        onSaved(saved, options.openCanvas, options.runTest);
      }

      // If neither extra action requested, close modal after short delay
      if (!options.openCanvas && !options.runTest) {
        setTimeout(() => {
          onClose();
        }, 1200);
      }
    } catch (err: any) {
      console.error('Error saving automation:', err);
      setErrorMsg(err.message || 'Failed to save automation');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-5xl flex flex-col my-6 max-h-[90vh] overflow-hidden">
        
        {/* Modal Top Header */}
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold shadow-xs">
              <Zap className="w-5 h-5 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 text-base tracking-tight">Save as Automation Flow</h3>
                <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                  {steps.length} Tool Steps
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Convert captured log payloads into a deterministic, zero-token pipeline with dynamic variable bindings.
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/50">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3.5 rounded-xl text-xs flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {saveSuccess && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-4 rounded-xl text-xs flex items-center justify-between font-medium">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <span className="font-bold">Automation Saved Successfully!</span>
                  <p className="text-[11px] text-emerald-700 font-mono mt-0.5">ID: {saveSuccess.id}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onSaved && onSaved(saveSuccess, true, false)}
                  className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  Open Canvas
                </button>
                <button
                  onClick={() => onSaved && onSaved(saveSuccess, false, true)}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Test Run
                </button>
              </div>
            </div>
          )}

          {/* Section 1: Name, Description & Trigger */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">1. Automation Identity & Trigger</h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">Automation Pipeline Name</label>
                <input 
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Fetch Customer & Sync Telegram Alert"
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">Description (Optional)</label>
                <input 
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Deterministic workflow triggered via MCP or API"
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                />
              </div>
            </div>

            {/* Trigger Mode Pills */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="text-xs font-bold text-slate-700 block">Trigger Mechanism</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setTriggerType('manual')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    triggerType === 'manual'
                      ? 'bg-purple-50/80 border-purple-500 text-purple-900 shadow-xs ring-1 ring-purple-500'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs mb-1">
                    <Zap className="w-3.5 h-3.5 text-purple-600" />
                    <span>Manual & MCP</span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-tight">UI Runner or Master `run_automation`</p>
                </button>

                <button
                  type="button"
                  onClick={() => setTriggerType('app_event')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    triggerType === 'app_event'
                      ? 'bg-amber-50/80 border-amber-500 text-amber-900 shadow-xs ring-1 ring-amber-500'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs mb-1">
                    <Zap className="w-3.5 h-3.5 text-amber-600 fill-amber-600" />
                    <span>App Triggers</span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-tight">GitHub, Stripe, Supabase, Slack...</p>
                </button>

                <button
                  type="button"
                  onClick={() => setTriggerType('webhook')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    triggerType === 'webhook'
                      ? 'bg-emerald-50/80 border-emerald-500 text-emerald-900 shadow-xs ring-1 ring-emerald-500'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs mb-1">
                    <Globe className="w-3.5 h-3.5 text-emerald-600" />
                    <span>REST Webhook</span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-tight">Instant HTTP POST API URL</p>
                </button>

                <button
                  type="button"
                  onClick={() => setTriggerType('schedule')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    triggerType === 'schedule'
                      ? 'bg-cyan-50/80 border-cyan-500 text-cyan-900 shadow-xs ring-1 ring-cyan-500'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs mb-1">
                    <Clock className="w-3.5 h-3.5 text-cyan-600" />
                    <span>Schedule / Cron</span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-tight">Automated periodic execution</p>
                </button>
              </div>

              {/* Trigger Sub-settings */}
              {selectedMcpServerId !== 'master' && selectedMcpServerId !== 'none' && (
                <div className="mt-3 p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-900">Target MCP Server to Expose Tool In:</span>
                    <select
                      value={selectedMcpServerId}
                      onChange={(e) => setSelectedMcpServerId(e.target.value)}
                      className="text-xs font-semibold px-2.5 py-1.5 bg-white border border-indigo-300 rounded-lg text-indigo-900 focus:outline-none"
                    >
                      <option value="master">Master Gateway Only</option>
                      {mcpServers.map(s => (
                        <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
                      ))}
                    </select>
                  </div>
                  <p className="text-[11px] text-indigo-700">
                    AI agents querying this MCP server will see this automation as a direct callable tool.
                  </p>
                </div>
              )}

              {triggerType === 'schedule' && (
                <div className="mt-3 p-3.5 bg-amber-50/60 border border-amber-200 rounded-xl space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-amber-900 block mb-1">Cron Expression</label>
                      <input 
                        type="text" 
                        value={cronExpression} 
                        onChange={(e) => setCronExpression(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs font-mono text-slate-900 focus:outline-none"
                        placeholder="0 9 * * *"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-amber-900 block mb-1">Schedule Description</label>
                      <input 
                        type="text" 
                        value={cronScheduleDesc} 
                        onChange={(e) => setCronScheduleDesc(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs text-slate-900 focus:outline-none"
                        placeholder="Every day at 9:00 AM"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-amber-800 uppercase font-mono">Quick Presets:</span>
                    <button 
                      type="button" 
                      onClick={() => { setCronExpression('*/15 * * * *'); setCronScheduleDesc('Every 15 minutes'); }}
                      className="px-2 py-0.5 bg-white border border-amber-300 rounded-md text-[10px] font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Every 15m
                    </button>
                    <button 
                      type="button" 
                      onClick={() => { setCronExpression('0 * * * *'); setCronScheduleDesc('Hourly at :00'); }}
                      className="px-2 py-0.5 bg-white border border-amber-300 rounded-md text-[10px] font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Hourly
                    </button>
                    <button 
                      type="button" 
                      onClick={() => { setCronExpression('0 9 * * *'); setCronScheduleDesc('Every day at 9:00 AM'); }}
                      className="px-2 py-0.5 bg-white border border-amber-300 rounded-md text-[10px] font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Daily 9am
                    </button>
                  </div>
                </div>
              )}

              {triggerType === 'webhook' && (
                <div className="mt-3 p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-900 font-mono">POST /api/webhooks/automation/[ID]</span>
                    <span className="text-[10px] px-2 py-0.5 bg-emerald-200 text-emerald-800 font-bold rounded-full">REST Endpoint</span>
                  </div>
                  <div className="pt-1">
                    <label className="text-[11px] font-bold text-emerald-900 block mb-1">Optional Webhook Secret Header (x-webhook-secret)</label>
                    <input 
                      type="text" 
                      value={webhookSecret} 
                      onChange={(e) => setWebhookSecret(e.target.value)}
                      placeholder="e.g. whsec_live_xyz123"
                      className="w-full px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-mono text-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Step Pipeline & Parameter Playground */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">2. Pipeline Steps & Parameter Bindings</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Play with payloads, bind step arguments to dynamic variables, and chain outputs.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-500 font-mono">Reference syntax:</span>
                <span className="text-[10px] font-mono bg-purple-50 text-purple-700 px-2 py-0.5 rounded border border-purple-200 font-bold">
                  {`{{input.var}}`}
                </span>
                <span className="text-[10px] font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-200 font-bold">
                  {`{{step_1.output}}`}
                </span>
              </div>
            </div>

            {/* Step List Accordions */}
            <div className="space-y-3">
              {steps.map((step, sIdx) => {
                const isSelected = activeStepIndex === sIdx;
                const prevSteps = steps.slice(0, sIdx);
                const stepParams = step.params || {};
                const paramEntries = Object.entries(stepParams);
                const isJsonMode = stepJsonModes[step.id] || false;
                const sampleOutput = step.notes;

                return (
                  <div 
                    key={step.id} 
                    className={`rounded-2xl border transition-all ${
                      isSelected 
                        ? 'border-purple-300 bg-white ring-2 ring-purple-500/15 shadow-sm' 
                        : 'border-slate-200 bg-slate-50/70 hover:bg-white'
                    }`}
                  >
                    {/* Step Card Header */}
                    <div 
                      onClick={() => setActiveStepIndex(isSelected ? -1 : sIdx)}
                      className="px-4 py-3 flex items-center justify-between cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-slate-900 text-white font-mono font-black text-xs flex items-center justify-center shrink-0">
                          {sIdx + 1}
                        </span>
                        
                        <div className="min-w-0 flex-1 flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 text-xs truncate max-w-[200px]">
                            {step.name}
                          </span>
                          
                          <span className="font-mono text-[10px] font-bold px-2 py-0.5 bg-purple-50 text-purple-700 rounded-md border border-purple-200">
                            {step.toolName || step.type}
                          </span>

                          <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                            {step.id}
                          </span>

                          <span className="text-[10px] text-slate-400 font-mono">
                            ({paramEntries.length} params)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={sIdx === 0}
                          onClick={() => moveStep(sIdx, 'up')}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded hover:bg-slate-200/60"
                          title="Move step up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={sIdx === steps.length - 1}
                          onClick={() => moveStep(sIdx, 'down')}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded hover:bg-slate-200/60"
                          title="Move step down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => addCustomCodeStep(sIdx)}
                          className="p-1 text-slate-400 hover:text-indigo-600 rounded hover:bg-indigo-50"
                          title="Add Transform JS step after this"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={steps.length <= 1}
                          onClick={() => removeStep(sIdx)}
                          className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 rounded hover:bg-rose-50"
                          title="Delete step"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveStepIndex(isSelected ? -1 : sIdx)}
                          className="p-1 text-slate-400 hover:text-slate-700 rounded"
                        >
                          {isSelected ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Step Card Expanded Body */}
                    {isSelected && (
                      <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-4 bg-white rounded-b-2xl">
                        
                        {/* Step Details Row */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="text-[11px] font-bold text-slate-600 block mb-1">Step Label</label>
                            <input 
                              type="text"
                              value={step.name}
                              onChange={(e) => {
                                const newSteps = [...steps];
                                newSteps[sIdx] = { ...newSteps[sIdx], name: e.target.value };
                                setSteps(newSteps);
                              }}
                              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] font-bold text-slate-600 block mb-1">Server Target</label>
                            <input 
                              type="text"
                              value={step.serverId || 'master'}
                              onChange={(e) => {
                                const newSteps = [...steps];
                                newSteps[sIdx] = { ...newSteps[sIdx], serverId: e.target.value };
                                setSteps(newSteps);
                              }}
                              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-700 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] font-bold text-slate-600 block mb-1">On Failure</label>
                            <select
                              value={step.onError || 'stop'}
                              onChange={(e) => {
                                const newSteps = [...steps];
                                newSteps[sIdx] = { ...newSteps[sIdx], onError: e.target.value as any };
                                setSteps(newSteps);
                              }}
                              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none"
                            >
                              <option value="stop">Stop Pipeline Execution</option>
                              <option value="continue">Continue with Null Output</option>
                            </select>
                          </div>
                        </div>

                        {/* Transform JS Code Editor if step type is transform */}
                        {step.type === 'transform' ? (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-indigo-900 flex items-center gap-1">
                                <Code2 className="w-3.5 h-3.5 text-indigo-600" />
                                JavaScript Transform Expression
                              </label>
                              <span className="text-[10px] text-slate-400 font-mono">Return transformed object or value</span>
                            </div>
                            <textarea
                              rows={5}
                              value={step.code || ''}
                              onChange={(e) => {
                                const newSteps = [...steps];
                                newSteps[sIdx] = { ...newSteps[sIdx], code: e.target.value };
                                setSteps(newSteps);
                              }}
                              className="w-full p-3 bg-slate-950 text-indigo-300 font-mono text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
                            />
                          </div>
                        ) : (
                          /* Tool Parameters Playground */
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                                <Variable className="w-3.5 h-3.5 text-purple-600" />
                                Tool Call Arguments & Parameter Bindings
                              </label>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setStepJsonModes({ ...stepJsonModes, [step.id]: !isJsonMode })}
                                  className="text-[11px] font-bold text-purple-700 hover:text-purple-900 bg-purple-50 px-2 py-0.5 rounded-lg border border-purple-200"
                                >
                                  {isJsonMode ? 'Form View' : 'Raw JSON View'}
                                </button>
                              </div>
                            </div>

                            {isJsonMode ? (
                              <textarea
                                rows={6}
                                value={JSON.stringify(step.params || {}, null, 2)}
                                onChange={(e) => {
                                  try {
                                    const parsed = JSON.parse(e.target.value);
                                    const newSteps = [...steps];
                                    newSteps[sIdx] = { ...newSteps[sIdx], params: parsed };
                                    setSteps(newSteps);
                                  } catch {}
                                }}
                                className="w-full p-3 bg-slate-950 text-emerald-400 font-mono text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 leading-relaxed"
                              />
                            ) : (
                              <div className="space-y-2 bg-slate-50/70 p-3 rounded-xl border border-slate-200/80">
                                {paramEntries.length === 0 ? (
                                  <div className="py-3 text-center text-slate-400 text-xs font-mono">
                                    No parameters recorded for this tool call.
                                  </div>
                                ) : (
                                  paramEntries.map(([key, val]) => {
                                    const valStr = typeof val === 'object' ? JSON.stringify(val) : String(val ?? '');
                                    const isDynamic = valStr.startsWith('{{') && valStr.endsWith('}}');

                                    return (
                                      <div key={key} className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-xs space-y-2">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                          <div className="flex items-center gap-2">
                                            <span className="text-xs font-bold text-slate-800 font-mono">{key}:</span>
                                            {isDynamic && (
                                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-mono">
                                                Dynamic Binding
                                              </span>
                                            )}
                                          </div>

                                          {/* Parameter Quick Actions */}
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            {!isDynamic && (
                                              <button
                                                type="button"
                                                onClick={() => parameterizeValue(sIdx, key)}
                                                className="text-[10px] font-bold text-purple-700 hover:text-purple-900 bg-purple-50 hover:bg-purple-100 px-2 py-0.5 rounded-md border border-purple-200 transition-colors cursor-pointer"
                                              >
                                                Make {`{{input.${key}}}`}
                                              </button>
                                            )}

                                            {prevSteps.map((prev) => (
                                              <button
                                                key={prev.id}
                                                type="button"
                                                onClick={() => bindToPreviousStepOutput(sIdx, key, prev.id)}
                                                className="text-[10px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded-md border border-indigo-200 transition-colors cursor-pointer"
                                              >
                                                Use {prev.id} Output
                                              </button>
                                            ))}
                                          </div>
                                        </div>

                                        <input
                                          type="text"
                                          value={valStr}
                                          onChange={(e) => {
                                            let finalVal: any = e.target.value;
                                            try {
                                              if (finalVal.startsWith('{') || finalVal.startsWith('[')) {
                                                finalVal = JSON.parse(finalVal);
                                              }
                                            } catch {}
                                            updateStepParam(sIdx, key, finalVal);
                                          }}
                                          className={`w-full px-3 py-1.5 rounded-lg text-xs font-mono border focus:outline-none ${
                                            isDynamic 
                                              ? 'bg-purple-50/50 border-purple-300 text-purple-900 font-bold' 
                                              : 'bg-slate-50 border-slate-200 text-slate-800'
                                          }`}
                                        />
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Sample Output from Log Inspector */}
                        {sampleOutput && (
                          <div className="pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => setExpandedOutputs({ ...expandedOutputs, [step.id]: !expandedOutputs[step.id] })}
                              className="text-[11px] font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
                            >
                              <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Recorded Output Telemetry from Log</span>
                              {expandedOutputs[step.id] ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                            </button>

                            {expandedOutputs[step.id] && (
                              <div className="mt-2 relative">
                                <pre className="bg-slate-950 text-emerald-400 p-3 rounded-xl font-mono text-[11px] overflow-x-auto max-h-48 leading-relaxed border border-slate-800">
                                  {sampleOutput}
                                </pre>
                                <button
                                  type="button"
                                  onClick={() => copyToClipboard(`{{${step.id}.output}}`, step.id)}
                                  className="absolute top-2 right-2 text-[10px] font-bold text-slate-300 hover:text-white bg-slate-800 px-2 py-1 rounded border border-slate-700 flex items-center gap-1"
                                >
                                  {copiedVar === step.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                  {copiedVar === step.id ? 'Copied' : `Copy {{${step.id}.output}}`}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: Extracted Variables & Output Template */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">3. Execution Inputs & Output Template</h4>

            {/* Extracted Input Variables */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                  Required Dynamic Inputs ({extractedInputVars.length})
                </label>
                <span className="text-[11px] text-slate-400">Extracted from {`{{input.var}}`} bindings</span>
              </div>

              {extractedInputVars.length === 0 ? (
                <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-xl border border-slate-200/70 font-mono">
                  No dynamic input variables detected. The pipeline will run with static payload arguments. Click "Make {`{{input.param}}`}" above to parameterize any field.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {extractedInputVars.map(v => (
                    <span 
                      key={v}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-50 text-purple-800 font-mono text-xs font-bold border border-purple-200"
                    >
                      <Variable className="w-3 h-3 text-purple-600" />
                      {v}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Output Template Mapping */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <label className="text-xs font-bold text-slate-700 block">Final Response Output Structure</label>
              
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOutputTemplateType('last_step')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    outputTemplateType === 'last_step'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Last Step Output ({steps[steps.length - 1]?.id || 'step_1'})
                </button>

                <button
                  type="button"
                  onClick={() => setOutputTemplateType('all_steps')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    outputTemplateType === 'all_steps'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All Step Results Context
                </button>

                <button
                  type="button"
                  onClick={() => setOutputTemplateType('custom')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    outputTemplateType === 'custom'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Custom JSON Format
                </button>
              </div>

              {outputTemplateType === 'custom' && (
                <textarea
                  rows={4}
                  value={customOutputTemplate}
                  onChange={(e) => setCustomOutputTemplate(e.target.value)}
                  className="w-full p-3 bg-slate-950 text-emerald-400 font-mono text-xs rounded-xl focus:outline-none leading-relaxed mt-2"
                />
              )}
            </div>
          </div>
        </div>

        {/* Modal Bottom Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer order-2 sm:order-1"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2.5 order-1 sm:order-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave({ openCanvas: true })}
              className="px-4 py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 hover:border-purple-300 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Code2 className="w-3.5 h-3.5" />
              Save & Open Canvas
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave({ runTest: true })}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Save & Test Run
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave()}
              className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl shadow-md shadow-purple-950/20 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5 fill-current" />}
              <span>{isSaving ? 'Saving Pipeline...' : 'Save Automation'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
