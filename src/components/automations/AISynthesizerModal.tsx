import React, { useState, useEffect } from 'react';
import { X, Sparkles, RefreshCw, ArrowRight, Wand2, Lightbulb, Key } from 'lucide-react';
import { Automation } from '../../types';

interface AISynthesizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSynthesized: (automation: Partial<Automation>) => void;
  userId: string;
}

export function AISynthesizerModal({
  isOpen,
  onClose,
  onSynthesized,
  userId
}: AISynthesizerModalProps) {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiCredentials, setAiCredentials] = useState<any[]>([]);
  const [selectedCredId, setSelectedCredId] = useState<string>('');
  const [models, setModels] = useState<any[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [loadingModels, setLoadingModels] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const fetchCreds = async () => {
      try {
        const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
        const res = await fetch('/api/ai/credentials', {
          headers: {
            
            'Authorization': `Bearer ${token}`
          }
        });
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : [];
          setAiCredentials(list);
          if (list.length > 0) {
            setSelectedCredId(list[0].id);
          }
        }
      } catch (err) {
        console.error(err);
      }
    };
    fetchCreds();
  }, [isOpen, userId]);

  useEffect(() => {
    if (!selectedCredId) {
      setModels([]);
      setSelectedModel('');
      return;
    }
    const fetchMods = async () => {
      setLoadingModels(true);
      try {
        const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
        const res = await fetch(`/api/ai/models?credentialId=${encodeURIComponent(selectedCredId)}`, {
          headers: {
            
            'Authorization': `Bearer ${token}`
          }
        });
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data.models) ? data.models.map(m => typeof m === 'string' ? { id: m, name: m } : m) : [];
          setModels(list);
          if (list.length > 0) {
            setSelectedModel(list[0].id);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingModels(false);
      }
    };
    fetchMods();
  }, [selectedCredId, userId]);

  if (!isOpen) return null;

  const samplePrompts = [
    "When a webhook arrives with a customer ticket, query the Support Knowledge Base and send a Telegram alert if priority is high.",
    "Fetch latest issues from GitHub, filter out duplicates using JavaScript transform, and notify the team.",
    "Run every morning at 9am, check system health metrics with tool, and send a digest summary to Slack.",
    "Take incoming order payload, calculate discounts and taxes, and format final JSON invoice."
  ];

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setIsGenerating(true);
    setError(null);

    try {
      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
      const res = await fetch('/api/automations/ai-synthesize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ prompt, credentialId: selectedCredId, model: selectedModel })
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to synthesize automation');
      }

      onSynthesized({
        ...data,
        status: 'draft',
        executionCount: 0
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'AI synthesis failed');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600 shadow-xs">
              <Wand2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">AI Automation Synthesizer</h3>
              <p className="text-xs text-slate-500">Describe what you want to automate in natural language</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Describe your Automation Goal:
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. When a support inquiry comes in via webhook, query our Knowledge Base to find matching articles, transform the answer, and send an alert..."
              rows={4}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 transition-all"
            />
          </div>

          {/* Quick sample prompts */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-2">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
              <span>Or click an inspiration template:</span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {samplePrompts.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => setPrompt(p)}
                  className="text-left p-2.5 rounded-lg bg-slate-50 hover:bg-purple-50/50 border border-slate-200 hover:border-purple-200 text-xs text-slate-700 hover:text-slate-900 transition-colors flex items-center justify-between group cursor-pointer"
                >
                  <span className="truncate pr-2">{p}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-purple-600 shrink-0 transition-colors" />
                </button>
              ))}
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800">
              {error}
            </div>
          )}

          {/* Action button */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="flex-1 flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                  <Key className="w-3 h-3" />
                  AI Credential
                </label>
                <select
                  value={selectedCredId}
                  onChange={(e) => setSelectedCredId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                >
                  {aiCredentials.map(c => (
                    <option key={c.id} value={c.id}>{c.name} ({c.providerLabel})</option>
                  ))}
                  {aiCredentials.length === 0 && (
                    <option value="">No AI Credentials Found</option>
                  )}
                </select>
              </div>
              <div className="flex-1 flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Model
                </label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  disabled={loadingModels || models.length === 0}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 disabled:opacity-50"
                >
                  {loadingModels ? (
                    <option>Loading models...</option>
                  ) : models.map((m: any) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                  {!loadingModels && models.length === 0 && (
                    <option value="">No models</option>
                  )}
                </select>
              </div>
            </div>

            <button
              onClick={handleGenerate}
              disabled={isGenerating || !prompt.trim() || !selectedCredId || !selectedModel}
              className="w-full flex items-center justify-center gap-2 py-3 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm shadow-purple-600/20 transition-all cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Designing Pipeline Graph with AI...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 fill-current" />
                  <span>Synthesize Automation Pipeline</span>
                </>
              )}
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}
