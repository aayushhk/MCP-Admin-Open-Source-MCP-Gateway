import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  X, Play, RefreshCw, CheckCircle2, AlertCircle, Clock, Copy, Check, 
  ChevronDown, ChevronRight, Terminal, Layers, ArrowRight, Zap, Sparkles, UserCheck, 
  Minimize2, ExternalLink, HelpCircle, Loader2, PlayCircle, ShieldCheck
} from 'lucide-react';
import { Automation } from '../../types';
import { getAuthHeaders } from '../../utils/api';

export interface DetectedHumanParam {
  key: string;
  fullKey: string;
  stepId: string;
  stepName: string;
  toolName?: string;
  prompt: string;
  defaultValue: any;
  required: boolean;
  kind: 'human';
}

export interface DetectedAiParam {
  key: string;
  fullKey: string;
  stepId: string;
  stepName: string;
  toolName?: string;
  prompt: string;
  model?: string;
  provider?: string;
  credentialId?: string;
  defaultValue?: any;
  kind: 'ai';
}

export interface DetectedDynamicParam {
  key: string;
  source: string;
  defaultValue: any;
  kind: 'dynamic';
}

interface AutomationRunnerModalProps {
  automation: Automation;
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  onRunFinished?: () => void;
  // External execution state if managed by parent
  isRunningExternal?: boolean;
  runResultExternal?: any;
  errorExternal?: string | null;
  onExecuteExternal?: (inputs: Record<string, any>) => void;
}

