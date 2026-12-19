import React, { useState, useEffect } from 'react';
import { 
  X, Clock, CheckCircle2, AlertCircle, RefreshCw, ChevronRight, 
  ChevronDown, Layers, Terminal, Copy, Check 
} from 'lucide-react';
import { Automation, AutomationRun } from '../../types';

interface AutomationHistoryModalProps {
  automation: Automation;
  isOpen: boolean;
  onClose: () => void;
  userId: string;
}

export function AutomationHistoryModal({
  automation,
  isOpen,
  onClose,
  userId
}: AutomationHistoryModalProps) {
  const [runs, setRuns] = useState<AutomationRun[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedRun, setSelectedRun] = useState<AutomationRun | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchRuns = async () => {
    if (!automation.id) return;
    setIsLoading(true);
    try {
      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
      const res = await fetch(`/api/automations/${automation.id}/runs`, {
        headers: { 
          
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setRuns(data);
        if (data.length > 0 && !selectedRun) {
          setSelectedRun(data[0]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch runs:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchRuns();
    }
  }, [isOpen, automation.id]);

  if (!isOpen) return null;

  const copyJson = (data: any) => {
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl shadow-2xl flex flex-col h-[85vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shadow-xs">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Execution History</h3>
              <p className="text-xs text-slate-500">{automation.name} • Telemetry logs & trace history</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchRuns}
              disabled={isLoading}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              title="Refresh logs"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content split pane */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left: Runs List */}
          <div className="w-80 border-r border-slate-200 overflow-y-auto bg-slate-50/50 divide-y divide-slate-200/60">
            {isLoading && runs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-400" />
                Loading execution traces...
              </div>
            ) : runs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No runs recorded yet. Execute the flow to see historical telemetry.
              </div>
            ) : (
              runs.map(run => {
                const isSelected = selectedRun?.id === run.id;
                return (
                  <button
                    key={run.id}
                    onClick={() => setSelectedRun(run)}
                    className={`w-full text-left p-3.5 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                      isSelected ? 'bg-white shadow-xs border-l-3 border-cyan-600' : 'hover:bg-slate-100/60'
                    }`}
                  >
                    <div className="space-y-1 overflow-hidden">
                      <div className="flex items-center gap-2">
                        {run.status === 'SUCCESS' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        )}
                        <span className="font-mono text-xs text-slate-900 font-bold truncate">
                          {run.id}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span>{new Date(run.startedAt).toLocaleTimeString()}</span>
                        <span>•</span>
                        <span className="capitalize">{run.triggerType}</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[11px] font-mono text-slate-500 block">{run.durationMs || 0}ms</span>
                      <span className={`text-[10px] font-bold uppercase ${
                        run.status === 'SUCCESS' ? 'text-emerald-700' : 'text-rose-700'
                      }`}>
                        {run.status}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Selected Run Details */}
          <div className="flex-1 overflow-y-auto p-6 bg-white space-y-5">
            {selectedRun ? (
              <>
                {/* Run Summary Header */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {selectedRun.status === 'SUCCESS' ? (
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-700">
                        <AlertCircle className="w-5 h-5" />
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">Execution Trace #{selectedRun.id}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          selectedRun.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}>
                          {selectedRun.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Triggered via <span className="font-bold text-slate-700 capitalize">{selectedRun.triggerType}</span> on {new Date(selectedRun.startedAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-xs font-mono px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-800 font-bold shadow-xs">
                      Total: {selectedRun.durationMs || 0}ms
                    </span>
                  </div>
                </div>

                {/* Error Banner if any */}
                {selectedRun.errorMessage && (
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-800">
                    <p className="font-bold text-rose-900">Failure Reason:</p>
                    <p className="font-mono mt-1">{selectedRun.errorMessage}</p>
                  </div>
                )}

                {/* Step Breakdown */}
                <div className="space-y-2.5">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Step Execution Trace</span>
                  {selectedRun.stepResults && selectedRun.stepResults.length > 0 ? (
                    selectedRun.stepResults.map((step, idx) => (
                      <div key={step.stepId || idx} className="bg-white border border-slate-200 rounded-xl p-4 text-xs space-y-2 shadow-xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-700 font-mono">
                              {idx + 1}
                            </span>
                            <span className="font-bold text-slate-900">{step.stepName || step.stepId}</span>
                            {step.toolName && (
                              <span className="text-[10px] font-mono text-indigo-700 font-semibold">({step.toolName})</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-slate-500 text-[11px]">{step.durationMs || 0}ms</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              step.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}>
                              {step.status}
                            </span>
                          </div>
                        </div>

                        {step.inputs && (
                          <div>
                            <span className="text-[10px] font-bold text-slate-500 uppercase">Inputs:</span>
                            <pre className="mt-1 bg-slate-900 p-2.5 rounded-lg border border-slate-800 font-mono text-[11px] text-slate-200 overflow-x-auto max-h-28">
                              {JSON.stringify(step.inputs, null, 2)}
                            </pre>
                          </div>
                        )}

                        <div>
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Output:</span>
                          <pre className="mt-1 bg-slate-900 p-2.5 rounded-lg border border-slate-800 font-mono text-[11px] text-emerald-300 overflow-x-auto max-h-36">
                            {JSON.stringify(step.output || step.error || {}, null, 2)}
                          </pre>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 text-center">
                      No step details available for this run.
                    </div>
                  )}
                </div>

                {/* Final Output */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Final Output Payload</span>
                    <button
                      onClick={() => copyJson(selectedRun.outputPayload)}
                      className="flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="bg-slate-900 border border-slate-800 rounded-xl p-4 font-mono text-xs text-cyan-300 overflow-x-auto max-h-48">
                    {JSON.stringify(selectedRun.outputPayload, null, 2)}
                  </pre>
                </div>
              </>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Select a run from the list on the left to view detailed execution traces.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
