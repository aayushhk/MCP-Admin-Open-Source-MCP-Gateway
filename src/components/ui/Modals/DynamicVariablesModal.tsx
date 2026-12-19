import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, Sparkles, ListFilter, HelpCircle, Variable as VariableIcon, RefreshCw, Zap } from 'lucide-react';
import { useDynamicVariables } from '../../../contexts/DynamicVariablesContext';
import { Button } from '../Button';
import { EnumOptionsEditor } from '../EnumOptionsEditor';

interface DynamicVariablesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DynamicVariablesModal({ isOpen, onClose }: DynamicVariablesModalProps) {
  const { variables, addVariable, updateVariable, removeVariable, clearVariables, scanAutomationsVariables } = useDynamicVariables();
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    if (isOpen) {
      scanAutomationsVariables();
    }
  }, [isOpen, scanAutomationsVariables]);

  const handleScanClick = async () => {
    setIsScanning(true);
    await scanAutomationsVariables();
    setTimeout(() => setIsScanning(false), 500);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[99999] flex items-center justify-center p-4">
      <div className="bg-slate-50 rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh] border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 bg-white border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100">
                <VariableIcon className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">Dynamic variables</h2>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full border border-indigo-200/80">
                    <Sparkles className="w-3 h-3 text-indigo-500" />
                    LLM Grounding & Schema Generator
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure dynamic variables with types (String, Int, Bool, Enum), test values, and LLM guidelines.
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleScanClick}
              disabled={isScanning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors border border-indigo-200 cursor-pointer shadow-2xs"
              title="Scan all automations and automatically extract downward input variables"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${isScanning ? 'animate-spin' : ''}`} />
              Auto-Detect Automation Vars
            </button>
            {variables.length > 0 && (
              <button 
                onClick={clearVariables} 
                className="px-3.5 py-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors border border-rose-200 cursor-pointer"
              >
                Clear All
              </button>
            )}
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body Container */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {variables.length === 0 ? (
            <div className="text-center py-16 border-2 border-dashed border-slate-200 rounded-2xl bg-white">
              <ListFilter className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm text-slate-700 font-semibold">No dynamic variables defined</p>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                Add workspace variables or reference {'{{key}}'} in your tools to automatically extract placeholders.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {variables.map((variable) => {
                const isEnum = variable.type === 'enum';
                const rawOptions = variable.options || [];

                return (
                  <div 
                    key={variable.id} 
                    className="bg-white rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all p-4 space-y-3.5"
                  >
                    {/* ROW 1: Type, Variable Key, Default/Test Value, Delete Action */}
                    <div className="grid grid-cols-12 gap-3 items-center">
                      {/* Type Selector (col-span-3) */}
                      <div className="col-span-12 sm:col-span-3">
                        <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                          Type
                        </label>
                        <select
                          value={variable.type}
                          onChange={(e) => {
                            const newType = e.target.value as any;
                            const updates: any = { type: newType };
                            if (newType === 'enum' && (!variable.options || variable.options.length === 0)) {
                              updates.options = variable.value ? [variable.value] : [];
                            }
                            updateVariable(variable.id, updates);
                          }}
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 cursor-pointer shadow-2xs"
                        >
                          <option value="string">String (AA)</option>
                          <option value="number">Int / Number (12)</option>
                          <option value="boolean">Bool (T/F)</option>
                          <option value="enum">Enum (Choices)</option>
                        </select>
                      </div>

                      {/* Variable Key with Drag Badge (col-span-4) */}
                      <div className="col-span-12 sm:col-span-4">
                        <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                          Variable Key
                        </label>
                        <div 
                          draggable 
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', `{{${variable.key}}}`);
                          }}
                          className="flex items-center gap-1.5 cursor-grab active:cursor-grabbing hover:bg-slate-50 rounded-lg px-3 py-2 border border-slate-200 bg-white shadow-2xs"
                          title="Drag {{key}} to insert into fields"
                        >
                          <span className="text-indigo-600 font-mono font-bold text-xs shrink-0">{`{{`}</span>
                          <input
                            type="text"
                            value={variable.key}
                            onChange={(e) => updateVariable(variable.id, { key: e.target.value.replace(/[{}]/g, '').trim() })}
                            className="w-full bg-transparent border-none text-slate-900 font-mono text-xs focus:ring-0 p-0 font-bold"
                            placeholder="variable_key"
                          />
                          <span className="text-indigo-600 font-mono font-bold text-xs shrink-0">{`}}`}</span>
                        </div>
                      </div>

                      {/* Default / Test Value (col-span-4) */}
                      <div className="col-span-12 sm:col-span-4">
                        <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                          {isEnum ? 'Default / Test Choice' : 'Default / Test Value'}
                        </label>
                        {isEnum && rawOptions.length > 0 ? (
                          <select
                            value={variable.value}
                            onChange={(e) => updateVariable(variable.id, { value: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-2xs"
                          >
                            <option value="">(Select default choice)</option>
                            {rawOptions.map((opt, i) => (
                              <option key={i} value={opt}>{opt}</option>
                            ))}
                          </select>
                        ) : variable.type === 'boolean' ? (
                          <select
                            value={variable.value}
                            onChange={(e) => updateVariable(variable.id, { value: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-2xs"
                          >
                            <option value="true">true</option>
                            <option value="false">false</option>
                          </select>
                        ) : (
                          <input
                            type={variable.type === 'number' ? 'number' : 'text'}
                            value={variable.value}
                            onChange={(e) => updateVariable(variable.id, { value: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                            placeholder={variable.type === 'number' ? '0' : 'Default test value'}
                          />
                        )}
                      </div>

                      {/* Delete Action (col-span-1) */}
                      <div className="col-span-12 sm:col-span-1 flex items-end justify-center pt-2 sm:pt-0">
                        <button 
                          type="button"
                          onClick={() => removeVariable(variable.id)}
                          className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Delete variable"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* ROW 2: Options / LLM Description */}
                    <div className="pt-2 border-t border-slate-100">
                      {isEnum ? (
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                          {/* Options Manager (col-span-7) */}
                          <div className="md:col-span-7 bg-indigo-50/40 p-3 rounded-xl border border-indigo-100/80">
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="text-[11px] font-bold text-indigo-900 uppercase tracking-wider">
                                Enum Allowed Options
                              </label>
                              <span className="text-[11px] text-indigo-600 font-medium">
                                Press Enter, comma, or click Add
                              </span>
                            </div>
                            <EnumOptionsEditor
                              options={rawOptions}
                              onChange={(newOpts) => {
                                const updates: any = { options: newOpts };
                                if (variable.value && !newOpts.includes(variable.value)) {
                                  updates.value = newOpts.length > 0 ? newOpts[0] : '';
                                }
                                updateVariable(variable.id, updates);
                              }}
                              placeholder="Type option (e.g. urgent, normal, low) and press Enter..."
                            />
                          </div>

                          {/* Description (col-span-5) */}
                          <div className="md:col-span-5 flex flex-col">
                            <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                              <span>Description for LLM</span>
                            </label>
                            <textarea
                              rows={3}
                              value={variable.description || ''}
                              onChange={(e) => updateVariable(variable.id, { description: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none flex-1 shadow-2xs"
                              placeholder="Explain what this enum option represents so the LLM chooses the correct choice..."
                            />
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                            <span>Description (for LLM Guidance)</span>
                          </label>
                          <input
                            type="text"
                            value={variable.description || ''}
                            onChange={(e) => updateVariable(variable.id, { description: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                            placeholder="Instructions for LLM on what information to supply when invoking tools (e.g., user email, channel ID)..."
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          
          <Button 
            variant="secondary" 
            className="w-full border-dashed border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 shadow-none py-3 text-xs font-bold rounded-xl cursor-pointer"
            onClick={addVariable}
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Add Variable
          </Button>
        </div>
      </div>
    </div>
  );
}
