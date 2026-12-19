import React, { useState, useEffect } from 'react';
import { 
  X, Sparkles, Copy, Check, Download, FileText, Code2, 
  Layers, CheckCircle2, AlertCircle, Wrench, Database, 
  Server, Globe, Calculator, Sliders, ExternalLink, Save, Edit3, RefreshCw
} from 'lucide-react';
import { AiAgent } from '../../types';
import { generateAgentSkillsMarkdown, getSubOperationsForTool, isOperationEnabled } from '../../utils/agentSkillsHelper';

interface AgentSkillsModalProps {
  isOpen: boolean;
  onClose: () => void;
  agent: AiAgent;
  allRegisteredTools?: any[];
  allMcpServers?: any[];
  onSaveSkillsMd?: (skillsMd: string) => void;
}

export function AgentSkillsModal({
  isOpen,
  onClose,
  agent,
  allRegisteredTools = [],
  allMcpServers = [],
  onSaveSkillsMd
}: AgentSkillsModalProps) {
  const [activeTab, setActiveTab] = useState<'preview' | 'editor' | 'raw' | 'breakdown'>('preview');
  const [copied, setCopied] = useState(false);
  const [isSavedNotice, setIsSavedNotice] = useState(false);
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);

  const [markdownContent, setMarkdownContent] = useState('');

  useEffect(() => {
    if (isOpen) {
      const custom = (agent as any).customSkillsMd;
      if (custom && custom.trim().length > 0) {
        setMarkdownContent(custom);
      } else {
        const generated = generateAgentSkillsMarkdown(agent, allRegisteredTools, allMcpServers);
        setMarkdownContent(generated);
      }
      setHasUnsavedEdits(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(markdownContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([markdownContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(agent.name || 'agent').toLowerCase().replace(/\s+/g, '-')}-SKILLS.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSave = () => {
    if (onSaveSkillsMd) {
      onSaveSkillsMd(markdownContent);
      setHasUnsavedEdits(false);
      setIsSavedNotice(true);
      setTimeout(() => setIsSavedNotice(false), 2500);
    }
  };

  const handleResetToGenerated = () => {
    if (window.confirm('Reset this SKILLS.md back to auto-generated markdown based on currently attached tools and schemas?')) {
      const generated = generateAgentSkillsMarkdown(agent, allRegisteredTools, allMcpServers);
      setMarkdownContent(generated);
      setHasUnsavedEdits(true);
    }
  };

  // Compute breakdown stats
  const tools = agent.tools || [];
  let totalEnabledOps = 0;
  let totalPossibleOps = 0;

  const toolStats = tools.map(tool => {
    const allOps = getSubOperationsForTool(tool, allRegisteredTools, allMcpServers);
    const enabledOps = allOps.filter(op => isOperationEnabled(tool, op.id));
    totalEnabledOps += enabledOps.length;
    totalPossibleOps += allOps.length;

    return {
      tool,
      allOps,
      enabledOps,
      countEnabled: enabledOps.length,
      countTotal: allOps.length
    };
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-5xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden text-slate-200">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">
                  skills.md — Automated Agent Capabilities
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {totalEnabledOps} active {totalEnabledOps === 1 ? 'skill' : 'skills'}
                </span>
                {hasUnsavedEdits && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Unsaved Edits
                  </span>
                )}
                {isSavedNotice && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                    <Check className="w-3 h-3" /> Saved!
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Attached to <span className="text-slate-200 font-medium">{agent.name}</span> context at runtime based on active tool schemas.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Copy markdown to clipboard"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Download as skills.md file"
            >
              <Download className="w-3.5 h-3.5 text-indigo-400" />
              Download
            </button>

            {onSaveSkillsMd && (
              <button
                type="button"
                onClick={handleSave}
                disabled={!hasUnsavedEdits}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer ${
                  hasUnsavedEdits
                    ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                Save SKILLS.md
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors ml-1 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* View Tabs */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 bg-slate-950/40">
          <div className="flex gap-2 pt-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`px-3.5 py-2 text-xs font-medium rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'preview'
                  ? 'bg-slate-900 text-indigo-400 border-indigo-500 font-semibold'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Formatted Specification
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`px-3.5 py-2 text-xs font-medium rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'editor'
                  ? 'bg-slate-900 text-indigo-400 border-indigo-500 font-semibold'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit Markdown
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('raw')}
              className={`px-3.5 py-2 text-xs font-medium rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'raw'
                  ? 'bg-slate-900 text-indigo-400 border-indigo-500 font-semibold'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              Raw Markdown
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('breakdown')}
              className={`px-3.5 py-2 text-xs font-medium rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'breakdown'
                  ? 'bg-slate-900 text-indigo-400 border-indigo-500 font-semibold'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Granular Endpoints ({totalEnabledOps}/{totalPossibleOps})
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetToGenerated}
            className="px-2.5 py-1 text-xs text-slate-400 hover:text-indigo-300 hover:bg-indigo-950/40 rounded-md border border-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Reset to generated markdown from active tools"
          >
            <RefreshCw className="w-3 h-3" />
            Reset to Generated
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto max-h-[60vh] text-xs leading-relaxed">
          {activeTab === 'preview' && (
            <div className="space-y-4">
              <div className="p-4 bg-indigo-950/30 border border-indigo-500/20 rounded-xl flex items-start gap-3">
                <Sparkles className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <p className="text-xs text-indigo-200 font-sans leading-normal">
                  This specification is dynamically synthesized and injected into the agent&apos;s system prompt. It instructs the AI model on how and when to invoke each individual endpoint with the correct parameters.
                </p>
              </div>

              <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl font-mono text-slate-300 whitespace-pre-wrap select-all">
                {markdownContent}
              </div>
            </div>
          )}

          {activeTab === 'editor' && (
            <div className="space-y-3">
              <label className="text-xs text-slate-400 font-medium block">
                Directly customize the SKILLS.md documentation for {agent.name}:
              </label>
              <textarea
                value={markdownContent}
                onChange={(e) => {
                  setMarkdownContent(e.target.value);
                  setHasUnsavedEdits(true);
                }}
                rows={18}
                className="w-full p-4 bg-slate-950 border border-slate-700 rounded-xl font-mono text-xs text-slate-200 focus:outline-hidden focus:border-indigo-500 leading-relaxed resize-none"
                placeholder="# SKILLS.md specification..."
              />
            </div>
          )}

          {activeTab === 'raw' && (
            <pre className="p-4 bg-slate-950 border border-slate-800 rounded-xl font-mono text-xs text-slate-300 overflow-x-auto whitespace-pre-wrap select-all">
              {markdownContent}
            </pre>
          )}

          {activeTab === 'breakdown' && (
            <div className="space-y-4 font-sans">
              {tools.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-slate-800 rounded-xl bg-slate-950/40">
                  <AlertCircle className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                  <p className="text-sm text-slate-400 font-sans">No tools attached to this agent yet.</p>
                  <p className="text-xs text-slate-500 font-sans mt-1">Attach an Integration, MCP Server, Knowledge Base, Web Search, or Automation on the Canvas.</p>
                </div>
              ) : (
                toolStats.map((stat, idx) => (
                  <div key={stat.tool.id} className="border border-slate-800 bg-slate-950/50 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="p-1.5 rounded-lg bg-slate-800 text-indigo-400">
                          {stat.tool.type === 'kb' ? <Database className="w-4 h-4" /> :
                           stat.tool.type === 'custom_tool' ? <Wrench className="w-4 h-4" /> :
                           stat.tool.type === 'mcp_tool' ? <Server className="w-4 h-4" /> :
                           stat.tool.id.includes('calc') ? <Calculator className="w-4 h-4" /> :
                           <Globe className="w-4 h-4" />}
                        </div>
                        <div>
                          <span className="text-xs font-bold text-white">
                            {idx + 1}. {stat.tool.displayName || stat.tool.name}
                          </span>
                          <span className="text-[10px] text-slate-500 block">
                            ID: <code className="text-indigo-300">{stat.tool.name}</code>
                          </span>
                        </div>
                      </div>

                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        stat.countEnabled > 0 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                      }`}>
                        {stat.countEnabled} / {stat.countTotal} sub-tools enabled
                      </span>
                    </div>

                    <div className="p-4 space-y-3">
                      {stat.enabledOps.length === 0 ? (
                        <p className="text-xs text-rose-400/80 italic">All operations for this toolset are disabled. It will not be callable by the agent.</p>
                      ) : (
                        stat.enabledOps.map(op => (
                          <div key={op.id} className="p-3 bg-slate-900/60 rounded-lg border border-slate-800/80 space-y-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                <code className="text-xs text-indigo-300 font-bold font-mono">{op.name}</code>
                                <span className="text-xs text-slate-300 font-medium">({op.displayName})</span>
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-400">{op.description || 'No description provided.'}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between text-xs text-slate-500">
          <span>Target File: <code className="text-indigo-400 font-mono">SKILLS.md</code></span>
          <span>Injected directly into runtime system prompt for high-precision autonomous tool selection</span>
        </div>

      </div>
    </div>
  );
}
