import React, { useState, useEffect } from 'react';
import { 
  X, Play, Sparkles, UserCheck, User, RefreshCw, 
  CheckCircle2, AlertCircle, HelpCircle, Layers, Wand2 
} from 'lucide-react';
import { Automation, AutomationStep } from '../../types';

export interface PendingInputParam {
  stepId: string;
  stepName: string;
  fieldName: string;
  fieldLabel: string;
  fieldType: string;
  mode: 'ai' | 'human';
  prompt?: string;
  credentialId?: string;
  model?: string;
  provider?: string;
  required: boolean;
  defaultValue?: any;
  currentValue?: any;
  enumOptions?: string[];
  placeholder?: string;
  description?: string;
}

interface HumanAndAIInputModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (values: Record<string, any>) => void;
  title?: string;
  subtitle?: string;
  automation?: Automation;
  stepsToTest?: AutomationStep[];
  allTools?: any[];
  mode?: 'test' | 'realtime' | 'live';
  pendingHumanInput?: any;
  pendingInputId?: string;
  isLoading?: boolean;
}

export function HumanAndAIInputModal({
  isOpen,
  onClose,
  onSubmit,
  title = 'Provide Human & AI Inputs',
  subtitle = 'Review and provide values for the interactive and AI-assisted parameters before execution.',
  automation,
  stepsToTest,
  allTools = [],
  mode = 'test',
  pendingHumanInput,
  pendingInputId,
  isLoading = false
}: HumanAndAIInputModalProps) {
  const [inputValues, setInputValues] = useState<Record<string, any>>({});
  const [generatingAiFields, setGeneratingAiFields] = useState<Record<string, boolean>>({});
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Collect all parameters configured as 'human' or 'ai'
  const detectedParams: PendingInputParam[] = React.useMemo(() => {
    const list: PendingInputParam[] = [];

    // If a live pending human input request is passed from notifications
    if (pendingHumanInput && Array.isArray(pendingHumanInput.fields)) {
      pendingHumanInput.fields.forEach((f: any) => {
        const fieldName = f.key || f.name;
        list.push({
          stepId: pendingHumanInput.stepId || 'live_step',
          stepName: pendingHumanInput.stepName || 'Current Step',
          fieldName,
          fieldLabel: f.label || f.description || fieldName.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
          fieldType: f.type || 'string',
          mode: 'human',
          prompt: f.prompt || f.description || `Please provide a value for ${fieldName}:`,
          required: f.required !== false,
          defaultValue: f.defaultValue || '',
          currentValue: f.defaultValue || '',
          enumOptions: f.enumOptions,
          description: f.description
        });
      });
      return list;
    }

    const steps = stepsToTest || automation?.steps || [];

    steps.forEach(step => {
      if (step.type === 'tool' && step.toolName) {
        const paramModes = step.paramModes || {};
        const paramPrompts = step.paramPrompts || {};
        const stepParams = step.params || {};

        // Find tool definition if available
        const matchedTool = allTools.find(t => t.name === step.toolName || t.id === step.toolName);
        const properties = matchedTool?.toolSchema?.inputSchema?.properties || 
                           matchedTool?.schema?.inputSchema?.properties || 
                           matchedTool?.schema?.api_schema?.requestBody?.properties || {};
        const requiredList: string[] = matchedTool?.toolSchema?.inputSchema?.required || 
                                       matchedTool?.schema?.inputSchema?.required || [];

        // Loop over parameters configured with modes
        Object.entries(paramModes).forEach(([fieldName, pMode]) => {
          if (pMode === 'human' || pMode === 'ai') {
            const propDef = properties[fieldName] || {};
            const isReq = requiredList.includes(fieldName);
            
            list.push({
              stepId: step.id,
              stepName: step.name,
              fieldName,
              fieldLabel: propDef.title || fieldName.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
              fieldType: propDef.type || 'string',
              mode: pMode,
              prompt: paramPrompts[fieldName] || (pMode === 'human' ? `Please enter ${fieldName} for ${step.name}:` : `Auto-generate ${fieldName} for ${step.name}`),
              credentialId: step.paramCredentials?.[fieldName],
              model: step.paramModels?.[fieldName],
              provider: step.paramProviders?.[fieldName],
              required: isReq,
              defaultValue: stepParams[fieldName] || propDef.default || '',
              currentValue: stepParams[fieldName] || '',
              enumOptions: propDef.enum || undefined,
              description: propDef.description || undefined
            });
          }
        });
      }
    });

    return list;
  }, [stepsToTest, automation, allTools]);

  // Initialize input values
  useEffect(() => {
    if (isOpen) {
      const initial: Record<string, any> = {};
      detectedParams.forEach(param => {
        const key = `${param.stepId}.${param.fieldName}`;
        // If already set in params, use it, otherwise use default
        initial[key] = param.currentValue || param.defaultValue || '';
      });
      setInputValues(initial);
      setValidationErrors({});
    }
  }, [isOpen, detectedParams]);

  if (!isOpen) return null;

  const handleInputChange = (key: string, value: any) => {
    setInputValues(prev => ({ ...prev, [key]: value }));
    if (validationErrors[key]) {
      setValidationErrors(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleGenerateAiField = async (param: PendingInputParam) => {
    const key = `${param.stepId}.${param.fieldName}`;
    setGeneratingAiFields(prev => ({ ...prev, [key]: true }));

    try {
      const res = await fetch('/api/ai/generate-field', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          credentialId: param.credentialId,
          model: param.model,
          provider: param.provider,
          fieldName: param.fieldName,
          fieldLabel: param.fieldLabel,
          fieldType: param.fieldType,
          prompt: param.prompt,
          description: param.description,
          stepName: param.stepName,
          automationName: automation?.name || 'Automation'
        })
      });

      const data = await res.json();
      if (res.ok && data.value !== undefined && data.value !== null && data.value !== '') {
        handleInputChange(key, typeof data.value === 'object' ? JSON.stringify(data.value, null, 2) : data.value);
      } else {
        const errMsg = data.error || 'Failed to generate output with AI. Please check your AI API key in Integrations.';
        alert(`AI Generation: ${errMsg}`);
      }
    } catch (err: any) {
      console.error('AI field generation error:', err);
      alert(`AI Generation Error: ${err?.message || 'Failed to connect to AI generator'}`);
    } finally {
      setGeneratingAiFields(prev => ({ ...prev, [key]: false }));
    }
  };

  const handlePreFillSamples = () => {
    const filled: Record<string, any> = { ...inputValues };
    detectedParams.forEach(param => {
      const key = `${param.stepId}.${param.fieldName}`;
      if (!filled[key]) {
        if (param.enumOptions && param.enumOptions.length > 0) {
          filled[key] = param.enumOptions[0];
        } else if (param.fieldType === 'number') {
          filled[key] = 1;
        } else if (param.fieldType === 'boolean') {
          filled[key] = true;
        } else {
          filled[key] = param.mode === 'human' 
            ? `Human response for ${param.fieldLabel}` 
            : `AI generated sample for ${param.fieldLabel}`;
        }
      }
    });
    setInputValues(filled);
    setValidationErrors({});
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    // Validate required fields
    detectedParams.forEach(param => {
      const key = `${param.stepId}.${param.fieldName}`;
      const val = inputValues[key];
      if (param.required && (val === undefined || val === null || val === '')) {
        errors[key] = `${param.fieldLabel} is required`;
      }
    });

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      return;
    }

    // Format output payload
    const formattedValues: Record<string, any> = { ...inputValues };
    // Also include clean parameter keys directly without step prefixes if non-colliding
    detectedParams.forEach(param => {
      const stepKey = `${param.stepId}.${param.fieldName}`;
      formattedValues[param.fieldName] = inputValues[stepKey];
    });

    onSubmit(formattedValues);
  };

  const humanParams = detectedParams.filter(p => p.mode === 'human');
  const aiParams = detectedParams.filter(p => p.mode === 'ai');

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-xs ${
              mode === 'realtime'
                ? 'bg-amber-100 border border-amber-200 text-amber-700'
                : 'bg-indigo-100 border border-indigo-200 text-indigo-700'
            }`}>
              {mode === 'realtime' ? (
                <UserCheck className="w-5 h-5" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">{title}</h3>
                {mode === 'realtime' ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 uppercase tracking-wider">
                    Live Human Action
                  </span>
                ) : (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200 uppercase tracking-wider">
                    Test Mode
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {detectedParams.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No Human or AI inputs required</p>
              <p className="text-xs text-slate-500">
                All parameters for this step or workflow are predefined with static values or data pills.
              </p>
            </div>
          ) : (
            <>
              {/* Human Answered Inputs Section */}
              {humanParams.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-1.5 border-b border-amber-100">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-md bg-amber-100 flex items-center justify-center text-amber-800">
                        <UserCheck className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                        Human Input Requested ({humanParams.length})
                      </span>
                    </div>
                    <span className="text-[11px] text-amber-700 font-medium">
                      Asked to human operator to run
                    </span>
                  </div>

                  <div className="space-y-3.5">
                    {humanParams.map(param => {
                      const key = `${param.stepId}.${param.fieldName}`;
                      const val = inputValues[key] !== undefined ? inputValues[key] : '';
                      const hasError = Boolean(validationErrors[key]);

                      return (
                        <div 
                          key={key} 
                          className={`p-4 rounded-xl border transition-all ${
                            hasError 
                              ? 'bg-rose-50/50 border-rose-300 ring-1 ring-rose-400' 
                              : 'bg-amber-50/30 border-amber-200/80 hover:border-amber-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-900">{param.fieldLabel}</span>
                              <span className="text-[10px] font-mono text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                                {param.fieldName}
                              </span>
                              <span className="text-[10px] font-mono text-amber-800 bg-amber-100/70 px-1.5 py-0.5 rounded">
                                {param.stepName}
                              </span>
                            </div>

                            {param.required ? (
                              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                                Required
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                                Optional
                              </span>
                            )}
                          </div>

                          {/* Prompt Question */}
                          <div className="mb-2 text-xs font-medium text-amber-950 flex items-start gap-1.5 bg-white/80 p-2 rounded-lg border border-amber-200/60">
                            <User className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                            <span>{param.prompt || `Please provide a value for ${param.fieldLabel}:`}</span>
                          </div>

                          {/* Input Control */}
                          {param.enumOptions ? (
                            <select
                              value={val}
                              onChange={(e) => handleInputChange(key, e.target.value)}
                              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                            >
                              <option value="">-- Select {param.fieldLabel} --</option>
                              {param.enumOptions.map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : param.fieldType === 'boolean' ? (
                            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-800 bg-white p-2 rounded-lg border border-slate-200">
                              <input
                                type="checkbox"
                                checked={Boolean(val)}
                                onChange={(e) => handleInputChange(key, e.target.checked)}
                                className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                              />
                              <span>Confirm / Enable True</span>
                            </label>
                          ) : (
                            <input
                              type={param.fieldType === 'number' ? 'number' : 'text'}
                              value={val}
                              onChange={(e) => handleInputChange(key, param.fieldType === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value)}
                              placeholder={`Enter ${param.fieldLabel.toLowerCase()}...`}
                              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 shadow-2xs"
                            />
                          )}

                          {hasError && (
                            <p className="text-[11px] text-rose-600 font-medium mt-1 flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" />
                              {validationErrors[key]}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* AI Generated Inputs Section */}
              {aiParams.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-1.5 border-b border-indigo-100">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-md bg-indigo-100 flex items-center justify-center text-indigo-800">
                        <Sparkles className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                        AI Generated Parameters ({aiParams.length})
                      </span>
                    </div>
                    <span className="text-[11px] text-indigo-700 font-medium">
                      Connected AI agent autonomous inputs
                    </span>
                  </div>

                  <div className="space-y-3.5">
                    {aiParams.map(param => {
                      const key = `${param.stepId}.${param.fieldName}`;
                      const val = inputValues[key] !== undefined ? inputValues[key] : '';
                      const isGenerating = Boolean(generatingAiFields[key]);
                      const hasError = Boolean(validationErrors[key]);

                      return (
                        <div 
                          key={key} 
                          className={`p-4 rounded-xl border transition-all ${
                            hasError 
                              ? 'bg-rose-50/50 border-rose-300 ring-1 ring-rose-400' 
                              : 'bg-indigo-50/30 border-indigo-200/80 hover:border-indigo-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-900">{param.fieldLabel}</span>
                              <span className="text-[10px] font-mono text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                                {param.fieldName}
                              </span>
                              <span className="text-[10px] font-mono text-indigo-800 bg-indigo-100/70 px-1.5 py-0.5 rounded">
                                {param.stepName}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleGenerateAiField(param)}
                              disabled={isGenerating}
                              className="flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-100/80 hover:bg-indigo-200 px-2 py-1 rounded-lg transition-colors cursor-pointer disabled:opacity-50 shadow-2xs"
                              title="Generate realistic AI test data using Gemini"
                            >
                              {isGenerating ? (
                                <>
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                  <span>Generating...</span>
                                </>
                              ) : (
                                <>
                                  <Wand2 className="w-3 h-3" />
                                  <span>✨ Auto-Generate</span>
                                </>
                              )}
                            </button>
                          </div>

                          {/* AI Instruction Guidance */}
                          <div className="mb-2 text-xs text-indigo-950 flex items-start gap-1.5 bg-white/80 p-2 rounded-lg border border-indigo-200/60">
                            <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                            <div>
                              <span className="font-semibold text-[11px] text-indigo-900 block">Agent Instruction:</span>
                              <span>{param.prompt || `Generate suitable content for ${param.fieldLabel}`}</span>
                            </div>
                          </div>

                          {/* Editable Value box */}
                          <input
                            type={param.fieldType === 'number' ? 'number' : 'text'}
                            value={val}
                            onChange={(e) => handleInputChange(key, param.fieldType === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value)}
                            placeholder={`AI generated value preview or override...`}
                            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 shadow-2xs"
                          />

                          {hasError && (
                            <p className="text-[11px] text-rose-600 font-medium mt-1 flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" />
                              {validationErrors[key]}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            {detectedParams.length > 0 ? (
              <button
                type="button"
                onClick={handlePreFillSamples}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Pre-fill Sample Data
              </button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className={`flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition-all cursor-pointer ${
                  mode === 'realtime'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                } disabled:opacity-60`}
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : mode === 'realtime' ? (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Submit & Resume Flow</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Execute with Inputs</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
