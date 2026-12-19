import React, { useState } from 'react';
import { X, Copy, Check, Terminal, Globe, Code2, Layers } from 'lucide-react';
import { Automation } from '../../types';

interface WebhookSnippetModalProps {
  automation: Automation;
  isOpen: boolean;
  onClose: () => void;
}

export function WebhookSnippetModal({
  automation,
  isOpen,
  onClose
}: WebhookSnippetModalProps) {
  const [activeTab, setActiveTab] = useState<'curl' | 'js' | 'python' | 'mcp'>('curl');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const origin = window.location.origin;
  const webhookUrl = `${origin}/api/webhooks/automation/${automation.id}`;
  const apiUrl = `${origin}/api/automations/${automation.id}/execute`;
  const webhookSecret = automation.trigger?.config?.webhookSecret;

  const snippets = {
    curl: automation.trigger.type === 'webhook'
      ? `curl -X POST "${webhookUrl}" \\
  -H "Content-Type: application/json"${webhookSecret ? ` \\\n  -H "x-webhook-secret: ${webhookSecret}"` : ''} \\
  -d '{
    "query": "search parameter",
    "user_id": "123"
  }'`
      : `curl -X POST "${apiUrl}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -d '{
    "inputs": {
      "query": "search parameter"
    }
  }'`,
    js: automation.trigger.type === 'webhook'
      ? `const response = await fetch("${webhookUrl}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json"${webhookSecret ? `,\n    "x-webhook-secret": "${webhookSecret}"` : ''}
  },
  body: JSON.stringify({
    query: "search parameter"
  })
});

const result = await response.json();
console.log("Automation Result:", result.output);`
      : `const response = await fetch("${apiUrl}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": "Bearer YOUR_API_KEY"
  },
  body: JSON.stringify({
    inputs: {
      query: "search parameter"
    }
  })
});

const result = await response.json();
console.log("Automation Result:", result.output);`,
    python: automation.trigger.type === 'webhook'
      ? `import requests

url = "${webhookUrl}"
headers = {
    "Content-Type": "application/json"${webhookSecret ? `,\n    "x-webhook-secret": "${webhookSecret}"` : ''}
}
payload = {
    "query": "search parameter"
}

response = requests.post(url, json=payload, headers=headers)
print("Automation Result:", response.json())`
      : `import requests

url = "${apiUrl}"
headers = {
    "Content-Type": "application/json",
    "Authorization": "Bearer YOUR_API_KEY"
}
payload = {
    "inputs": {
        "query": "search parameter"
    }
}

response = requests.post(url, json=payload, headers=headers)
print("Automation Result:", response.json())`,
    mcp: `// Invoke via any connected MCP Client or AI Chat
{
  "name": "run_automation",
  "arguments": {
    "id": "${automation.id}",
    "inputs": {
      "query": "example search"
    }
  }
}`
  };

  const copyCode = () => {
    navigator.clipboard.writeText(snippets[activeTab]);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-cyan-50 border border-cyan-200 flex items-center justify-center text-cyan-600 shadow-xs">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">API & Webhook Trigger Code</h3>
              <p className="text-xs text-slate-500">{automation.name} • Deterministic endpoint</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Tabs */}
          <div className="flex items-center justify-between">
            <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
              <button
                onClick={() => setActiveTab('curl')}
                className={`px-3 py-1 rounded font-medium transition-all cursor-pointer ${
                  activeTab === 'curl' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                cURL
              </button>
              <button
                onClick={() => setActiveTab('js')}
                className={`px-3 py-1 rounded font-medium transition-all cursor-pointer ${
                  activeTab === 'js' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                JavaScript / Fetch
              </button>
              <button
                onClick={() => setActiveTab('python')}
                className={`px-3 py-1 rounded font-medium transition-all cursor-pointer ${
                  activeTab === 'python' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Python
              </button>
              <button
                onClick={() => setActiveTab('mcp')}
                className={`px-3 py-1 rounded font-medium transition-all cursor-pointer ${
                  activeTab === 'mcp' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                MCP Tool Call
              </button>
            </div>

            <button
              onClick={copyCode}
              className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Code'}</span>
            </button>
          </div>

          {/* Snippet display */}
          <pre className="bg-slate-900 border border-slate-800 rounded-xl p-4 font-mono text-xs text-cyan-300 overflow-x-auto max-h-80">
            {snippets[activeTab]}
          </pre>

          <p className="text-xs text-slate-500">
            Automations execute deterministically without consuming LLM inference tokens, with average latency under 200ms.
          </p>
        </div>
      </div>
    </div>
  );
}
