import React, { useState } from 'react';
import { 
  Bot, Plus, Search, Sparkles, MessageSquare, Server, 
  Cpu, Wrench, Database, Trash2, Edit3, Play, Code2, 
  ExternalLink, Layers, ArrowRight, Shield
} from 'lucide-react';
import { AiAgent } from '../../types';
import { PageHeader } from '../layout/PageHeader';

interface AgentListViewProps {
  agents: AiAgent[];
  onSelectAgent: (agent: AiAgent) => void;
  onCreateAgent: (agentData: Partial<AiAgent>) => Promise<void>;
  onDeleteAgent: (agentId: string) => Promise<void>;
  onNavigateView: (view: 'tools' | 'knowledge-bases' | 'mcp' | 'vault') => void;
}

export function AgentListView({
  agents,
  onSelectAgent,
  onCreateAgent,
  onDeleteAgent,
  onNavigateView
}: AgentListViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreatingModalOpen, setIsCreatingModalOpen] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentDesc, setNewAgentDesc] = useState('');
  const [newAgentTrigger, setNewAgentTrigger] = useState<'chat' | 'mcp_server'>('chat');
  const [selectedTemplate, setSelectedTemplate] = useState<string>('blank');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const templates = [
    {
      id: 'blank',
      title: 'Blank Agent',
      desc: 'Start from scratch with a custom system prompt and tools.',
      systemPrompt: 'You are an intelligent autonomous assistant. Answer user inquiries and invoke connected tools when necessary.',
      tools: []
    },
    {
      id: 'support',
      title: 'Customer Support Agent',
      desc: 'Grounds responses in documentation and guides users politely.',
      systemPrompt: 'You are a warm, helpful Customer Support Agent. Answer questions accurately based on company documents and knowledge base articles. If unsure, clarify with the user.',
      tools: [
        {
          id: 'prebuilt_web_search',
          type: 'prebuilt' as const,
          name: 'web_search',
          displayName: 'Web Search',
          description: 'Search public information'
        }
      ]
    },
    {
      id: 'researcher',
      title: 'Research & Fact Checker',
      desc: 'Multi-step investigator that searches the web and verifies data.',
      systemPrompt: 'You are a deep-dive Research Assistant. Conduct rigorous analysis, search for current facts, verify claims, and present organized summaries with sources.',
      tools: [
        {
          id: 'prebuilt_web_search',
          type: 'prebuilt' as const,
          name: 'web_search',
          displayName: 'Web Search',
          description: 'Search public information'
        },
        {
          id: 'prebuilt_calculator',
          type: 'prebuilt' as const,
          name: 'calculator',
          displayName: 'Math Calculator',
          description: 'Execute mathematical calculations'
        }
      ]
    }
  ];

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgentName.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const tmpl = templates.find((t) => t.id === selectedTemplate) || templates[0];
      await onCreateAgent({
        name: newAgentName.trim(),
        description: newAgentDesc.trim() || tmpl.desc,
        triggerType: newAgentTrigger,
        systemPrompt: tmpl.systemPrompt,
        tools: tmpl.tools,
        modelConfig: {
          provider: 'openai',
          modelName: 'gpt-4o-mini',
          temperature: 0.4
        },
        memoryConfig: {
          type: 'window_buffer',
          maxTurns: 8
        }
      });
      setIsCreatingModalOpen(false);
      setNewAgentName('');
      setNewAgentDesc('');
    } catch (err) {
      console.error('Failed to create agent:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredAgents = agents.filter((ag) =>
    (ag.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (ag.description || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="w-full h-full flex-1 flex flex-col overflow-y-auto px-6 sm:px-8 py-6">
      {/* View Header */}
      <PageHeader
        title="AI Agents Studio"
        description="Build autonomous multi-step AI agents powered by your Tools, Knowledge Bases, and MCP Servers."
        badge={`${agents.length} Agents`}
        actions={
          <button
            onClick={() => setIsCreatingModalOpen(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Build New Agent
          </button>
        }
      />

      {/* Search & Stats Bar */}
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="relative flex-1 max-w-lg">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search agents by name or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 shadow-2xs"
          />
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="font-medium text-slate-700">{agents.length}</span> Total Agents
        </div>
      </div>

      {/* Agents Grid */}
      {filteredAgents.length === 0 ? (
        <div className="text-center py-16 px-6 bg-slate-50/50 border border-dashed border-slate-200 rounded-2xl">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3.5 shadow-xs">
            <Bot className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            {searchQuery ? 'No matching agents found' : 'No AI Agents Built Yet'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mb-6 leading-relaxed">
            Create an agent to combine your saved Knowledge Bases, Webhook API tools, and custom foundation models into an autonomous problem-solver.
          </p>
          <button
            onClick={() => setIsCreatingModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create First Agent
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-5">
          {filteredAgents.map((agent) => {
            const toolCount = (agent.tools || []).length;
            const isChat = agent.triggerType === 'chat';

            return (
              <div
                key={agent.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 hover:border-indigo-300 hover:shadow-md transition-all flex flex-col justify-between group"
              >
                <div>
                  {/* Top Bar: Trigger Badge & Actions */}
                  <div className="flex items-center justify-between mb-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium ${
                      isChat
                        ? 'bg-indigo-50 text-indigo-700 border border-indigo-100'
                        : 'bg-violet-50 text-violet-700 border border-violet-100'
                    }`}>
                      {isChat ? (
                        <>
                          <MessageSquare className="w-3 h-3" />
                          Chat Widget
                        </>
                      ) : (
                        <>
                          <Server className="w-3 h-3" />
                          MCP: {agent.mcpTriggerConfig?.targetMcpServerName || 'Exposed'}
                        </>
                      )}
                    </span>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Delete agent "${agent.name}"?`)) {
                          onDeleteAgent(agent.id);
                        }
                      }}
                      className="text-slate-400 hover:text-rose-500 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer opacity-0 group-hover:opacity-100"
                      title="Delete Agent"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Title & Description */}
                  <h3 className="text-sm font-semibold text-slate-900 mb-1 group-hover:text-indigo-600 transition-colors">
                    {agent.name}
                  </h3>
                  <p className="text-xs text-slate-500 line-clamp-2 mb-4 leading-relaxed">
                    {agent.description || 'Autonomous agent ready for multi-step reasoning and tool execution.'}
                  </p>

                  {/* Spec Badges */}
                  <div className="flex flex-wrap gap-2 mb-5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-mono">
                      <Cpu className="w-3 h-3 text-slate-500" />
                      {agent.modelConfig?.modelName || 'gpt-4o-mini'}
                    </span>

                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-mono">
                      <Wrench className="w-3 h-3 text-slate-500" />
                      {toolCount} {toolCount === 1 ? 'tool' : 'tools'}
                    </span>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => onSelectAgent(agent)}
                    className="flex-1 py-1.5 px-3 bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Open Canvas
                  </button>

                  {isChat && (
                    <a
                      href={`/agents/${agent.id}/chat`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                      title="Open Standalone Chat"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Creation Modal */}
      {isCreatingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl w-full max-w-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-600" />
                  Create Autonomous AI Agent
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure the primary trigger and starting persona for your agent.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Agent Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sales Support Intelligence Agent"
                  value={newAgentName}
                  onChange={(e) => setNewAgentName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Short Description
                </label>
                <input
                  type="text"
                  placeholder="What does this agent do?"
                  value={newAgentDesc}
                  onChange={(e) => setNewAgentDesc(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              {/* Primary Trigger Selection */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Primary Entry Trigger Point *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div
                    onClick={() => setNewAgentTrigger('chat')}
                    className={`p-3 rounded-xl border transition-all cursor-pointer ${
                      newAgentTrigger === 'chat'
                        ? 'border-indigo-600 bg-indigo-50/60 shadow-2xs'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <MessageSquare className="w-4 h-4 text-indigo-600" />
                      <span className="text-xs font-semibold text-slate-900">Chat Interface</span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-tight">
                      Embeddable widget for websites & apps.
                    </p>
                  </div>

                  <div
                    onClick={() => setNewAgentTrigger('mcp_server')}
                    className={`p-3 rounded-xl border transition-all cursor-pointer ${
                      newAgentTrigger === 'mcp_server'
                        ? 'border-violet-600 bg-violet-50/60 shadow-2xs'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Server className="w-4 h-4 text-violet-600" />
                      <span className="text-xs font-semibold text-slate-900">MCP Server</span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-tight">
                      Exposes an ask_agent tool on your chosen MCP server.
                    </p>
                  </div>
                </div>
              </div>

              {/* Template Selection */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Starter Template
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {templates.map((tmpl) => (
                    <div
                      key={tmpl.id}
                      onClick={() => setSelectedTemplate(tmpl.id)}
                      className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer ${
                        selectedTemplate === tmpl.id
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-900 font-semibold'
                          : 'border-slate-200 hover:border-slate-300 text-slate-700'
                      }`}
                    >
                      <span className="text-xs block">{tmpl.title}</span>
                      <span className="text-[10px] text-slate-500 font-normal">
                        {tmpl.tools.length} starter tools
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingModalOpen(false)}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-medium rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newAgentName.trim() || isSubmitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {isSubmitting ? 'Creating Agent...' : 'Create & Open Canvas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
