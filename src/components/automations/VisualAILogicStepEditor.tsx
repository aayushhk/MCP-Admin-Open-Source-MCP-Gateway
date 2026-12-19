import React, { useState, useEffect } from 'react';
import { AutomationStep } from '../../types';
import { Sparkles, Image as ImageIcon, Code, FileText } from 'lucide-react';
import { DroppableTextarea, parseDataToPillNodes, DataPillNode, DraggableDataPill } from './DraggableDataPills';

interface VisualAILogicStepEditorProps {
  step: AutomationStep;
  stepIndex: number;
  prevStepOutputs: Array<{ stepId: string; stepName: string; output: any }>;
  onChange: (partial: Partial<AutomationStep>) => void;
}

export function VisualAILogicStepEditor({ step, stepIndex, prevStepOutputs, onChange }: VisualAILogicStepEditorProps) {
  const allAvailablePills = React.useMemo(() => {
    return prevStepOutputs.flatMap(out => parseDataToPillNodes(out.output, out.stepId, out.stepName));
  }, [prevStepOutputs]);

  const [aiCredentials, setAiCredentials] = useState<any[]>([]);
  const [modelsMap, setModelsMap] = useState<Record<string, string[]>>({});
  const [loadingModels, setLoadingModels] = useState<Record<string, boolean>>({});
  const [loadingCreds, setLoadingCreds] = useState(false);

  useEffect(() => {
    fetchAiCredentials();
  }, []);

  const fetchAiCredentials = async () => {
    setLoadingCreds(true);
    try {
      const res = await fetch('/api/ai/credentials', {
        headers: {
          
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setAiCredentials(list);
        if (list.length > 0) {
          list.forEach(c => fetchModelsForCredential(c.id));
          
          if (!step.params?.credentialId) {
             handleParamChange('credentialId', list[0].id);
          }
        }
      }
    } catch (e) {
      console.error('Failed to fetch ai credentials', e);
    } finally {
      setLoadingCreds(false);
    }
  };

  const fetchModelsForCredential = async (credId: string) => {
    if (modelsMap[credId]) return;
    setLoadingModels(prev => ({ ...prev, [credId]: true }));
    try {
      const res = await fetch(`/api/ai/models?credentialId=${credId}`, {
        headers: {
          
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        setModelsMap(prev => ({ ...prev, [credId]: data.models || [] }));
        
        if (step.params?.credentialId === credId && !step.params?.model) {
           handleParamChange('model', data.models?.[0] || '');
        }
      }
    } catch (e) {
      console.error('Failed to fetch models', e);
    } finally {
      setLoadingModels(prev => ({ ...prev, [credId]: false }));
    }
  };

  const handleParamChange = (key: string, value: any) => {
    const newParams = { ...(step.params || {}), [key]: value };
    onChange({ params: newParams });
    if (key === 'credentialId') {
      fetchModelsForCredential(value);
      // Auto-update model if we have it loaded
      const models = modelsMap[value];
      if (models && models.length > 0) {
         onChange({ params: { ...newParams, model: models[0] }});
      }
    }
  };

  const actionType = step.params?.action || 'text';
  const selectedCred = step.params?.credentialId || (aiCredentials[0]?.id || '');
  const modelList = modelsMap[selectedCred] || ['gpt-4o-mini', 'gpt-4o', 'claude-3-5-sonnet-20241022'];

  return (
    <div className="space-y-4 text-xs animate-in fade-in slide-in-from-top-1 duration-200">
      
      {/* Top Config Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2">
          <label className="text-slate-800 block mb-1 font-bold">
            AI Action Type:
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => handleParamChange('action', 'text')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg font-bold transition-all border ${
                actionType === 'text' ? 'bg-violet-600 border-violet-600 text-white shadow-xs' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FileText className="w-3.5 h-3.5" /> Text Generation
            </button>
            <button
              onClick={() => handleParamChange('action', 'structured')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg font-bold transition-all border ${
                actionType === 'structured' ? 'bg-violet-600 border-violet-600 text-white shadow-xs' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Code className="w-3.5 h-3.5" /> Structured Output
            </button>
            <button
              onClick={() => handleParamChange('action', 'image')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg font-bold transition-all border ${
                actionType === 'image' ? 'bg-violet-600 border-violet-600 text-white shadow-xs' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" /> Generate Image
            </button>
          </div>
        </div>

        <div>
          <label className="text-slate-800 block mb-1 font-bold">Error Policy:</label>
          <select
            value={step.onError || 'stop'}
            onChange={(e) => onChange({ onError: e.target.value as any })}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
          >
            <option value="stop">Stop workflow (fail flow)</option>
            <option value="continue">Continue downstream steps</option>
          </select>
        </div>
      </div>

      {/* Model Settings Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-violet-50/40 p-3 rounded-xl border border-violet-100">
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-violet-700 uppercase tracking-wider block">
            AI Tool Credential:
          </label>
          {loadingCreds ? (
            <div className="animate-pulse h-7 bg-violet-100 rounded-md w-full" />
          ) : (
            <select
              value={selectedCred}
              onChange={(e) => handleParamChange('credentialId', e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-md px-2 py-1 text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-violet-500/20"
            >
              {aiCredentials.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.providerLabel})
                </option>
              ))}
              {aiCredentials.length === 0 && (
                <option value="">No AI Credentials Found (Add in Integrations)</option>
              )}
            </select>
          )}
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-bold text-violet-700 uppercase tracking-wider block">
            Select Model:
          </label>
          <select
            value={step.params?.model || modelList[0] || ''}
            onChange={(e) => handleParamChange('model', e.target.value)}
            disabled={loadingModels[selectedCred]}
            className="w-full bg-white border border-slate-200 rounded-md px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-500/20 disabled:opacity-50"
          >
            {modelList.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Prompt / Input Fields */}
      <div className="space-y-3 pt-1 border-t border-slate-100">
        <div>
          <label className="text-slate-800 block mb-1 font-bold">
            Prompt / Instructions
            <span className="text-rose-500 ml-0.5">*</span>
          </label>
          <DroppableTextarea
            value={typeof step.params?.prompt === 'string' ? step.params.prompt : ''}
            onValueChange={(val) => handleParamChange('prompt', val)}
            placeholder="Enter instructions for the AI... (e.g. Summarize the following text...)"
            className="w-full bg-slate-50 text-[12px] p-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-violet-500 min-h-[80px]"
            availablePills={allAvailablePills}
          />
        </div>
        
        {actionType === 'structured' && (
          <div>
            <label className="text-slate-800 block mb-1 font-bold">
              JSON Schema (Desired Output Structure)
              <span className="text-rose-500 ml-0.5">*</span>
            </label>
            <textarea
              value={step.params?.schema || ''}
              onChange={(e) => handleParamChange('schema', e.target.value)}
              className="w-full bg-slate-50 font-mono text-[11px] p-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-violet-500 h-32"
              placeholder={'{\n  "type": "object",\n  "properties": {\n    "summary": { "type": "string" }\n  }\n}'}
            />
          </div>
        )}

        {actionType === 'image' && (
          <div className="grid grid-cols-2 gap-3">
             <div>
                <label className="text-slate-800 block mb-1 font-bold">Width (px)</label>
                <input
                  type="number"
                  value={step.params?.width || 512}
                  onChange={(e) => handleParamChange('width', parseInt(e.target.value))}
                  className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 focus:ring-1 focus:ring-violet-500"
                />
             </div>
             <div>
                <label className="text-slate-800 block mb-1 font-bold">Height (px)</label>
                <input
                  type="number"
                  value={step.params?.height || 512}
                  onChange={(e) => handleParamChange('height', parseInt(e.target.value))}
                  className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 focus:ring-1 focus:ring-violet-500"
                />
             </div>
          </div>
        )}
      </div>

    </div>
  );
}
