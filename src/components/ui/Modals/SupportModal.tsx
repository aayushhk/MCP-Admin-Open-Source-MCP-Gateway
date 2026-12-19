import React from 'react';
import { X, BookOpen, Database, KeyRound, ShieldCheck, Terminal } from 'lucide-react';

export function SupportModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[99999] animate-fade-in p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            <h3 className="font-semibold text-slate-900">Self-Hosting Help &amp; Resources</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-200 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer"
            aria-label="Close help modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs text-slate-600">
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-3">
            <Database className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-900">PostgreSQL Configuration</p>
              <p className="mt-0.5 leading-relaxed">
                Set <code className="bg-white px-1 py-0.5 rounded border border-slate-200">DATABASE_URL</code> in your <code className="bg-white px-1 py-0.5 rounded border border-slate-200">.env</code> file to persist tools, MCP servers, vault secrets, agents, automations, and logs.
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-3">
            <KeyRound className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-900">Connecting MCP Clients</p>
              <p className="mt-0.5 leading-relaxed">
                Generate an API key or OAuth 2.1 client in <strong>Settings &rarr; API Keys &amp; OAuth</strong>, then point ChatGPT, Claude Desktop, or custom clients to your <code className="bg-white px-1 py-0.5 rounded border border-slate-200">/mcp</code> endpoint.
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-3">
            <Terminal className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-900">AI Providers &amp; Telegram Alerts</p>
              <p className="mt-0.5 leading-relaxed">
                Store OpenAI or Anthropic API keys in the <strong>Vault</strong> (or set <code className="bg-white px-1 py-0.5 rounded border border-slate-200">OPENAI_API_KEY</code> / <code className="bg-white px-1 py-0.5 rounded border border-slate-200">ANTHROPIC_API_KEY</code>). Set <code className="bg-white px-1 py-0.5 rounded border border-slate-200">TELEGRAM_BOT_TOKEN</code> for real-time approval notifications.
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 flex items-start gap-3 text-amber-900">
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Self-Hosted Security Note</p>
              <p className="mt-0.5 leading-relaxed">
                This open-source edition opens directly into your workspace with no login screen. Bind to localhost, a private VPN, or an authenticated reverse proxy when deploying outside a local machine.
              </p>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
