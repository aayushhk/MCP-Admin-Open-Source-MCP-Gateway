import React, { useState, useEffect } from 'react';
import { 
  X, Play, RotateCcw, CheckCircle2, AlertTriangle, 
  Clock, Terminal, Send, Code2, Server, ChevronDown, Check, Copy
} from 'lucide-react';

interface McpTestDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  server: any;
  apiKeyHash?: string;
  toolsList: any[];
}

export function McpTestDrawer({
  isOpen,
  onClose,
  server,
  apiKeyHash,
  toolsList
}: McpTestDrawerProps) {
  const [method, setMethod] = useState<'initialize' | 'tools/list' | 'tools/call' | 'resources/list' | 'prompts/list' | 'custom'>('tools/list');
  const [selectedToolName, setSelectedToolName] = useState<string>('');
  const [callParams, setCallParams] = useState<string>('{}');
  const [customPayload, setCustomPayload] = useState<string>('{\n  "jsonrpc": "2.0",\n  "id": 1,\n  "method": "tools/list",\n  "params": {}\n}');
  
  const [isRunning, setIsRunning] = useState(false);
  const [response, setResponse] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  // Set default tool
  useEffect(() => {
    if (server?.tools && server.tools.length > 0 && !selectedToolName) {
      setSelectedToolName(server.tools[0]);
    }
  }, [server]);

  if (!isOpen || !server) return null;

  const handleRun = async () => {
    setIsRunning(true);
    setError(null);
    setResponse(null);
    setLatencyMs(null);

    const startTime = performance.now();

    if (!server?.id) {
      setError('Please save the MCP server bundle before executing live test requests.');
      setIsRunning(false);
      return;
    }

    try {
      let body: any;

      if (method === 'custom') {
        body = JSON.parse(customPayload);
      } else if (method === 'tools/call') {
        let parsedParams = {};
        try {
          parsedParams = JSON.parse(callParams);
        } catch {
          parsedParams = {};
        }
        body = {
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: {
            name: selectedToolName,
            arguments: parsedParams
          }
        };
      } else {
        body = {
          jsonrpc: '2.0',
          id: Date.now(),
          method: method,
          params: {}
        };
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`,
        'x-is-test': 'true'
      };
      if (apiKeyHash) {
        headers['x-api-key'] = apiKeyHash;
      }

      const res = await fetch(`/api/mcp/${server.id}/http`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });

      const endTime = performance.now();
      setLatencyMs(Math.round(endTime - startTime));

      const data = await res.json();
      setResponse(data);
    } catch (err: any) {
      const endTime = performance.now();
      setLatencyMs(Math.round(endTime - startTime));
      setError(err.message || 'Failed to execute JSON-RPC request');
    } finally {
      setIsRunning(false);
    }
  };

  const copyResponse = () => {
    if (!response) return;
    navigator.clipboard.writeText(JSON.stringify(response, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-xl bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Play className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-100 flex items-center gap-2">
              <span>MCP Live Inspector &amp; Tester</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                {server.name}
              </span>
            </h3>
            <p className="text-[11px] text-slate-400">Execute JSON-RPC 2.0 requests directly against the streamable HTTP endpoint.</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Control Area */}
      <div className="p-4 border-b border-slate-800/80 bg-slate-900/40 space-y-3 shrink-0">
        <div className="flex items-center gap-2">
          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Method:</label>
          <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
            {(['tools/list', 'initialize', 'tools/call', 'resources/list', 'custom'] as const).map(m => (
              <button
                key={m}
                onClick={() => setMethod(m)}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  method === m
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {method === 'tools/call' && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-bold text-slate-400">Target Tool:</label>
              <select
                value={selectedToolName}
                onChange={(e) => setSelectedToolName(e.target.value)}
                className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {server.tools?.map((tName: string) => (
                  <option key={tName} value={tName}>{tName}</option>
                ))}
                {server.config?.selectedSystemTools?.map((tName: string) => (
                  <option key={tName} value={tName}>✨ [System] {tName}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">Arguments (JSON):</label>
              <textarea
                value={callParams}
                onChange={(e) => setCallParams(e.target.value)}
                placeholder='{ "query": "hello world" }'
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 min-h-[60px]"
              />
            </div>
          </div>
        )}

        {method === 'custom' && (
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-400">Raw JSON-RPC Body:</label>
            <textarea
              value={customPayload}
              onChange={(e) => setCustomPayload(e.target.value)}
              className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 min-h-[90px]"
            />
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-3 text-xs text-slate-400">
            {latencyMs !== null && (
              <span className="flex items-center gap-1 font-mono text-emerald-400 font-semibold">
                <Clock className="w-3.5 h-3.5" />
                {latencyMs}ms
              </span>
            )}
          </div>
          <button
            onClick={handleRun}
            disabled={isRunning}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-2 shadow-md transition-colors cursor-pointer"
          >
            {isRunning ? (
              <RotateCcw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>{isRunning ? 'Executing...' : 'Send Request'}</span>
          </button>
        </div>
      </div>

      {/* Response Viewport */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-950/40">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5 text-slate-500" />
            JSON-RPC Response Payload
          </span>
          {response && (
            <button
              onClick={copyResponse}
              className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          )}
        </div>

        {error ? (
          <div className="p-3.5 bg-rose-950/30 border border-rose-800/60 rounded-xl text-xs text-rose-300 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Request Failed</div>
              <div className="text-[11px] text-rose-400 mt-0.5">{error}</div>
            </div>
          </div>
        ) : response ? (
          <pre className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-emerald-300/90 overflow-x-auto whitespace-pre-wrap leading-relaxed">
            {JSON.stringify(response, null, 2)}
          </pre>
        ) : (
          <div className="py-20 text-center text-slate-600 text-xs font-mono">
            Click "Send Request" to test this MCP server method in real-time.
          </div>
        )}
      </div>
    </div>
  );
}