export function AutomationRunnerModal({
  automation,
  isOpen,
  onClose,
  userId,
  onRunFinished,
  isRunningExternal,
  runResultExternal,
  errorExternal,
  onExecuteExternal
}: AutomationRunnerModalProps) {
  const [inputValues, setInputValues] = useState<Record<string, any>>({});
  const [localIsRunning, setLocalIsRunning] = useState(false);
  const [localRunResult, setLocalRunResult] = useState<any | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [expandedStep, setExpandedStep] = useState<string | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [simulatedElapsed, setSimulatedElapsed] = useState<number>(0);

  const [generatingAiPreviewKeys, setGeneratingAiPreviewKeys] = useState<Record<string, boolean>>({});
  const [aiPreviewValues, setAiPreviewValues] = useState<Record<string, string>>({});

  const isRunning = isRunningExternal !== undefined ? isRunningExternal : localIsRunning;
  const runResult = runResultExternal !== undefined ? runResultExternal : localRunResult;
  const error = errorExternal !== undefined ? errorExternal : localError;

  // 1a. Detect Human-in-the-Loop Parameters from all steps (mode === 'human')
  const detectedHumanParams: DetectedHumanParam[] = useMemo(() => {
    const list: DetectedHumanParam[] = [];
    const seen = new Set<string>();

    (automation.steps || []).forEach(step => {
      const pModes = step.paramModes || {};
      const pPrompts = step.paramPrompts || {};
      const pParams = step.params || {};

      Object.entries(pModes).forEach(([key, mode]) => {
        if (mode === 'human') {
          const fullKey = `${step.id}.${key}`;
          if (!seen.has(fullKey)) {
            seen.add(fullKey);
            list.push({
              key,
              fullKey,
              stepId: step.id,
              stepName: step.name || step.id,
              toolName: step.toolName,
              prompt: pPrompts[key] || `Please enter the ${key} to proceed:`,
              defaultValue: pParams[key] || '',
              required: true,
              kind: 'human'
            });
          }
        }
      });
    });

    return list;
  }, [automation]);

  // 1b. Detect AI-Synthesized Parameters (mode === 'ai')
  const detectedAiParams: DetectedAiParam[] = useMemo(() => {
    const list: DetectedAiParam[] = [];
    const seen = new Set<string>();

    (automation.steps || []).forEach(step => {
      const pModes = step.paramModes || {};
      const pPrompts = step.paramPrompts || {};
      const pParams = step.params || {};
      const pCredentials = step.paramCredentials || {};
      const pModels = step.paramModels || {};
      const pProviders = step.paramProviders || {};

      Object.entries(pModes).forEach(([key, mode]) => {
        if (mode === 'ai') {
          const fullKey = `${step.id}.${key}`;
          if (!seen.has(fullKey)) {
            seen.add(fullKey);
            list.push({
              key,
              fullKey,
              stepId: step.id,
              stepName: step.name || step.id,
              toolName: step.toolName,
              prompt: pPrompts[key] || `Auto-generate ${key} using AI for ${step.toolName || step.name}`,
              model: pModels[key] || 'gpt-4o-mini',
              provider: pProviders[key] || 'openai',
              credentialId: pCredentials[key],
              defaultValue: pParams[key] || '',
              kind: 'ai'
            });
          }
        }
      });
    });

    return list;
  }, [automation]);

  // 2. Detect Dynamic Template Variables ({{input.xxx}}, {{trigger.xxx}}, {{vars.xxx}}, {{human.xxx}}, {{step.xxx}})
  const detectedDynamicParams: DetectedDynamicParam[] = useMemo(() => {
    const map = new Map<string, DetectedDynamicParam>();
    const humanKeys = new Set(detectedHumanParams.map(p => p.key));
    const humanFullKeys = new Set(detectedHumanParams.map(p => p.fullKey));
    const aiKeys = new Set(detectedAiParams.map(p => p.key));
    const aiFullKeys = new Set(detectedAiParams.map(p => p.fullKey));

    // From Trigger inputSchema
    if (automation.trigger?.config?.inputSchema) {
      Object.entries(automation.trigger.config.inputSchema).forEach(([k, schema]: [string, any]) => {
        if (!humanKeys.has(k) && !humanFullKeys.has(k) && !aiKeys.has(k) && !aiFullKeys.has(k)) {
          map.set(k, {
            key: k,
            source: `{{input.${k}}}`,
            defaultValue: schema?.default || '',
            kind: 'dynamic'
          });
        }
      });
    }

    // From Step paramModes (dynamic)
    (automation.steps || []).forEach(step => {
      const pModes = step.paramModes || {};
      const pPrompts = step.paramPrompts || {};
      const pParams = step.params || {};

      Object.entries(pModes).forEach(([key, mode]) => {
        if (mode === 'dynamic') {
          if (!humanKeys.has(key) && !humanFullKeys.has(`${step.id}.${key}`) && !aiKeys.has(key) && !map.has(key)) {
            map.set(key, {
              key,
              source: `{{input.${key}}} (${step.name || step.id})`,
              defaultValue: pParams[key] || '',
              kind: 'dynamic'
            });
          }
        }
      });
    });

    // Deep recursive extractor for any string containing template tags
    const extractTemplates = (val: any) => {
      if (!val) return;
      if (typeof val === 'string') {
        // Matches {{input.foo}}, {{trigger.payload.bar}}, {{human.email}}, {{vars.MY_VAR}}, {{ask.field}}, {{params.xyz}}, etc.
        const regex = /\{\{\s*([a-zA-Z0-9_$.-]+)\s*\}\}/g;
        let match;
        while ((match = regex.exec(val)) !== null) {
          const fullPath = match[1].trim();
          const parts = fullPath.split('.');
          const prefix = parts[0]?.toLowerCase();

          // We want variables that user or trigger needs to supply
          const trigType = String(automation.trigger?.type || (automation.trigger as any)?.config?.type || '').toLowerCase();
          const isManualOrWebhook = ['manual', 'api', 'webhook'].includes(trigType);

          if (['trigger', 'payload', 'webhook'].includes(prefix) && !isManualOrWebhook) {
            continue;
          }

          if (['input', 'inputs', 'trigger', 'payload', 'webhook', 'var', 'vars', 'variable', 'human', 'ask', 'prompt', 'params'].includes(prefix)) {
            // e.g. input.recipientEmail -> recipientEmail or prompt.text -> text
            const varKey = parts.length > 1 ? parts.slice(1).join('.') : fullPath;
            const rootVar = parts[1] || varKey;

            if (!humanKeys.has(rootVar) && !humanFullKeys.has(rootVar) && !aiKeys.has(rootVar) && !map.has(rootVar)) {
              map.set(rootVar, {
                key: rootVar,
                source: `{{${fullPath}}}`,
                defaultValue: '',
                kind: 'dynamic'
              });
            }
          }
        }
      } else if (Array.isArray(val)) {
        val.forEach(extractTemplates);
      } else if (typeof val === 'object') {
        Object.values(val).forEach(extractTemplates);
      }
    };

    extractTemplates(automation.trigger);
    extractTemplates(automation.steps);

    return Array.from(map.values());
  }, [automation, detectedHumanParams, detectedAiParams]);

  const totalParamsCount = detectedHumanParams.length + detectedDynamicParams.length;

  // Initialize defaults on open
  useEffect(() => {
    if (isOpen) {
      const initial: Record<string, any> = {};
      
      detectedHumanParams.forEach(p => {
        initial[p.fullKey] = p.defaultValue || '';
        initial[p.key] = p.defaultValue || '';
      });

      detectedDynamicParams.forEach(p => {
        if (initial[p.key] === undefined) {
          initial[p.key] = p.defaultValue || '';
        }
      });

      setInputValues(prev => ({ ...initial, ...prev }));
    }
  }, [isOpen, detectedHumanParams, detectedDynamicParams]);

  // Live timer & step animation during execution
  useEffect(() => {
    let timer: any = null;
    let stepTimer: any = null;

    if (isRunning) {
      setSimulatedElapsed(0);
      setActiveStepIndex(0);

      const startTime = Date.now();
      timer = setInterval(() => {
        setSimulatedElapsed(Date.now() - startTime);
      }, 50);

      const stepCount = (automation.steps || []).length || 1;
      let currentIdx = 0;
      stepTimer = setInterval(() => {
        currentIdx = (currentIdx + 1) % stepCount;
        setActiveStepIndex(currentIdx);
      }, 700);
    }

    return () => {
      if (timer) clearInterval(timer);
      if (stepTimer) clearInterval(stepTimer);
    };
  }, [isRunning, automation.steps]);

  if (!isOpen) return null;

  const handleInputChange = (key: string, fullKey: string | undefined, val: string) => {
    setInputValues(prev => {
      const next = { ...prev, [key]: val };
      if (fullKey) {
        next[fullKey] = val;
      }
      return next;
    });
  };

  const handlePreviewGenerateAi = async (param: DetectedAiParam) => {
    const fullKey = param.fullKey;
    setGeneratingAiPreviewKeys(prev => ({ ...prev, [fullKey]: true }));

    try {
      const res = await fetch('/api/ai/generate-field', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          credentialId: param.credentialId,
          model: param.model,
          provider: param.provider,
          fieldName: param.key,
          fieldLabel: param.key,
          fieldType: 'string',
          prompt: param.prompt,
          stepName: param.stepName,
          automationName: automation.name || 'Automation'
        })
      });

      const data = await res.json();
      if (res.ok && data.value !== undefined && data.value !== null && data.value !== '') {
        const valStr = typeof data.value === 'object' ? JSON.stringify(data.value, null, 2) : String(data.value);
        setAiPreviewValues(prev => ({ ...prev, [fullKey]: valStr }));
        handleInputChange(param.key, param.fullKey, valStr);
      } else {
        const errMsg = data.error || 'Failed to synthesize AI value. Please check your AI model key in Integrations.';
        alert(`AI Generation: ${errMsg}`);
      }
    } catch (err: any) {
      console.error('AI preview generation error:', err);
      alert(`AI Generation Error: ${err?.message || 'Failed to connect to AI generator'}`);
    } finally {
      setGeneratingAiPreviewKeys(prev => ({ ...prev, [fullKey]: false }));
    }
  };

  const handleExecute = async () => {
    if (onExecuteExternal) {
      onExecuteExternal(inputValues);
      return;
    }

    setLocalIsRunning(true);
    setLocalError(null);
    setLocalRunResult(null);

    try {
      const endpoint = automation.id && !automation.id.startsWith('draft_')
        ? `/api/automations/${automation.id}/execute`
        : '/api/automations/test-run';

      const bodyPayload = automation.id && !automation.id.startsWith('draft_')
        ? { inputs: inputValues }
        : { automation, inputPayload: inputValues };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(bodyPayload)
      });

      const data = await res.json();
      if (!res.ok || (data.error && !data.stepResults)) {
        throw new Error(data.error || 'Execution failed');
      }

      setLocalRunResult(data);
      if (onRunFinished) onRunFinished();
    } catch (err: any) {
      setLocalError(err.message || 'Execution failed');
    } finally {
      setLocalIsRunning(false);
    }
  };

  const copyOutput = () => {
    if (runResult?.output) {
      navigator.clipboard.writeText(JSON.stringify(runResult.output, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/90 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-xs">
              <Zap className="w-5 h-5 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">Execute in Live Mode</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  LIVE PIPELINE
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {automation.name} • {automation.steps?.length || 0} step(s) • Zero LLM tokens
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isRunning && (
              <span className="text-xs text-cyan-700 bg-cyan-50 border border-cyan-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5 animate-pulse">
                <RefreshCw className="w-3 h-3 animate-spin" />
                Executing in Background
              </span>
            )}
            <button
              onClick={onClose}
              title="Close modal (Execution will continue safely in background)"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Non-blocking Notice during execution */}
          {isRunning && (
            <div className="p-3.5 bg-cyan-50/80 border border-cyan-200/90 rounded-xl flex items-center justify-between gap-3 text-xs text-cyan-900">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-cyan-600 animate-spin shrink-0" />
                <span>
                  <strong>Live execution in progress:</strong> You can close this modal at any time without altering or stopping the running automation flow.
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1 bg-white hover:bg-cyan-100 border border-cyan-300 text-cyan-800 rounded-lg text-xs font-semibold shrink-0 cursor-pointer shadow-2xs"
              >
                Close & Run in Background
              </button>
            </div>
          )}

          {/* SECTION: Human-in-the-Loop Required Parameters (ONLY Human inputs) */}
          {detectedHumanParams.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-amber-600" />
                  <span>Human-in-the-Loop Required Values ({detectedHumanParams.length})</span>
                </label>
                <span className="text-[11px] text-amber-700 font-medium">Prompted before execution</span>
              </div>

              <div className="space-y-3 bg-amber-50/50 border border-amber-200/80 rounded-xl p-4">
                {detectedHumanParams.map(param => (
                  <div key={param.fullKey} className="space-y-1.5 bg-white p-3 rounded-lg border border-amber-200/60 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-amber-900">{param.key}</span>
                        <span className="text-[10px] px-1.5 py-0.2 bg-amber-100 text-amber-800 rounded font-semibold">
                          Step: {param.stepName}
                        </span>
                        {param.toolName && (
                          <span className="text-[10px] font-mono text-slate-500">
                            ({param.toolName})
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-rose-600 font-semibold uppercase tracking-wider">
                        Required (Human)
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600 italic">
                      "{param.prompt}"
                    </p>

                    <input
                      type="text"
                      value={inputValues[param.fullKey] || inputValues[param.key] || ''}
                      onChange={(e) => handleInputChange(param.key, param.fullKey, e.target.value)}
                      placeholder={`Enter ${param.key} value...`}
                      disabled={isRunning}
                      className="w-full bg-white border border-slate-300 focus:border-amber-500 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 transition-all"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SECTION: AI-Synthesized Parameters (Auto-Generated by AI before step execution) */}
          {detectedAiParams.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-purple-950 uppercase tracking-wider flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  <span>AI-Synthesized Parameters ({detectedAiParams.length})</span>
                </label>
                <span className="text-[11px] text-purple-700 font-medium">Auto-generated by AI before step executes</span>
              </div>

              {/* Active Live AI Generation Banner when Running */}
              {isRunning && (
                <div className="p-3 bg-gradient-to-r from-purple-500/10 via-indigo-500/15 to-purple-500/10 border-2 border-dashed border-purple-400 rounded-xl flex items-center justify-between gap-3 text-xs text-purple-950 animate-pulse">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-purple-600 animate-spin" />
                    <div>
                      <span className="font-bold text-purple-900">AI Parameter Synthesis Active:</span>
                      <span className="ml-1 text-purple-800">
                        Synthesizing values with AI before triggering tool actions...
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-200/80 text-purple-900 border border-purple-300 shrink-0">
                    Generating Now
                  </span>
                </div>
              )}

              <div className="space-y-3 bg-purple-50/40 border border-purple-200/80 rounded-xl p-4">
                {detectedAiParams.map(param => {
                  const isGeneratingPreview = Boolean(generatingAiPreviewKeys[param.fullKey]);
                  const previewVal = aiPreviewValues[param.fullKey] || inputValues[param.fullKey] || inputValues[param.key];
                  const currentStepIsActive = isRunning && (automation.steps?.[activeStepIndex]?.id === param.stepId || automation.steps?.[activeStepIndex]?.name === param.stepName);

                  return (
                    <div 
                      key={param.fullKey} 
                      className={`space-y-2 bg-white p-3.5 rounded-xl border transition-all ${
                        currentStepIsActive
                          ? 'border-purple-500 ring-2 ring-purple-400/40 shadow-md bg-purple-50/30'
                          : 'border-purple-200/70 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-purple-950">{param.key}</span>
                          <span className="text-[10px] px-1.5 py-0.2 bg-purple-100 text-purple-900 rounded font-semibold">
                            Step: {param.stepName}
                          </span>
                          {param.toolName && (
                            <span className="text-[10px] font-mono text-slate-500">
                              ({param.toolName})
                            </span>
                          )}
                          <span className="text-[10px] font-mono text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.2 rounded flex items-center gap-1">
                            <Sparkles className="w-2.5 h-2.5 text-indigo-500" />
                            {param.model || 'gpt-4o-mini'}
                          </span>
                        </div>

                        {/* Live Generating Status or Preview Button */}
                        {isRunning ? (
                          currentStepIsActive ? (
                            <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full border border-purple-300 flex items-center gap-1 animate-pulse">
                              <RefreshCw className="w-3 h-3 animate-spin text-purple-600" />
                              Generating Now with AI
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                              Queued for AI Generation
                            </span>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => handlePreviewGenerateAi(param)}
                            disabled={isGeneratingPreview}
                            className="flex items-center gap-1 text-[11px] font-bold text-purple-700 hover:text-purple-900 bg-purple-100 hover:bg-purple-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer disabled:opacity-50 shadow-2xs"
                            title="Preview AI generated parameter output"
                          >
                            {isGeneratingPreview ? (
                              <>
                                <RefreshCw className="w-3 h-3 animate-spin" />
                                <span>Generating...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3 h-3 text-purple-600" />
                                <span>Generate AI Preview</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {/* AI Agent Instruction Guidance */}
                      <div className="text-xs text-purple-950 bg-purple-50/60 p-2.5 rounded-lg border border-purple-200/50 flex items-start gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <span className="font-semibold text-[11px] text-purple-900 block">Agent Instruction:</span>
                          <p className="text-[11px] text-purple-950 italic">"{param.prompt}"</p>
                        </div>
                      </div>

                      {/* Preview Value or Runtime Note */}
                      {previewVal ? (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                              Preview / Override Value:
                            </span>
                            <span className="text-[10px] text-emerald-600 font-bold">✨ Synthesized</span>
                          </div>
                          <input
                            type="text"
                            value={previewVal}
                            onChange={(e) => handleInputChange(param.key, param.fullKey, e.target.value)}
                            placeholder="AI generated value preview..."
                            disabled={isRunning}
                            className="w-full bg-slate-50 border border-purple-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400"
                          />
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500 flex items-center justify-between pt-0.5">
                          <span>Will be dynamically synthesized before this step executes at runtime.</span>
                          <span className="text-[10px] text-purple-700 font-semibold bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200">
                            ✨ Auto-Synthesized
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION: Dynamic Context Variables */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-cyan-600" />
                <span>Dynamic Context Variables ({detectedDynamicParams.length})</span>
              </label>
              <span className="text-[11px] text-slate-500">Bound to {'{{input.parameter}}'}</span>
            </div>

            {detectedDynamicParams.length === 0 && detectedHumanParams.length === 0 && detectedAiParams.length === 0 ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 flex items-center gap-3">
                <HelpCircle className="w-4 h-4 text-slate-400 shrink-0" />
                <span>This automation uses deterministic static parameters and does not require manual variables. Click Execute below to launch live.</span>
              </div>
            ) : detectedDynamicParams.length === 0 ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-500 text-center">
                {detectedHumanParams.length > 0 
                  ? 'All manual inputs are configured via the Human-in-the-Loop section above.'
                  : 'AI parameters will be autonomously synthesized before their respective steps execute.'}
              </div>
            ) : (
              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                {detectedDynamicParams.map(dyn => (
                  <div key={dyn.key} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-mono font-bold text-cyan-800">{dyn.key}</label>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {dyn.source}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={inputValues[dyn.key] || ''}
                      onChange={(e) => handleInputChange(dyn.key, undefined, e.target.value)}
                      placeholder={`Enter value for ${dyn.key}`}
                      disabled={isRunning}
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600 transition-all"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* LIVE PIPELINE PROGRESS STEPPER (Always visible when running or when results are ready) */}
          {isRunning && (
            <div className="p-4 bg-slate-900 text-white rounded-xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-cyan-400">
                  <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
                  <span>Pipeline Executing Live...</span>
                </div>
                <span className="font-mono text-xs text-slate-400">
                  Elapsed: {simulatedElapsed}ms
                </span>
              </div>

              <div className="space-y-2">
                {(automation.steps || []).map((step, idx) => {
                  const isExecuting = idx === activeStepIndex;
                  const isDone = idx < activeStepIndex;
                  return (
                    <div 
                      key={step.id || idx}
                      className={`flex items-center justify-between p-2.5 rounded-lg border text-xs transition-all ${
                        isExecuting 
                          ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200 shadow-sm shadow-cyan-500/20 ring-1 ring-cyan-500/50' 
                          : isDone
                            ? 'bg-slate-800/80 border-emerald-600/50 text-emerald-300'
                            : 'bg-slate-800/40 border-slate-700/60 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold font-mono ${
                          isExecuting 
                            ? 'bg-cyan-500 text-slate-950 animate-pulse'
                            : isDone
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-700 text-slate-300'
                        }`}>
                          {isDone ? '✓' : idx + 1}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold">{step.name || step.id}</span>
                            {step.toolName && (
                              <span className="font-mono text-[10px] text-slate-400">
                                ({step.toolName})
                              </span>
                            )}
                          </div>
                          {(() => {
                            const pModes = step.paramModes || {};
                            const aiKeys = Object.entries(pModes).filter(([_, m]) => m === 'ai').map(([k]) => k);
                            if (aiKeys.length > 0) {
                              return (
                                <div className="text-[10px] text-purple-300 flex items-center gap-1 mt-0.5">
                                  <Sparkles className="w-2.5 h-2.5 text-purple-400" />
                                  <span>AI Parameter: {aiKeys.join(', ')}</span>
                                  {isExecuting && <span className="text-purple-300 animate-pulse font-bold">(generating now with AI)</span>}
                                </div>
                              );
                            }
                            return null;
                          })()}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isExecuting && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-cyan-900 text-cyan-300 border border-cyan-700 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
                            Executing
                          </span>
                        )}
                        {isDone && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
                            Completed
                          </span>
                        )}
                        {!isExecuting && !isDone && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-700 text-slate-400">
                            Queued
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action Button */}
          <button
            onClick={handleExecute}
            disabled={isRunning}
            className="w-full flex items-center justify-center gap-2 py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/25 transition-all cursor-pointer"
          >
            {isRunning ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Executing Live Pipeline...</span>
              </>
            ) : (
              <>
                <Zap className="w-4 h-4 fill-current" />
                <span>Execute in Live Mode Now</span>
              </>
            )}
          </button>

          {/* Error Banner */}
          {error && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-3 text-xs text-rose-800 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="font-bold text-rose-900">Execution Encountered an Error</p>
                <p className="mt-1 font-mono break-words">{error}</p>
              </div>
            </div>
          )}

          {/* Results View */}
          {runResult && (
            <div className="space-y-4 pt-2 border-t border-slate-100 animate-in fade-in">
              {/* Telemetry header */}
              <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="flex items-center gap-3">
                  {runResult.status === 'SUCCESS' ? (
                    <div className="w-9 h-9 rounded-lg bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-700">
                      <AlertCircle className="w-5 h-5" />
                    </div>
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold ${runResult.status === 'SUCCESS' ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {runResult.status === 'SUCCESS' ? 'Live Execution Completed' : 'Execution Failed'}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono">#{runResult.runId || 'run'}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {runResult.stepResults?.length || 0} step(s) evaluated in {runResult.durationMs || 0}ms
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs font-mono px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 font-bold shadow-2xs">
                    {runResult.durationMs || 0}ms
                  </span>
                </div>
              </div>

              {/* Step By Step Breakdown */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Step Execution Trace</span>
                {runResult.stepResults?.map((step: any, idx: number) => {
                  const isExpanded = expandedStep === (step.stepId || idx.toString());
                  return (
                    <div 
                      key={step.stepId || idx}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs shadow-2xs"
                    >
                      <button
                        onClick={() => setExpandedStep(isExpanded ? null : (step.stepId || idx.toString()))}
                        className="w-full flex items-center justify-between px-4 py-3 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-700 font-mono">
                            {idx + 1}
                          </span>
                          <div>
                            <span className="font-bold text-slate-900">{step.stepName || step.stepId}</span>
                            {step.toolName && (
                              <span className="ml-2 font-mono text-[10px] text-indigo-700">({step.toolName})</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            step.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                            step.status === 'SKIPPED' ? 'bg-slate-100 text-slate-600' :
                            'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}>
                            {step.status}
                          </span>
                          <span className="font-mono text-slate-500 text-[11px]">{step.durationMs || 0}ms</span>
                          {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-4 pb-3.5 pt-1 border-t border-slate-100 space-y-2.5 bg-slate-50/60">
                          {step.inputs && (
                            <div>
                              <span className="text-[10px] font-bold text-slate-500 uppercase">Inputs Passed:</span>
                              <pre className="mt-1 bg-slate-900 p-2.5 rounded-lg border border-slate-800 font-mono text-[11px] text-slate-200 overflow-x-auto max-h-36">
                                {JSON.stringify(step.inputs, null, 2)}
                              </pre>
                            </div>
                          )}
                          <div>
                            <span className="text-[10px] font-bold text-slate-500 uppercase">Step Output:</span>
                            <pre className="mt-1 bg-slate-900 p-2.5 rounded-lg border border-slate-800 font-mono text-[11px] text-emerald-300 overflow-x-auto max-h-48">
                              {JSON.stringify(step.output || step.error || {}, null, 2)}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Final Output View */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Final Output Payload</span>
                  <button
                    onClick={copyOutput}
                    className="flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-500" />}
                    <span>{copied ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                </div>
                <pre className="bg-slate-900 border border-slate-800 rounded-xl p-4 font-mono text-xs text-cyan-300 overflow-x-auto max-h-56">
                  {JSON.stringify(runResult.output, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
