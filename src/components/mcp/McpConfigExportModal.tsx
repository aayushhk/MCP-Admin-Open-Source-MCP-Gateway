import React, { useState } from 'react';
import { X, Copy, Check, Terminal, ExternalLink, Code2, Shield, Layers, Server } from 'lucide-react';

interface McpConfigExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  server: any;
  apiKeyHash?: string;
}

export function McpConfigExportModal({
  isOpen,
  onClose,
  server,
  apiKeyHash
}: McpConfigExportModalProps) {
  const [activeTab, setActiveTab] = useState<'claude' | 'cursor' | 'windsurf' | 'curl'>('claude');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen || !server) return null;

  const serverId = server.id || 'server_id';
  const serverName = server.name || 'AI Studio MCP Server';
  const slug = serverName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const baseUrl = window.location.origin;
  const sseUrl = `${baseUrl}/api/mcp/${serverId}/sse`;
  const httpUrl = `${baseUrl}/api/mcp/${serverId}/http`;
  const keyToUse = apiKeyHash || '<YOUR_API_KEY>';

  const claudeDesktopConfig = {
    mcpServers: {
      [slug]: {
        command: "npx",
        args: [
          "-y",
          "mcp-remote-client",
          "--url",
          sseUrl,
          "--header",
          `x-api-key: ${keyToUse}`
        ]
      }
    }
  };

  const cursorMcpConfig = {
    mcpServers: {
      [slug]: {
        url: sseUrl,
        headers: {
          "x-api-key": keyToUse
        }
      }
    }
  };

  const windsurfMcpConfig = {
    mcpServers: {
      [slug]: {
        serverUrl: sseUrl,
        headers: {
          "x-api-key": keyToUse
        }
      }
    }
  };

  const curlHttpSnippet = `curl -X POST "${httpUrl}" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${keyToUse}" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/list",
    "params": {}
  }'`;

  const curlSseSnippet = `curl -N "${sseUrl}" \\
  -H "Accept: text/event-stream" \\
  -H "x-api-key: ${keyToUse}"`;

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div 
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <span>Client Connection Configs</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-mono font-medium">
                  {server.name}
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Connect Claude Desktop, Cursor, Windsurf, or custom HTTP clients to this MCP bundle.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Client Tabs */}
        <div className="px-5 pt-4 pb-2 border-b border-slate-800/80 bg-slate-900/60 flex items-center gap-2 overflow-x-auto text-xs shrink-0">
          {[
            { id: 'claude', label: 'Claude Desktop' },
            { id: 'cursor', label: 'Cursor IDE' },
            { id: 'windsurf', label: 'Windsurf' },
            { id: 'curl', label: 'cURL / CLI' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-xl font-bold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {activeTab === 'claude' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-300 leading-relaxed">
                Add this block to your <code className="px-1.5 py-0.5 bg-slate-950 rounded text-purple-300 font-mono">claude_desktop_config.json</code> file:
              </div>
              <div className="relative group">
                <pre className="p-4 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-200 overflow-x-auto">
                  {JSON.stringify(claudeDesktopConfig, null, 2)}
                </pre>
                <button
                  onClick={() => copyToClipboard(JSON.stringify(claudeDesktopConfig, null, 2), 'claude')}
                  className="absolute right-3 top-3 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedKey === 'claude' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'claude' ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'cursor' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-300 leading-relaxed">
                Add to your Cursor settings (<code className="px-1.5 py-0.5 bg-slate-950 rounded text-purple-300 font-mono">Features &gt; MCP Servers</code>):
              </div>
              <div className="relative group">
                <pre className="p-4 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-200 overflow-x-auto">
                  {JSON.stringify(cursorMcpConfig, null, 2)}
                </pre>
                <button
                  onClick={() => copyToClipboard(JSON.stringify(cursorMcpConfig, null, 2), 'cursor')}
                  className="absolute right-3 top-3 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedKey === 'cursor' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'cursor' ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'windsurf' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-300 leading-relaxed">
                Add to your Windsurf MCP configuration (<code className="px-1.5 py-0.5 bg-slate-950 rounded text-purple-300 font-mono">~/.codeium/windsurf/mcp_config.json</code>):
              </div>
              <div className="relative group">
                <pre className="p-4 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-200 overflow-x-auto">
                  {JSON.stringify(windsurfMcpConfig, null, 2)}
                </pre>
                <button
                  onClick={() => copyToClipboard(JSON.stringify(windsurfMcpConfig, null, 2), 'windsurf')}
                  className="absolute right-3 top-3 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedKey === 'windsurf' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'windsurf' ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'curl' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-300">1. Streamable HTTP JSON-RPC Request</div>
                <div className="relative group">
                  <pre className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-200 overflow-x-auto">
                    {curlHttpSnippet}
                  </pre>
                  <button
                    onClick={() => copyToClipboard(curlHttpSnippet, 'curl-http')}
                    className="absolute right-3 top-3 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedKey === 'curl-http' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'curl-http' ? 'Copied' : 'Copy cURL'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-300">2. Real-Time SSE Stream Endpoint</div>
                <div className="relative group">
                  <pre className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-200 overflow-x-auto">
                    {curlSseSnippet}
                  </pre>
                  <button
                    onClick={() => copyToClipboard(curlSseSnippet, 'curl-sse')}
                    className="absolute right-3 top-3 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedKey === 'curl-sse' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'curl-sse' ? 'Copied' : 'Copy SSE'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
