import React, { useState } from 'react';
import { 
  X, ChevronRight, ChevronLeft, Wrench, Globe, 
  Database, Zap, Server, ShieldCheck, CheckCircle, 
  MessageCircle, Activity, ScrollText, BrainCircuit,
  ArrowRight, KeyRound, Bot, Network, Search
} from 'lucide-react';

interface TutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function TutorialModal({ isOpen, onClose }: TutorialModalProps) {
  const [page, setPage] = useState(0);
  
  if (!isOpen) return null;

  const slides = [
    {
      title: "Autonomous AI Agents",
      content: (
        <div className="flex flex-col items-center gap-6 w-full p-4">
          <div className="flex items-center gap-6 mt-4">
            <div className="w-16 h-16 rounded-full bg-slate-900 flex items-center justify-center border-4 border-slate-100 shadow-md">
              <Bot className="w-8 h-8 text-white" />
            </div>
            <div className="flex flex-col gap-1">
              <div className="h-1 w-12 bg-indigo-200 rounded animate-pulse"></div>
              <div className="h-1 w-12 bg-indigo-200 rounded animate-pulse delay-75"></div>
              <div className="h-1 w-12 bg-indigo-200 rounded animate-pulse delay-150"></div>
            </div>
            <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-xl shadow-sm">
              <div className="flex items-center gap-2 text-indigo-700 font-bold mb-2 text-sm">
                <BrainCircuit className="w-4 h-4" /> Live AI Agent
              </div>
              <div className="text-[10px] text-indigo-600 font-mono">Build, test, and embed fully autonomous agents equipped with custom tool capabilities.</div>
            </div>
          </div>
          <p className="text-center text-slate-500 max-w-sm font-medium">Create and deploy fully autonomous AI agents. Grant them sandboxed access to APIs, search, knowledge bases, and automations.</p>
        </div>
      )
    },
    {
      title: "Organization Accounts & Team Workspaces",
      content: (
        <div className="flex flex-col items-center gap-8 w-full p-4">
          <div className="flex items-center gap-8 mt-8 flex-wrap justify-center max-w-lg">
            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-xl bg-blue-50 flex items-center justify-center border border-blue-200">
                <Network className="w-6 h-6 text-blue-600" />
              </div>
              <span className="text-xs font-bold text-slate-600">Multi-User Org</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-xl bg-purple-50 flex items-center justify-center border border-purple-200">
                <ShieldCheck className="w-6 h-6 text-purple-600" />
              </div>
              <span className="text-xs font-bold text-slate-600">Permissions</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-xl bg-rose-50 flex items-center justify-center border border-rose-200">
                <Server className="w-6 h-6 text-rose-600" />
              </div>
              <span className="text-xs font-bold text-slate-600">Unified Billing</span>
            </div>
          </div>
          <p className="text-center text-slate-500 max-w-sm mt-4 font-medium">Upgrade to an Organization account to collaborate, manage fine-grained user access controls, and consolidate team billing in a unified workspace.</p>
        </div>
      )
    },
    {
      title: "Secure API Key Sharing",
      content: (
        <div className="flex flex-col items-center gap-6 w-full p-4">
          <div className="relative w-full max-w-md h-40 bg-slate-900 rounded-2xl border border-slate-800 shadow-inner flex items-center justify-center overflow-hidden mt-2">
            <div className="absolute inset-0 bg-emerald-500/5 bg-[linear-gradient(to_right,#000000_1px,transparent_1px),linear-gradient(to_bottom,#000000_1px,transparent_1px)] bg-[size:14px_14px]"></div>
            <div className="flex items-center gap-4 z-10">
              <div className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg flex items-center gap-2 text-slate-300 text-xs font-mono">
                <KeyRound className="w-4 h-4 text-emerald-400" />
                Shared Keys
              </div>
              <ArrowRight className="w-5 h-5 text-slate-500" />
              <div className="px-4 py-2 bg-emerald-950 border border-emerald-800 rounded-lg flex items-center gap-2 text-emerald-400 text-xs font-mono font-bold">
                Team Access Injected
              </div>
            </div>
          </div>
          <p className="text-center text-slate-500 max-w-sm font-medium">Securely share database credentials, API secrets, and OAuth clients with team members without exposing raw tokens or leaking keys to models.</p>
        </div>
      )
    },
    {
      title: "Extensive Tool Integrations",
      content: (
        <div className="flex flex-col items-center gap-8 w-full p-4">
          <div className="flex items-center gap-8 mt-8 flex-wrap justify-center max-w-lg">
            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-xl bg-blue-50 flex items-center justify-center border border-blue-200">
                <Globe className="w-6 h-6 text-blue-600" />
              </div>
              <span className="text-xs font-bold text-slate-600">REST API</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-xl bg-purple-50 flex items-center justify-center border border-purple-200">
                <Database className="w-6 h-6 text-purple-600" />
              </div>
              <span className="text-xs font-bold text-slate-600">PostgreSQL</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-xl bg-emerald-50 flex items-center justify-center border border-emerald-200">
                <Network className="w-6 h-6 text-emerald-600" />
              </div>
              <span className="text-xs font-bold text-slate-600">Webhooks</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-xl bg-rose-50 flex items-center justify-center border border-rose-200">
                <Zap className="w-6 h-6 text-rose-600" />
              </div>
              <span className="text-xs font-bold text-slate-600">Apps</span>
            </div>
          </div>
          <p className="text-center text-slate-500 max-w-sm mt-4 font-medium">Connect any data source or API. We support REST APIs, SQL databases, incoming webhooks, and 100+ Activepieces apps.</p>
        </div>
      )
    },
    {
      title: "Native Intelligence",
      content: (
        <div className="flex flex-col items-center gap-8 w-full p-4">
          <div className="flex items-center gap-6 mt-8">
            <div className="flex flex-col items-center gap-3">
              <div className="w-16 h-16 bg-indigo-100 rounded-2xl flex items-center justify-center border border-indigo-200 shadow-sm">
                <Database className="w-8 h-8 text-indigo-600" />
              </div>
              <span className="text-sm font-bold text-slate-700">Native KB</span>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-300" />
            <div className="flex flex-col items-center gap-3">
              <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center border border-blue-200 shadow-sm">
                <Search className="w-8 h-8 text-blue-600" />
              </div>
              <span className="text-sm font-bold text-slate-700">Deep Web Search</span>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-300" />
            <div className="flex flex-col items-center gap-3">
              <div className="w-16 h-16 bg-amber-100 rounded-2xl flex items-center justify-center border border-amber-200 shadow-sm">
                <Zap className="w-8 h-8 text-amber-600" />
              </div>
              <span className="text-sm font-bold text-slate-700">Automations</span>
            </div>
          </div>
          <p className="text-center text-slate-500 max-w-sm mt-4 font-medium">Empower your tools with built-in RAG Knowledge Bases, real-time deep web search, and background automations.</p>
        </div>
      )
    },
    {
      title: "Unified MCP Endpoint",
      content: (
        <div className="flex flex-col items-center gap-8 w-full p-4">
          <div className="relative flex items-center justify-center mt-6 h-40 w-full max-w-md">
            <div className="absolute left-0 top-0 flex flex-col gap-2">
              <div className="px-3 py-1.5 bg-slate-100 rounded-lg text-xs font-bold text-slate-600 flex items-center gap-2"><Wrench className="w-3 h-3"/> Tools</div>
              <div className="px-3 py-1.5 bg-slate-100 rounded-lg text-xs font-bold text-slate-600 flex items-center gap-2"><Database className="w-3 h-3"/> Knowledge Base</div>
              <div className="px-3 py-1.5 bg-slate-100 rounded-lg text-xs font-bold text-slate-600 flex items-center gap-2"><Search className="w-3 h-3"/> Web Search</div>
            </div>
            <ArrowRight className="w-6 h-6 text-slate-300 absolute left-36 top-1/2 -translate-y-1/2" />
            <div className="w-28 h-28 bg-gradient-to-br from-indigo-600 to-purple-600 rounded-2xl flex flex-col items-center justify-center shadow-xl relative z-10 border-4 border-white ml-24">
              <Server className="w-10 h-10 text-white mb-1" />
              <span className="text-[10px] font-black text-white tracking-wider">UNIFIED MCP</span>
            </div>
          </div>
          <p className="text-center text-slate-500 max-w-sm mt-4 font-medium">Expose all your tools, knowledge bases, and web search capabilities instantly through a single, unified Model Context Protocol endpoint.</p>
        </div>
      )
    },
    {
      title: "Agentic Automations",
      content: (
        <div className="flex flex-col items-center gap-6 w-full p-4">
          <div className="flex items-center gap-6 mt-4">
            <div className="w-16 h-16 rounded-full bg-slate-900 flex items-center justify-center border-4 border-slate-100 shadow-md">
              <Bot className="w-8 h-8 text-white" />
            </div>
            <div className="flex flex-col gap-1">
              <div className="h-1 w-12 bg-indigo-200 rounded animate-pulse"></div>
              <div className="h-1 w-12 bg-indigo-200 rounded animate-pulse delay-75"></div>
              <div className="h-1 w-12 bg-indigo-200 rounded animate-pulse delay-150"></div>
            </div>
            <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-xl shadow-sm">
              <div className="flex items-center gap-2 text-indigo-700 font-bold mb-2 text-sm">
                <Zap className="w-4 h-4" /> Save as Automation
              </div>
              <div className="text-[10px] text-indigo-600 font-mono">1. Fetch Data<br/>2. Analyze<br/>3. Send Report</div>
            </div>
          </div>
          <p className="text-center text-slate-500 max-w-sm font-medium">Allow AI agents like Claude to save repetitive manual tool workflows as background automations, triggering themselves automatically.</p>
        </div>
      )
    },
    {
      title: "Human-in-the-Loop",
      content: (
        <div className="flex flex-col items-center gap-8 w-full p-4">
          <div className="flex items-center justify-center gap-4 mt-6 bg-slate-50 p-6 rounded-2xl border border-slate-200">
            <div className="flex flex-col items-center gap-2">
              <div className="w-12 h-12 bg-rose-100 rounded-full flex items-center justify-center text-rose-600 border border-rose-200 shadow-sm">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <span className="text-[10px] font-bold text-slate-600">Approval Rule</span>
            </div>
            <div className="flex flex-col items-center animate-pulse">
              <span className="text-[10px] font-bold text-amber-600 mb-1">Paused for Review</span>
              <ArrowRight className="w-5 h-5 text-amber-300" />
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="w-12 h-12 bg-[#0088cc]/10 rounded-full flex items-center justify-center text-[#0088cc] border border-[#0088cc]/20 shadow-sm">
                <MessageCircle className="w-6 h-6" />
              </div>
              <span className="text-[10px] font-bold text-slate-600">Telegram Alert</span>
            </div>
          </div>
          <p className="text-center text-slate-500 max-w-sm font-medium">Enforce granular approval rules. Intercept high-risk tool executions and approve them directly from Telegram.</p>
        </div>
      )
    },
    {
      title: "Zero-Leak Security Vault",
      content: (
        <div className="flex flex-col items-center gap-6 w-full p-4">
          <div className="relative w-full max-w-md h-40 bg-slate-900 rounded-2xl border border-slate-800 shadow-inner flex items-center justify-center overflow-hidden mt-2">
            <div className="absolute inset-0 bg-emerald-500/5 bg-[linear-gradient(to_right,#000000_1px,transparent_1px),linear-gradient(to_bottom,#000000_1px,transparent_1px)] bg-[size:14px_14px] [mask-image:radial-gradient(ellipse_50%_50%_at_50%_50%,#000_60%,transparent_100%)]"></div>
            
            <div className="flex items-center gap-4 z-10">
              <div className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg flex items-center gap-2 text-slate-300 text-xs font-mono">
                <KeyRound className="w-4 h-4 text-emerald-400" />
                "stripe_api"
              </div>
              <ArrowRight className="w-5 h-5 text-slate-500" />
              <div className="px-4 py-2 bg-emerald-950 border border-emerald-800 rounded-lg flex items-center gap-2 text-emerald-400 text-xs font-mono font-bold">
                Proxy Injected
              </div>
            </div>
          </div>
          <p className="text-center text-slate-500 max-w-sm font-medium">Your API keys are stored in an isolated vault. The proxy injects them dynamically at runtime—so tokens are never leaked to LLMs.</p>
        </div>
      )
    }
  ];

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[99999] flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col relative border border-slate-200/50">
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors z-10"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-8 pb-4 flex-1">
          <div className="mb-2">
            <h2 className="text-2xl font-black text-slate-800 tracking-tight text-center">
              {slides[page].title}
            </h2>
          </div>
          
          <div className="min-h-[300px] flex items-center justify-center">
            {slides[page].content}
          </div>
        </div>

        <div className="p-6 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <div className="flex gap-2">
            {slides.map((_, i) => (
              <div 
                key={i} 
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === page ? 'w-8 bg-indigo-600' : 'w-2 bg-slate-200'
                }`}
              />
            ))}
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => setPage(Math.max(0, page - 1))}
              disabled={page === 0}
              className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-200 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={() => {
                if (page === slides.length - 1) {
                  onClose();
                } else {
                  setPage(Math.min(slides.length - 1, page + 1));
                }
              }}
              className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md hover:shadow-lg transition-all active:scale-95"
            >
              {page === slides.length - 1 ? 'Get Started' : 'Next'}
              {page !== slides.length - 1 && <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

