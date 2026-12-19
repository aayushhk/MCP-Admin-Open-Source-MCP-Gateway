import React, { useState, useRef, useEffect } from 'react';
import { 
  X, Send, RefreshCw, Bot, User, Wrench, Database, 
  Server, Globe, ChevronDown, ChevronRight, CheckCircle2, 
  AlertCircle, Trash2, Sparkles, Terminal, Copy, Check
} from 'lucide-react';
import { AiAgent, AgentChatMessage } from '../../types';
import { MarkdownMessage } from '../common/MarkdownMessage';
import { MediaViewer } from '../common/MediaViewer';

interface AgentTestDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  agent: AiAgent;
}

export function AgentTestDrawer({
  isOpen,
  onClose,
  agent
}: AgentTestDrawerProps) {
  const [messages, setMessages] = useState<AgentChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string>('test_sess_' + Math.random().toString(36).substring(2, 8));
  const [expandedToolIndex, setExpandedToolIndex] = useState<number | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const handleCopyMessage = (msgId: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMsgId(msgId);
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      // Add initial greeting
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          content: `Hello! I am **${agent.name}**. I have access to ${agent.tools?.length || 0} tools. Ask me anything to test my reasoning and tool invocation!`,
          timestamp: new Date().toISOString()
        }
      ]);
    }
  }, [isOpen, agent.name, agent.tools?.length]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  if (!isOpen) return null;

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputValue.trim() || isLoading) return;

    const userText = inputValue.trim();
    const newMsg: AgentChatMessage = {
      id: 'usr_' + Date.now(),
      role: 'user',
      content: userText,
      timestamp: new Date().toISOString()
    };

    setMessages((prev) => [...prev, newMsg]);
    setInputValue('');
    setIsLoading(true);

    try {
      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
      const res = await fetch(`/api/agents/${agent.id}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          message: userText,
          sessionId
        })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Execution failed');
      }

      const data = await res.json();
      const assistantMsg: AgentChatMessage = {
        id: 'ast_' + Date.now(),
        role: 'assistant',
        content: data.response || 'No response returned.',
        timestamp: new Date().toISOString(),
        toolCalls: data.toolCalls
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: 'err_' + Date.now(),
          role: 'assistant',
          content: `⚠️ Error executing agent: ${err.message}`,
          timestamp: new Date().toISOString()
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetSession = () => {
    setSessionId('test_sess_' + Math.random().toString(36).substring(2, 8));
    setMessages([
      {
        id: 'welcome_reset',
        role: 'assistant',
        content: `Conversation memory reset. New test session initialized for **${agent.name}**.`,
        timestamp: new Date().toISOString()
      }
    ]);
  };

  return (
    <>
      {/* Backdrop for click-outside on mobile/smaller screens */}
      <div 
        onClick={onClose} 
        className="fixed inset-0 z-[9998] bg-slate-950/20 backdrop-blur-[1px] transition-opacity animate-in fade-in duration-150 sm:hidden" 
      />

      {/* Test Chat Sidebar Drawer */}
      <div className="fixed inset-y-0 right-0 z-[9999] w-full sm:w-[460px] bg-white shadow-2xl border-l border-slate-200 flex flex-col animate-in slide-in-from-right duration-200">
        {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              {agent.name}
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            </h3>
            <span className="text-[10px] text-slate-500 font-mono">
              Model: {agent.modelConfig?.modelName || 'gpt-4o-mini'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={handleResetSession}
            title="Reset Session / Clear Memory"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages List */}
      <div className="flex-1 p-4 overflow-y-auto space-y-4">
        {messages.map((msg, i) => (
          <div
            key={msg.id || i}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div className="flex items-center gap-1.5 mb-1 text-[10px] text-slate-400 px-1">
              {msg.role === 'user' ? (
                <>
                  <span>You</span>
                  <User className="w-3 h-3" />
                </>
              ) : (
                <>
                  <Bot className="w-3 h-3 text-indigo-600" />
                  <span>{agent.name}</span>
                </>
              )}
            </div>

            {/* Tool Calls Accordion */}
            {msg.toolCalls && msg.toolCalls.length > 0 && (
              <div className="w-full max-w-[95%] mb-2 space-y-1.5">
                {msg.toolCalls.map((tc, tcIdx) => {
                  const isExpanded = expandedToolIndex === tcIdx;
                  return (
                    <div
                      key={tcIdx}
                      className="border border-slate-200 bg-slate-50 rounded-xl overflow-hidden text-xs"
                    >
                      <button
                        onClick={() => setExpandedToolIndex(isExpanded ? null : tcIdx)}
                        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-slate-100/70 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Terminal className="w-3.5 h-3.5 text-indigo-600" />
                          <span className="font-semibold text-slate-800 text-[11px]">
                            {tc.name}
                          </span>
                          <span className="px-1.5 py-0.2 rounded text-[10px] bg-emerald-100 text-emerald-800 font-mono">
                            {tc.durationMs ? `${tc.durationMs}ms` : 'executed'}
                          </span>
                        </div>
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="p-3 bg-white border-t border-slate-100 space-y-3">
                          {tc.input && Object.keys(tc.input).length > 0 && (
                            <div>
                              <span className="text-slate-400 uppercase text-[9px] font-semibold block mb-1">
                                Tool Arguments:
                              </span>
                              <div className="p-2.5 bg-slate-900 text-indigo-300 rounded-lg overflow-x-auto text-[10px] font-mono border border-slate-800">
                                <pre>{JSON.stringify(tc.input, null, 2)}</pre>
                              </div>
                            </div>
                          )}
                          <div>
                            <span className="text-slate-400 uppercase text-[9px] font-semibold block mb-1">
                              Tool Response & Media:
                            </span>
                            <MediaViewer
                              data={tc.output}
                              inputData={tc.input}
                              allowCopyInput={true}
                              title={tc.name}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bubble */}
            <div
              className={`rounded-2xl px-4 py-2.5 max-w-[90%] shadow-2xs group relative ${
                msg.role === 'user'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-800 border border-slate-200/60'
              }`}
            >
              {msg.role === 'user' ? (
                <div className="whitespace-pre-wrap text-xs leading-relaxed">{msg.content}</div>
              ) : (
                <MarkdownMessage content={msg.content} />
              )}

              {/* Copy Button */}
              <div className={`flex justify-end mt-1.5 -mb-0.5 ${msg.role === 'user' ? 'opacity-75 hover:opacity-100' : ''}`}>
                <button
                  type="button"
                  onClick={() => handleCopyMessage(msg.id || String(i), msg.content)}
                  className={`flex items-center gap-1 text-[10px] transition-colors bg-transparent border-none cursor-pointer ${
                    msg.role === 'user' ? 'text-white/80 hover:text-white' : 'text-slate-400 hover:text-indigo-600'
                  }`}
                  title="Copy message text"
                >
                  {copiedMsgId === (msg.id || String(i)) ? (
                    <><Check className="w-3 h-3 text-emerald-400" /> <span className={msg.role === 'user' ? 'text-emerald-200' : 'text-emerald-600'}>Copied!</span></>
                  ) : (
                    <><Copy className="w-3 h-3" /> Copy</>
                  )}
                </button>
              </div>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center gap-2 text-slate-400 text-xs py-2 px-1">
            <Sparkles className="w-4 h-4 text-indigo-600 animate-spin" />
            <span>Agent reasoning and evaluating tools...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <form
        onSubmit={handleSendMessage}
        className="p-3.5 border-t border-slate-100 bg-white flex items-center gap-2"
      >
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={`Message ${agent.name}...`}
          disabled={isLoading}
          style={{ color: '#000000' }}
          className="flex-1 px-3.5 py-2 text-xs text-black text-slate-950 bg-white border border-slate-300 rounded-xl placeholder:text-slate-500 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!inputValue.trim() || isLoading}
          className="p-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl shadow-xs transition-colors cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
    </>
  );
}
