import { SYSTEM_MCP_TOOL_NAMES } from '../../../utils/systemMcpTools';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import { 
  X, Play, Copy, Check, ExternalLink, Key, Cpu, Terminal, ShieldAlert, 
  CheckCircle, Power, Bot, User, Send, Settings, Trash2, Server, Wrench, 
  Database, FolderSearch, MessageSquare, List, Activity, Settings2, PlayCircle, Loader2, RefreshCw, Zap, Plus, Bookmark 
} from 'lucide-react';
import { useDynamicVariables } from '../../../contexts/DynamicVariablesContext';
import { IntegrationModal } from './IntegrationModal';
import { extractToolParams, ToolParamField } from '../../../utils/schemaHelper';
import { MarkdownMessage } from '../../common/MarkdownMessage';
import { MediaViewer } from '../../common/MediaViewer';

interface Tool {
  id: string;
  name: string;
  description: string;
  schema: any;
  config?: any;
}

interface TestAndDeploySidebarProps {
  isOpen: boolean;
  onClose: () => void;
  tool?: Tool;
  server?: any;
  mode?: 'tool' | 'server' | 'ai';
  onUpdate?: () => void;
  allTools?: any[];
}

interface UnifiedChatbotProps {
  tool?: any;
  server?: any;
  mode: 'tool' | 'server' | 'ai';
  testVariables: Record<string, string>;
  selectedApiKey: string;
}


function UnifiedChatbot({ tool, server, mode, testVariables, selectedApiKey }: UnifiedChatbotProps) {
  const getGreeting = () => {
    if (mode === 'tool') {
      return `Hello! I am connected to the **${tool?.name || 'Tool'}** MCP integration. You can ask me to perform tasks using its exposed tools.`;
    } else if (mode === 'server') {
      return `Hello! I am connected to the **${server?.name || 'Server'}** MCP server. You can ask me to perform tasks using the exposed tools.`;
    } else {
      return `Hello! I am connected to the **${server?.name || 'App Gateway Master'}** gateway. You can ask me to perform tasks using any of the connected MCP tools.`;
    }
  };

  const [messages, setMessages] = useState<any[]>([
    { id: '1', role: 'model', content: getGreeting() }
  ]);
  const [input, setInput] = useState('');
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [provider, setProvider] = useState<'openai' | 'anthropic'>(() => {
    const saved = localStorage.getItem('mcp_chat_provider');
    return saved === 'anthropic' ? 'anthropic' : 'openai';
  });
  const [model, setModel] = useState(() => {
    const saved = localStorage.getItem('mcp_chat_model');
    return saved && !saved.startsWith('gemini') ? saved : 'gpt-4o-mini';
  });
  const [aiCredentials, setAiCredentials] = useState<any[]>([]);
  const [selectedCredentialId, setSelectedCredentialId] = useState<string>(() => localStorage.getItem('mcp_chat_credential_id') || '');
  const [dynamicModels, setDynamicModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [integrationModalOpen, setIntegrationModalOpen] = useState(false);

  const handleCopyMessage = (msgId: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedMessageId(msgId);
    setTimeout(() => {
      setCopiedMessageId((prev) => prev === msgId ? null : prev);
    }, 2000);
  };

  // Fetch AI Credentials
  const fetchAiCredentials = async () => {
    try {
      const res = await fetch('/api/ai/credentials', {
        headers: {
          
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setAiCredentials(list);
        if (list.length > 0) {
          const match = list.find((c: any) => c.id === selectedCredentialId) || list[0];
          if (match) {
            setSelectedCredentialId(match.id);
            setProvider(match.provider);
          }
        }
      }
    } catch (e) {
      console.error('Failed to fetch AI credentials in chat:', e);
    }
  };

  useEffect(() => {
    fetchAiCredentials();
  }, []);

  // Fetch models whenever selected credential or provider changes
  const fetchModels = async (credId: string, prov: string) => {
    setLoadingModels(true);
    try {
      const url = credId
        ? `/api/ai/models?credentialId=${encodeURIComponent(credId)}`
        : `/api/ai/models?provider=${encodeURIComponent(prov)}`;
      const res = await fetch(url, {
        headers: {
          
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.models) && data.models.length > 0) {
          setDynamicModels(data.models);
          if (!data.models.includes(model)) {
            setModel(data.models[0]);
          }
        }
      }
    } catch (e) {
      console.error('Failed to fetch models in chat:', e);
    } finally {
      setLoadingModels(false);
    }
  };

  useEffect(() => {
    fetchModels(selectedCredentialId, provider);
  }, [selectedCredentialId, provider]);

  useEffect(() => {
    localStorage.setItem('mcp_chat_provider', provider);
    localStorage.setItem('mcp_chat_model', model);
    if (selectedCredentialId) {
      localStorage.setItem('mcp_chat_credential_id', selectedCredentialId);
    }
  }, [provider, model, selectedCredentialId]);

  const [showSettings, setShowSettings] = useState(false);
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [customModelValue, setCustomModelValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedToolCall, setSelectedToolCall] = useState<any>(null);
  const [saveAutoSuccess, setSaveAutoSuccess] = useState(false);

  const handleSaveTraceAsAutomation = async (singleCall?: any) => {
    const callsToSave = singleCall ? [singleCall] : messages.filter(m => m.role === 'tool_call' && m.toolStatus === 'success');
    if (callsToSave.length === 0) return;

    const steps = callsToSave.map((tc, idx) => ({
      id: `step_${idx + 1}`,
      name: `Execute ${tc.toolName}`,
      type: 'tool',
      serverId: server?.id || 'master',
      toolName: tc.toolName,
      params: tc.toolArgs || {},
      onError: 'stop'
    }));

    const newAuto = {
      id: 'auto_' + Math.random().toString(36).substring(2, 9),
      name: singleCall ? `Automation: ${singleCall.toolName}` : `Automation: ${callsToSave.map(c => c.toolName).join(' + ')}`,
      description: `Saved from chat session with ${callsToSave.length} step(s).`,
      trigger: { type: 'manual', config: {} },
      steps,
      status: 'active'
    };

    try {
      const res = await fetch('/api/automations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          
        },
        body: JSON.stringify(newAuto)
      });
      if (res.ok) {
        setSaveAutoSuccess(true);
        setTimeout(() => setSaveAutoSuccess(false), 3500);
      }
    } catch (err) {
      console.error('Failed to save automation:', err);
    }
  };
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages([
      { id: Date.now().toString(), role: 'model', content: getGreeting() }
    ]);
  }, [tool?.id, server?.id, mode]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleCredentialChange = (credId: string) => {
    setSelectedCredentialId(credId);
    const cred = aiCredentials.find(c => c.id === credId);
    if (cred) {
      setProvider(cred.provider);
    }
  };

  const handleProviderChange = (newProvider: 'openai' | 'anthropic') => {
    setProvider(newProvider);
    setIsCustomModel(false);
    // Find matching credential if available
    const matchingCred = aiCredentials.find(c => c.provider === newProvider);
    if (matchingCred) {
      setSelectedCredentialId(matchingCred.id);
    }
  };

  const getPredefinedModels = () => {
    if (dynamicModels.length > 0) return dynamicModels;
    if (provider === 'openai') {
      return ['gpt-4o-mini', 'gpt-4o', 'o1', 'o1-mini', 'gpt-3.5-turbo'];
    } else if (provider === 'anthropic') {
      return ['claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022', 'claude-3-opus-20240229'];
    }
    return [];
  };

  const handlePresetMessage = (msg: string) => {
    setInput(msg);
  };

  const handleClearChat = () => {
    setMessages([
      { id: Date.now().toString(), role: 'model', content: getGreeting() }
    ]);
    setShowSettings(false);
  };

  

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    
    if (aiCredentials.length === 0) {
      setMessages(prev => [
        ...prev,
        { id: Date.now().toString(), role: 'user', content: input.trim() },
        { 
          id: (Date.now() + 1).toString(), 
          role: 'model', 
          content: `🔒 **AI Tool Credential Required**\n\nIn order to use the AI chatbot, you must first connect an AI tool credential (OpenAI or Anthropic Claude).\n\nPlease click the button below to add your AI credential:` 
        }
      ]);
      setInput('');
      return;
    }

    const userMsg = input.trim();
    setInput('');
    const newMessages = [...messages, { id: Date.now().toString(), role: 'user', content: userMsg }];
    setMessages(newMessages);
    setIsLoading(true);
    
    try {
      const isServerChat = mode === 'server' || mode === 'ai';

      const endpoint = isServerChat ? `/api/mcp/${server?.id}/chat` : '/api/tools/test_chat';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
         'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
      };
      if (isServerChat) {
        headers['Authorization'] = `Bearer ${selectedApiKey}`;
      }
      
      const historyPayload = [];
      newMessages.slice(1).forEach(m => {
        if (m.role === 'tool_call') {
          if (historyPayload.length > 0 && historyPayload[historyPayload.length - 1].role === 'model') {
            historyPayload[historyPayload.length - 1].content += `\n\n*🔧 Tool execution (${m.toolName}) completed.*\n`;
          } else {
            historyPayload.push({ role: 'model', content: `\n\n*🔧 Tool execution (${m.toolName}) completed.*\n` });
          }
        } else {
          if (historyPayload.length > 0 && historyPayload[historyPayload.length - 1].role === m.role) {
             historyPayload[historyPayload.length - 1].content += '\n' + (m.content || '');
          } else {
             historyPayload.push({ role: m.role, content: m.content || '' });
          }
        }
      });

      const body = isServerChat ? {
        message: userMsg,
        history: historyPayload,
        dynamicVariables: testVariables,
        apiKey: selectedApiKey,
        credentialId: selectedCredentialId,
        provider,
        model
      } : {
        message: userMsg,
        config: tool?.config,
        history: historyPayload,
        variables: testVariables,
        credentialId: selectedCredentialId,
        provider,
        model
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });
      
      if (!res.ok) {
        let errStr = res.statusText;
        try {
          const errJson = await res.json();
          if (errJson.error) errStr = errJson.error;
        } catch(e) {}
        throw new Error(errStr);
      }
      
      const reader = res.body?.getReader();
      if (!reader) throw new Error('No reader available');
      
      const decoder = new TextDecoder();
      
      setMessages(prev => [...prev, { id: Date.now().toString() + '1', role: 'model', content: '' }]);
      
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const data = JSON.parse(line);
            if (data.type === 'token') {
              setMessages(prev => {
                const newM = [...prev];
                const lastM = newM[newM.length - 1];
                if (lastM && lastM.role === 'model') {
                  lastM.content = (lastM.content || '') + data.text;
                } else {
                  newM.push({ id: Date.now().toString() + Math.random(), role: 'model', content: data.text });
                }
                return newM;
              });
            } else if (data.type === 'tool_call') {
              setMessages(prev => {
                const newM = [...prev];
                const existingIndex = newM.findIndex(m => m.role === 'tool_call' && m.toolName === data.name && m.toolStatus === 'pending');
                if (existingIndex !== -1 && data.result !== undefined) {
                   newM[existingIndex] = {
                     ...newM[existingIndex],
                     toolResult: data.result,
                     toolStatus: data.result?.error ? 'error' : 'success'
                   };
                } else if (data.result !== undefined) {
                   newM.push({
                     id: Date.now().toString() + Math.random(),
                     role: 'tool_call',
                     toolName: data.name,
                     toolArgs: data.args,
                     toolResult: data.result,
                     toolStatus: data.result?.error ? 'error' : 'success'
                   });
                } else {
                   newM.push({
                     id: Date.now().toString() + Math.random(),
                     role: 'tool_call',
                     toolName: data.name,
                     toolArgs: data.args,
                     toolStatus: 'pending'
                   });
                }
                return newM;
              });
            } else if (data.type === 'error') {
               setMessages(prev => {
                 const newM = [...prev];
                 newM.push({
                   id: Date.now().toString() + Math.random(),
                   role: 'model',
                   content: `\n\n*❌ Error: ${data.error}*\n`
                 });
                 return newM;
               });
            }
          } catch (e) {
            console.error("Failed to parse SSE line", line);
          }
        }
      }
    } catch (e: any) {
      setMessages(prev => [...prev, { id: Date.now().toString() + Math.random(), role: 'model', content: `Error: ${e.message}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  const getToolIcon = (name: string) => {
    const n = name?.toLowerCase() || '';
    if (n.includes('mail') || n.includes('gmail')) return <div className="text-rose-500"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg></div>;
    if (n.includes('slack')) return <div className="text-emerald-500"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12s4.48 10 10 10 10-4.48 10-10Z"/><path d="M12 8v8"/><path d="M8 12h8"/></svg></div>;
    if (n.includes('git')) return <div className="text-slate-800"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg></div>;
    return <div className="text-indigo-500"><Settings2 className="w-4 h-4" /></div>;
  };

  const getToolDisplayName = (name: string) => {
     const n = name?.toLowerCase() || '';
     if (n.includes('read_inbox')) return 'Reading inbox';
     if (n.includes('send_slack')) return 'Pinging your team';
     return `Running ${name.replace(/_/g, ' ')}`;
  };

  return (
    <div className="flex flex-col flex-1 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm relative">
      {/* Top Bar Header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 border-b border-slate-100 shrink-0">
        <div className="flex items-center gap-2">
          {mode === 'tool' ? <Wrench className="w-4 h-4 text-blue-500" /> : <Server className="w-4 h-4 text-purple-500" />}
          <span className="font-semibold text-slate-800 text-xs font-bold">
            {mode === 'tool' ? 'MCP Test Agent' : (mode === 'server' ? 'Server Agent' : 'AI Gateway Master')}
          </span>
          <span className="text-[10px] bg-blue-100 text-blue-700 font-medium px-2 py-0.5 rounded-full font-mono capitalize">
            {model}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {messages.some(m => m.role === 'tool_call' && m.toolStatus === 'success') && (
            <button
              onClick={() => handleSaveTraceAsAutomation()}
              className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 transition-colors font-medium cursor-pointer shadow-xs"
              title="Save tool calls as a deterministic Automation pipeline"
            >
              <Zap className="w-3 h-3 text-indigo-600 fill-current" />
              <span>{saveAutoSuccess ? 'Saved!' : 'Save Automation'}</span>
            </button>
          )}
          <button
            onClick={() => setShowSettings(!showSettings)}
            className={`p-1.5 rounded-lg border transition-all ${
              showSettings 
                ? 'bg-blue-50 border-blue-200 text-blue-600' 
                : 'bg-white border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
            title="Chatbot Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main chat window container */}
      <div className="flex-1 min-h-0 relative flex flex-col">
        <div className="flex-1 p-4 overflow-y-auto space-y-4">
          {messages.map((msg) => {
            if (msg.role === 'tool_call') {
               return (
                 <div key={msg.id} className="flex flex-col items-start gap-1">
                   <div 
                     onClick={() => setSelectedToolCall(msg)}
                     className="flex items-center gap-2 bg-white border border-slate-200 shadow-sm rounded-full px-3 py-1.5 self-start cursor-pointer hover:bg-slate-50 transition-colors ml-[44px]"
                   >
                     {getToolIcon(msg.toolName)}
                     <span className="text-xs font-medium text-slate-700">{getToolDisplayName(msg.toolName)}</span>
                     {msg.toolStatus === 'pending' ? (
                       <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 ml-1" />
                     ) : msg.toolStatus === 'success' ? (
                       <div className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center ml-1">
                         <Check className="w-2.5 h-2.5 text-white" />
                       </div>
                     ) : (
                       <div className="w-4 h-4 rounded-full bg-rose-500 flex items-center justify-center ml-1">
                         <X className="w-2.5 h-2.5 text-white" />
                       </div>
                     )}
                   </div>
                 </div>
               );
            }

            if (msg.role === 'model' && (!msg.content || msg.content.trim() === '') ) {
              return null;
            }

            return (
              <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${msg.role === 'user' ? 'bg-indigo-100 text-indigo-600' : 'bg-white border border-slate-200 text-purple-600'}`}>
                  {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${msg.role === 'user' ? 'bg-[#312a5c] text-white rounded-tr-none' : 'bg-white border border-slate-100 shadow-sm text-slate-800 rounded-tl-none break-words'}`}>
                  <div className="leading-relaxed">
                    {msg.role === 'user' ? (
                      <div className="whitespace-pre-wrap text-xs leading-relaxed">{msg.content}</div>
                    ) : (
                      <MarkdownMessage content={msg.content} />
                    )}
                    {(msg.content?.includes('No AI') || msg.content?.includes('AI API key') || msg.content?.includes('AI credential') || msg.content?.includes('AI Key')) && (
                      <div className="mt-3 pt-2 border-t border-rose-100/60 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIntegrationModalOpen(true)}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Connect AI Credential Now</span>
                        </button>
                      </div>
                    )}
                  </div>
                  
                  {/* Copy Button for every message */}
                  <div className={`flex justify-end mt-1.5 -mb-0.5 ${msg.role === 'user' ? 'opacity-70 hover:opacity-100' : ''}`}>
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(msg.id, msg.content)}
                      className={`flex items-center gap-1 text-[10px] transition-colors bg-transparent border-none cursor-pointer ${
                        msg.role === 'user' ? 'text-indigo-200 hover:text-white' : 'text-slate-400 hover:text-indigo-600'
                      }`}
                      title="Copy message"
                    >
                      {copiedMessageId === msg.id ? (
                        <><Check className="w-3 h-3 text-emerald-400" /> <span className={msg.role === 'user' ? 'text-emerald-300' : 'text-emerald-500'}>Copied!</span></>
                      ) : (
                        <><Copy className="w-3 h-3" /> Copy</>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
        
        {/* Tool Call Multimedia & JSON Popup */}
        {selectedToolCall && (
          <div className="absolute inset-0 bg-white/95 backdrop-blur-sm z-30 flex flex-col p-4 animate-in fade-in duration-150 rounded-b-xl overflow-hidden">
            <div className="flex justify-between items-center mb-3 pb-2.5 border-b border-slate-100 shrink-0">
              <h3 className="font-bold text-sm flex items-center gap-2 text-slate-800">
                <Settings2 className="w-4 h-4 text-indigo-500"/> {selectedToolCall.toolName}
              </h3>
              <button onClick={() => setSelectedToolCall(null)} className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors cursor-pointer">
                <X className="w-4 h-4"/>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3.5 pr-1">
              <div>
                 <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                   <span>Payload Sent (Input)</span>
                 </div>
                 <div className="bg-slate-900 text-indigo-300 p-3 rounded-xl font-mono text-[11px] overflow-x-auto border border-slate-800 shadow-inner">
                   <pre>{JSON.stringify(selectedToolCall.toolArgs, null, 2)}</pre>
                 </div>
              </div>
              <div>
                 <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                   <span>Output & Multimedia Assets</span>
                 </div>
                 <MediaViewer
                   data={selectedToolCall.toolResult || (selectedToolCall.toolStatus === 'pending' ? 'Executing...' : 'No result')}
                   inputData={selectedToolCall.toolArgs}
                   allowCopyInput={true}
                   title={selectedToolCall.toolName}
                 />
              </div>
            </div>
            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => handleSaveTraceAsAutomation(selectedToolCall)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5 fill-current" />
                <span>{saveAutoSuccess ? 'Saved as Automation!' : 'Save this Tool Call as Automation'}</span>
              </button>
            </div>
          </div>
        )}
        
        {/* Helper Buttons */}
        {messages.length <= 1 && (
          <div className="px-4 py-2 flex gap-2 flex-wrap shrink-0">
            {['List tools', 'What can you do?', 'Help'].map(txt => (
              <button key={txt} onClick={() => handlePresetMessage(txt)} className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-600 px-3 py-1.5 rounded-full transition-colors font-medium">
                {txt}
              </button>
            ))}
          </div>
        )}

        {/* Input Bar */}
        <div className="p-3 border-t border-slate-100 bg-slate-50 flex gap-2 shrink-0">
          <input 
            type="text" 
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            placeholder={mode === 'tool' ? "Ask the MCP integration..." : "Ask the MCP server..."}
            className="flex-1 bg-white border border-slate-200 rounded-full px-4 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all shadow-sm"
          />
          <button 
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
            className="w-10 h-10 flex items-center justify-center bg-indigo-600 text-white rounded-full hover:bg-indigo-700 disabled:opacity-50 transition-colors shadow-sm shrink-0"
          >
            <Send className="w-4 h-4 ml-0.5" />
          </button>
        </div>


        {/* Settings Overlay View */}
        {showSettings && (
          <div className="absolute inset-0 bg-white z-20 flex flex-col p-5 animate-in fade-in duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-slate-500" />
                <h3 className="font-semibold text-slate-800 text-sm">Testing Settings</h3>
              </div>
              <button 
                onClick={() => setShowSettings(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="flex-1 space-y-4 overflow-y-auto min-h-0 text-xs pr-1">
              {/* Credential Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700">AI Credential</label>
                  <button
                    type="button"
                    onClick={() => setIntegrationModalOpen(true)}
                    className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 transition-colors"
                  >
                    + Add Credential
                  </button>
                </div>
                {aiCredentials.length > 0 ? (
                  <select
                    value={selectedCredentialId}
                    onChange={(e) => handleCredentialChange(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                  >
                    {aiCredentials.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.providerLabel})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="bg-rose-50 border border-rose-100 rounded-lg p-2.5 text-rose-800 space-y-1.5">
                    <p className="text-[11px] font-medium leading-relaxed">
                      No AI credentials found. Connect your OpenAI or Anthropic account to use AI features.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIntegrationModalOpen(true)}
                      className="text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 px-3 py-1.5 rounded-md transition-colors shadow-2xs cursor-pointer"
                    >
                      + Connect AI Credential
                    </button>
                  </div>
                )}
              </div>

              {/* Provider Selector */}
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-600">AI Provider</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['openai', 'anthropic'] as const).map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleProviderChange(p)}
                      className={`py-2 px-1.5 rounded-lg border text-center font-medium capitalize transition-all ${
                        provider === p 
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 shadow-sm' 
                          : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                      }`}
                    >
                      {p === 'openai' ? 'OpenAI' : 'Anthropic'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Model Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-600">Model Selection</label>
                  {loadingModels && (
                    <span className="text-[10px] text-indigo-600 flex items-center gap-1 font-medium">
                      <RefreshCw className="w-3 h-3 animate-spin" /> Fetching models...
                    </span>
                  )}
                </div>
                <select
                  value={isCustomModel || !getPredefinedModels().includes(model) ? 'custom' : model}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'custom') {
                      setIsCustomModel(true);
                      setModel(customModelValue || '');
                    } else {
                      setIsCustomModel(false);
                      setModel(val);
                    }
                  }}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-mono text-xs"
                >
                  {getPredefinedModels().map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                  <option value="custom">Custom model name...</option>
                </select>
              </div>
              
              {/* Custom Model Input */}
              {(isCustomModel || !getPredefinedModels().includes(model)) && (
                <div className="space-y-1.5 animate-in slide-in-from-top-1 duration-150">
                  <label className="font-semibold text-slate-600">Custom Model Name</label>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => {
                      setModel(e.target.value);
                      setCustomModelValue(e.target.value);
                    }}
                    placeholder="e.g. gpt-4-32k, mistral-7b"
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-mono"
                  />
                </div>              )}
              {/* Clear Chat Section */}
              <div className="pt-4 border-t border-slate-100">
                <div className="bg-rose-50 rounded-2xl p-3.5 border border-rose-100 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <h4 className="font-bold text-rose-800 text-xs">Reset Chat State</h4>
                    <p className="text-[10px] text-rose-600/80">Clear all message history and active tool calls.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearChat}
                    className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold px-3.5 py-2 rounded-xl transition-all shadow-xs text-xs cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <IntegrationModal
          isOpen={integrationModalOpen}
          onClose={() => {
            setIntegrationModalOpen(false);
            fetchAiCredentials();
          }}
          onBack={() => setIntegrationModalOpen(false)}
          onConnect={() => {
            setIntegrationModalOpen(false);
            fetchAiCredentials();
          }}
        />
      </div>
    </div>
  );
}

function ToolInspectorCard({ tool, onExecute, isExecuting, execResult }: any) {
  const [testVariables, setTestVariables] = useState<Record<string, string>>({});
  const [savedVarsStatus, setSavedVarsStatus] = useState<Record<string, string>>({});

  const handleSaveVar = async (v: string, val: string, desc?: string) => {
    try {
      setSavedVarsStatus(prev => ({ ...prev, [v]: 'saving' }));
      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
      const res = await fetch('/api/dynamic-variables', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          key: v,
          value: val || '',
          type: 'string',
          description: desc || `Default value for ${v}`
        })
      });
      if (res.ok) {
        setSavedVarsStatus(prev => ({ ...prev, [v]: 'saved' }));
        setTimeout(() => setSavedVarsStatus(prev => ({ ...prev, [v]: '' })), 2500);
      } else {
        setSavedVarsStatus(prev => ({ ...prev, [v]: 'error' }));
      }
    } catch (e) {
      setSavedVarsStatus(prev => ({ ...prev, [v]: 'error' }));
    }
  };

  const paramFields = useMemo(() => {
    return extractToolParams(tool);
  }, [tool]);

  const isWebhook = tool?.config?.type === 'custom_webhook' || 
                    tool?.config?.type === 'webhook' || 
                    tool?.schema?.type === 'webhook' || 
                    !!tool?.schema?.api_schema || 
                    !!tool?.api_schema ||
                    !!tool?.toolSchema?.api_schema;

  const detectedVars = useMemo(() => {
    const keys = new Set<string>();
    // 1. From paramFields (handles Webhook dynamic vars, URL placeholders, body, params, AP props)
    for (const f of paramFields) {
      if (f.name) keys.add(f.name);
    }
    // 2. From inputSchema.properties if present - ONLY for non-webhook tools
    if (!isWebhook && tool?.inputSchema?.properties && typeof tool.inputSchema.properties === 'object') {
      for (const k of Object.keys(tool.inputSchema.properties)) {
        if (k) keys.add(k);
      }
    }
    return Array.from(keys);
  }, [paramFields, tool, isWebhook]);

  // Prepopulate testVariables with defaults or existing configured values
  useEffect(() => {
    const initial: Record<string, string> = {};
    for (const field of paramFields) {
      if (field.defaultValue !== undefined && field.defaultValue !== null) {
        initial[field.name] = typeof field.defaultValue === 'object' ? JSON.stringify(field.defaultValue, null, 2) : String(field.defaultValue);
      }
    }
    if (tool?.inputSchema?.properties && typeof tool.inputSchema.properties === 'object') {
      for (const [k, p] of Object.entries<any>(tool.inputSchema.properties)) {
        const defVal = p?.default !== undefined ? p.default : p?.defaultValue;
        if (defVal !== undefined && defVal !== null && !initial[k]) {
          initial[k] = typeof defVal === 'object' ? JSON.stringify(defVal, null, 2) : String(defVal);
        }
      }
    }
    if (Object.keys(initial).length > 0) {
      setTestVariables(prev => ({ ...initial, ...prev }));
    }
  }, [paramFields, tool]);

  const getPlaceholderAndExample = (v: string, type: string) => {
    if (v === 'steps') {
      return {
        placeholder: '[\n  {\n    "id": "step_1",\n    "name": "Get Info",\n    "toolName": "some_tool",\n    "type": "tool",\n    "params": { "id": "{{input.userId}}" }\n  }\n]',
        example: 'Array of pipeline steps. Example:\n[\n  {\n    "id": "step_1",\n    "name": "Get Info",\n    "toolName": "some_tool",\n    "type": "tool",\n    "params": { "id": "{{input.userId}}" }\n  }\n]'
      };
    }
    if (v === 'trigger') {
      return {
        placeholder: '{\n  "type": "manual",\n  "config": {}\n}',
        example: 'Trigger configuration. Example:\n{\n  "type": "manual",\n  "config": {}\n}'
      };
    }
    if (v === 'outputTemplate') {
      return {
        placeholder: '{\n  "result": "{{step_1.output.data}}"\n}',
        example: 'Optional output mapping. Example:\n{\n  "result": "{{step_1.output.data}}"\n}'
      };
    }
    if (v === 'params') {
      return {
        placeholder: '{\n  "userId": "{{input.id}}"\n}',
        example: 'Tool arguments or bindings like:\n{\n  "email": "{{input.email}}",\n  "userId": "{{step_1.output.id}}"\n}'
      };
    }
    return {
      placeholder: `Enter ${type || 'value'}...`,
      example: ''
    };
  };

  return (
    <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-sm mb-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h4 className="font-bold text-slate-800 break-words">{tool.name}</h4>
        {(tool._isAgent || tool._integrationName === 'AI Agents') && (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full border border-purple-200 flex items-center gap-1">
            <Bot className="w-3 h-3 text-purple-600" />
            AI Agent
          </span>
        )}
      </div>
      <p className="text-xs text-slate-500 mt-1">{tool.description}</p>
      
      <div className="mt-4 bg-slate-50 p-3 rounded-lg border border-slate-100">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] uppercase font-bold text-slate-400">Arguments & Setup Guide</span>
          <span className="text-[10px] text-blue-500 italic">Self-Documenting Schema</span>
        </div>
        {detectedVars.length === 0 ? (
          <p className="text-xs text-slate-500 italic mt-2">No dynamic variables detected.</p>
        ) : (
          detectedVars.map(v => {
            const fieldMeta = paramFields.find(f => f.name === v);
            const prop = tool.inputSchema?.properties?.[v];
            const isRequired = tool.inputSchema?.required?.includes(v) || fieldMeta?.required || false;
            const rawType = (fieldMeta?.type || prop?.type || 'string').toLowerCase();
            const isEnum = rawType === 'enum' || (fieldMeta?.enumOptions && fieldMeta.enumOptions.length > 0) || (Array.isArray(prop?.enum) && prop.enum.length > 0);
            const enumOptions: string[] = (fieldMeta?.enumOptions && fieldMeta.enumOptions.length > 0) 
              ? fieldMeta.enumOptions 
              : (Array.isArray(prop?.enum) ? prop.enum.map((opt: any) => String(opt)) : []);
            const isBoolean = rawType === 'boolean' || rawType === 'bool';
            const isNumber = rawType === 'number' || rawType === 'int' || rawType === 'integer';
            const isComplex = rawType === 'object' || rawType === 'array';
            const details = getPlaceholderAndExample(v, rawType);
            const placeholder = prop?.placeholder || fieldMeta?.placeholder || details.placeholder;
            const description = prop?.description || fieldMeta?.description;

            return (
              <div key={v} className="mt-3 first:mt-0 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-mono font-bold text-slate-700 flex items-center gap-1 select-none">
                       {v} {isRequired && <span className="text-red-500">*</span>}
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveVar(v, testVariables[v], description)}
                        title="Save current value as workspace dynamic variable default"
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border transition-all flex items-center gap-1 cursor-pointer ${
                          savedVarsStatus[v] === 'saved'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 font-bold'
                            : 'bg-blue-50/80 hover:bg-blue-100 text-blue-700 border-blue-200'
                        }`}
                      >
                        {savedVarsStatus[v] === 'saving' ? (
                          <Loader2 className="w-2.5 h-2.5 animate-spin text-blue-600" />
                        ) : savedVarsStatus[v] === 'saved' ? (
                          <Check className="w-2.5 h-2.5 text-emerald-600" />
                        ) : (
                          <Bookmark className="w-2.5 h-2.5 text-blue-600" />
                        )}
                        {savedVarsStatus[v] === 'saved' ? 'Saved to Dynamic Vars!' : 'Save Default'}
                      </button>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-mono uppercase font-bold border ${
                        isEnum
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : isBoolean
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : isNumber
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : isComplex
                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}>
                        {isEnum ? 'ENUM' : isBoolean ? 'BOOLEAN' : isNumber ? 'NUMBER' : rawType}
                      </span>
                    </div>
                  </div>
                  
                  {isEnum ? (
                    <div className="space-y-1.5">
                      <select 
                        value={testVariables[v] || ''}
                        onChange={(e) => setTestVariables({ ...testVariables, [v]: e.target.value })}
                        className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono bg-white text-slate-800 cursor-pointer shadow-2xs"
                      >
                        <option value="">-- Select option for {v} --</option>
                        {enumOptions.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                      {enumOptions.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                          <span className="text-[10px] font-semibold text-slate-400">Options:</span>
                          {enumOptions.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setTestVariables({ ...testVariables, [v]: opt })}
                              className={`text-[10px] px-2 py-0.5 rounded-md font-mono border transition-colors cursor-pointer ${
                                testVariables[v] === opt
                                  ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                  : 'bg-indigo-50/70 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : isBoolean ? (
                    <select
                      value={testVariables[v] || 'true'}
                      onChange={(e) => setTestVariables({ ...testVariables, [v]: e.target.value })}
                      className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono bg-white text-slate-800 cursor-pointer shadow-2xs"
                    >
                      <option value="true">true</option>
                      <option value="false">false</option>
                    </select>
                  ) : isNumber ? (
                    <input 
                      type="number"
                      placeholder={placeholder || `Enter number for ${v}...`}
                      value={testVariables[v] || ''}
                      onChange={(e) => setTestVariables({ ...testVariables, [v]: e.target.value })}
                      className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono bg-white text-slate-800"
                    />
                  ) : isComplex ? (
                    <textarea 
                      placeholder={placeholder}
                      value={testVariables[v] || ''}
                      onChange={(e) => setTestVariables({ ...testVariables, [v]: e.target.value })}
                      rows={5}
                      className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono bg-slate-50 leading-relaxed"
                    />
                  ) : (
                    <input 
                      type="text"
                      placeholder={placeholder}
                      value={testVariables[v] || ''}
                      onChange={(e) => setTestVariables({ ...testVariables, [v]: e.target.value })}
                      className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                    />
                  )}

                  {description && (
                    <p className="text-[11px] text-slate-600 leading-relaxed bg-blue-50/70 p-2 rounded border border-blue-100/70">
                      <strong>Description:</strong> {description}
                    </p>
                  )}
                  {details.example && (
                    <pre className="text-[9px] text-slate-500 font-mono bg-slate-100/50 p-2 rounded border border-slate-200/50 whitespace-pre overflow-x-auto">
                      {details.example}
                    </pre>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      
      <button 
        disabled={isExecuting} 
        onClick={() => onExecute(tool, testVariables)} 
        className="mt-4 w-full bg-blue-600 text-white text-xs font-bold py-2 rounded-lg hover:bg-blue-700 flex justify-center items-center gap-2"
      >
        {isExecuting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlayCircle className="w-3.5 h-3.5" />}
        Execute Tool
      </button>
      
      {execResult && execResult.name === tool.name && (
        <div className="mt-3 bg-slate-900 text-emerald-400 p-3 rounded-lg text-xs font-mono overflow-auto max-h-40">
          {execResult.error ? <span className="text-red-400">{execResult.error}</span> : JSON.stringify(execResult.data, null, 2)}
        </div>
      )}
    </div>
  );
}

function MCPInspector({ tool, server, mode, selectedApiKey }: { tool?: any, server?: any, mode?: string, selectedApiKey?: string }) {
  const isMcp = true; // We want the same unified UI for everything now
  const mcpConfig = mode === 'server' ? server?.config : tool?.config?.mcpConfig;

  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [executing, setExecuting] = useState('');
  const [execResult, setExecResult] = useState<any>(null);
  const [activeSubTab, setActiveSubTab] = useState<'mcp' | 'server'>('mcp');

  useEffect(() => {
    let unmounted = false;
    
    // Always call connect to fetch all tools inside integration or server
    fetch('/api/tools/mcp-inspector/connect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
      },
      body: JSON.stringify({ 
        mcpConfig, 
        toolId: tool?.id, 
        serverId: server?.id,
        serverTools: server?.tools,
        serverConfig: server?.config
      })
    }).then(async res => {
      const d = await res.json().catch(() => ({ error: `Failed to parse response (${res.status})` }));
      if (unmounted) return;
      if (!res.ok || d.error) throw new Error(d.error || `HTTP ${res.status}`);
      setData(d);
      setIsLoading(false);
    }).catch(e => {
      if (unmounted) return;
      setError(e.message);
      setIsLoading(false);
    });
    return () => { unmounted = true; };
  }, [mcpConfig, tool?.id, server?.id]);

  const handleExecute = async (t: any, testVariables: any) => {
    setExecuting(t.name);
    setExecResult(null);
    try {
      // Typecasting arguments appropriately based on schema before sending
      let args = { ...testVariables };
      if (t.inputSchema?.properties) {
         for (const key of Object.keys(args)) {
            const prop = t.inputSchema.properties[key];
            if (prop && prop.type === 'number' && args[key] !== '') {
               args[key] = Number(args[key]);
            }
            if (prop && prop.type === 'boolean' && args[key] !== '') {
               args[key] = args[key] === 'true' || args[key] === true;
            }
            if (prop && (prop.type === 'object' || prop.type === 'array') && typeof args[key] === 'string' && args[key].trim() !== '') {
               try {
                  args[key] = JSON.parse(args[key]);
               } catch(err) {
                  throw new Error(`Invalid JSON format for "${key}": ${(err as Error).message}`);
               }
            }
         }
      }

      let payload = {
        name: t.name,
        type: 'tool',
        args,
        originalToolId: t._originalToolId,
        serverId: server?.id,
        mcpConfig: mcpConfig
      };

      const res = await fetch('/api/tools/mcp-inspector/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify(payload)
      });
      const d = await res.json().catch(() => ({ error: `Server returned invalid response (${res.status})` }));
      if (!res.ok) throw new Error(d.error || 'Execution failed');
      setExecResult({ name: t.name, data: d.result || d });
    } catch(e: any) {
      setExecResult({ name: t.name, error: e.message });
    } finally {
      setExecuting('');
    }
  };

  if (isLoading) return <div className="p-8 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>;
  if (error) return <div className="p-6 text-red-500 bg-red-50 rounded-xl m-4 text-sm font-semibold">{error}</div>;

  const tools = data?.tools || [];
  const groups = data?.groups || {};

  const serverName = server?.name || tool?.name || 'MCP Server';

  const isServerTool = (t: any) => {
    if (t.name === 'get_skill_md') return true;
    if (t._integrationName === 'Server Details' || groups[t.name] === 'Server Details') return true;
    if (SYSTEM_MCP_TOOL_NAMES.includes(t.name)) return true;
    return false;
  };

  const isMaster = server?.id === 'master';

  const mcpTools = tools.filter((t: any) => !isServerTool(t));
  const serverTools = tools.filter((t: any) => isServerTool(t));

  const activeTools = isMaster ? tools : (activeSubTab === 'mcp' ? mcpTools : serverTools);

  // Group tools by integration name
  const groupedTools: Record<string, any[]> = {};
  activeTools.forEach((t: any) => {
     const g = groups[t.name] || 'Default';
     if (!groupedTools[g]) groupedTools[g] = [];
     groupedTools[g].push(t);
  });

  return (
    <div className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
      {!isMaster && (
        <div className="flex border-b border-slate-200 bg-slate-50 p-1.5 gap-1.5 text-xs font-semibold">
          <button 
            type="button"
            onClick={() => setActiveSubTab('mcp')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              activeSubTab === 'mcp' 
                ? 'bg-white shadow text-indigo-600 font-bold' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wrench className="w-3.5 h-3.5"/> {serverName} Tools ({mcpTools.length})
          </button>
          <button 
            type="button"
            onClick={() => setActiveSubTab('server')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              activeSubTab === 'server' 
                ? 'bg-white shadow text-indigo-600 font-bold' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Settings className="w-3.5 h-3.5"/> Server Tools ({serverTools.length})
          </button>
        </div>
      )}
      {isMaster && (
        <div className="flex border-b border-slate-200 bg-slate-50 p-2.5 px-4 gap-1.5 text-xs font-semibold">
          <div className="flex items-center gap-1.5 text-slate-800 font-bold">
            <Wrench className="w-3.5 h-3.5 text-indigo-600"/> 
            {serverName} Tools ({tools.length})
          </div>
        </div>
      )}
      <div className="flex-1 overflow-y-auto p-4 bg-slate-50">
        <div className="space-y-6">
          {Object.entries(groupedTools).map(([groupName, gTools]) => {
            const isAgentGroup = groupName === 'AI Agents';
            return (
              <div key={groupName}>
                <h3 className={`text-xs font-bold uppercase tracking-wider mb-3 pl-1 border-l-2 flex items-center gap-1.5 ${
                  isAgentGroup ? 'border-purple-500 text-purple-900' : 'border-blue-500 text-slate-800'
                }`}>
                  {isAgentGroup && <Bot className="w-3.5 h-3.5 text-purple-600" />}
                  {groupName}
                </h3>
                <div className="space-y-4">
                  {gTools.map((t: any) => (
                    <ToolInspectorCard 
                      key={t.name}
                      tool={t}
                      onExecute={handleExecute}
                      isExecuting={executing === t.name}
                      execResult={execResult}
                    />
                  ))}
                </div>
              </div>
            );
          })}
          {activeTools.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-500">No tools found.</div>
          )}
        </div>
      </div>
    </div>
  );
}

export function TestAndDeploySidebar({ isOpen, onClose, tool, server, mode = 'tool', onUpdate }: TestAndDeploySidebarProps) {
  const { variables, upsertVariable } = useDynamicVariables();
  const [activeTab, setActiveTab] = useState<'test' | 'deploy' | 'inspector'>(() => {
    return mode === 'tool' ? 'inspector' : 'test';
  });
  
  // Test states
  const [testVariables, setTestVariables] = useState<Record<string, string>>({});
  const [isTesting, setIsTesting] = useState(false);
  const [testResponse, setTestResponse] = useState<any>(null);
  
  // Deploy states
  const [isDeployed, setIsDeployed] = useState(false);
  const [deployedAt, setDeployedAt] = useState<string | null>(null);
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [selectedApiKey, setSelectedApiKey] = useState<string>('');
  
  const [mcpServersList, setMcpServersList] = useState<any[]>([]);

  // Server client setup guide tab
  const [mcpEndpointTab, setMcpEndpointTab] = useState<'http' | 'sse'>('sse');
  const [serverGuideTab, setServerGuideTab] = useState<'claude' | 'cursor' | 'raw'>('claude');

  // Live test states for deployed URL verification
  const [liveTestStatus, setLiveTestStatus] = useState<'idle' | 'testing' | 'success' | 'failed'>('idle');
  const [liveTestResponse, setLiveTestResponse] = useState<any>(null);
  const [liveTestMessage, setLiveTestMessage] = useState<string>('');
  
  // UI states
  const [copiedText, setCopiedText] = useState<'curl' | 'url' | null>(null);
  const [isUpdatingDeploy, setIsUpdatingDeploy] = useState(false);

  // Create MCP Server Modal states (for attaching tool to new server)
  const [isCreateServerModalOpen, setIsCreateServerModalOpen] = useState(false);
  const [newServerName, setNewServerName] = useState('');
  const [newServerDescription, setNewServerDescription] = useState('');
  const [newServerAutoDeploy, setNewServerAutoDeploy] = useState(true);
  const [isCreatingServer, setIsCreatingServer] = useState(false);
  const isCreatingServerRef = useRef(false);
  const [createServerError, setCreateServerError] = useState('');

  const lastToolIdRef = useRef<string | null>(null);
  const variablesSerialized = JSON.stringify(variables.map(v => ({ id: v.id, key: v.key, value: v.value })));

  // Track deployment status separately so it syncs when server/tool prop updates
  useEffect(() => {
    if (mode === 'server' && server) {
      setIsDeployed(!!server.config?.isDeployed);
      setDeployedAt(server.config?.deployedAt || null);
    }
    if (mode === 'tool' && tool) {
      setIsDeployed(!!tool.config?.isDeployed);
      setDeployedAt(tool.config?.deployedAt || null);
    }
  }, [server, tool, mode]);

  useEffect(() => {
    if (mode === 'server' && server) {
      lastToolIdRef.current = server.id;
    }
    if (mode === 'tool' && tool) {
      const isNewTool = lastToolIdRef.current !== tool.id;
      lastToolIdRef.current = tool.id;

      // Auto-extract and populate test variables
      const vars = getToolVariables(tool);
      const initialVals: Record<string, string> = {};
      vars.forEach(v => {
        const currentLocalVal = isNewTool ? undefined : testVariables[v];
        const placeholderVal = tool.schema?.dynamic_variables?.dynamic_variable_placeholders?.[v]?.value;
        const globalVar = variables.find(gv => gv.key.toLowerCase() === v.toLowerCase());
        
        initialVals[v] = currentLocalVal !== undefined ? currentLocalVal : ((placeholderVal !== undefined && placeholderVal !== '') ? placeholderVal : (globalVar?.value || ''));
      });
      setTestVariables(initialVals);
      
      if (isNewTool) {
        setTestResponse(null);
        setLiveTestStatus('idle');
        setLiveTestResponse(null);
        setLiveTestMessage('');
      }
    }
  }, [tool, variablesSerialized, mode]);

  useEffect(() => {
    if (isOpen) {
      fetchApiKeys();
      fetchMcpServers();
    }
  }, [isOpen]);

  const fetchMcpServers = async () => {
    try {
      const res = await fetch('/api/mcp', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      if (res.ok) {
        const data = await res.json();
        setMcpServersList(data || []);
      }
    } catch (e) {
      console.error('Failed to fetch MCP servers:', e);
    }
  };

  const fetchApiKeys = async () => {
    try {
      const res = await fetch('/api/keys', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      if (res.ok) {
        const rawData = await res.json();
        const data = Array.isArray(rawData) ? rawData.filter((k: any) => k.name !== 'Internal System Key') : [];
        setApiKeys(data);
        if (data && data.length > 0) {
          setSelectedApiKey(data[0].keyHash);
        }
      }
    } catch (e) {
      console.error('Failed to fetch API keys:', e);
    }
  };

  const handleGenerateNewApiKey = async () => {
    try {
      const name = `MCP Key (${new Date().toLocaleDateString()})`;
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({ name })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.apiKey) {
          // Re-fetch keys list to show updated key names
          const keysRes = await fetch('/api/keys', {
            headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
          });
          if (keysRes.ok) {
            const rawKeys = await keysRes.json();
            const keysData = Array.isArray(rawKeys) ? rawKeys.filter((k: any) => k.name !== 'Internal System Key') : [];
            setApiKeys(keysData);
            // Set newly created key
            setSelectedApiKey(data.apiKey);
          }
        }
      }
    } catch (err) {
      console.error('Failed to generate new API Key:', err);
    }
  };

  const getToolVariables = (t: Tool): string[] => {
    if (!t) return [];
    const params = extractToolParams(t);
    const keys = new Set<string>(params.map(p => p.name));
    return Array.from(keys);
  };

  const handleRunTest = async () => {
    if (!tool) return;
    setIsTesting(true);
    setTestResponse(null);
    try {
      const toolParams = extractToolParams(tool);

      // Sync filled test variables back to local dynamic variables context
      Object.entries(testVariables).forEach(([k, v]) => {
        const fieldMeta = toolParams.find(p => p.name === k);
        const prevType = fieldMeta?.type === 'enum' ? 'enum' : fieldMeta?.type || 'string';
        const prevOptions = fieldMeta?.enumOptions;
        const prevDesc = fieldMeta?.description;
        upsertVariable(k, v, false, prevDesc, prevType as any, prevOptions);
      });

      // Persist only the active test variables into the tool's schema
      const activeVars = getToolVariables(tool);
      const updatedSchema = { ...tool.schema };
      
      const existingPlaceholders = tool.schema?.dynamic_variables?.dynamic_variable_placeholders || {};
      updatedSchema.dynamic_variables = { dynamic_variable_placeholders: {} };
      
      activeVars.forEach(v => {
        if (testVariables[v] !== undefined) {
          const prev = existingPlaceholders[v] || {};
          const fieldMeta = toolParams.find(p => p.name === v);
          const varType = (prev.type === 'enum' || fieldMeta?.type === 'enum') ? 'enum' : (prev.type || fieldMeta?.type || 'string');
          const varOptions = prev.options || fieldMeta?.enumOptions;

          updatedSchema.dynamic_variables.dynamic_variable_placeholders[v] = {
            ...prev,
            type: varType,
            ...(varOptions && varOptions.length > 0 ? { options: varOptions } : {}),
            value: testVariables[v]
          };
        }
      });

      if (Object.keys(updatedSchema.dynamic_variables.dynamic_variable_placeholders).length === 0) {
        delete updatedSchema.dynamic_variables;
      }

      // Save to backend so changes stick for the user's tool
      await fetch(`/api/tools/${tool.id}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          name: tool.name,
          description: tool.description,
          schema: updatedSchema,
          config: tool.config
        })
      });
      // Fire custom event with details so the parent can update the currently edited tool
      window.dispatchEvent(new CustomEvent('tools-updated', { detail: { toolId: tool.id, updatedSchema } }));
      if (onUpdate) onUpdate();

      const payload = {
        name: tool.name,
        toolSchema: updatedSchema,
        vaultSecretId: tool.config?.vaultSecretId || '',
        testBody: testVariables,
        dynamicVariables: testVariables,
        config: tool.config
      };

      const res = await fetch('/api/tools/test', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      setTestResponse(data);
      
      // Auto-deploy for webhook tools on successful test
      if (data?.response?.status >= 200 && data?.response?.status < 300) {
        const toolType = tool.config?.type;
        const schemaType = (tool as any).toolSchema?.type || (tool as any).schema?.type;
        const isWebhook = toolType === 'custom_webhook' || toolType === 'webhook' || schemaType === 'webhook';
        
        if (isWebhook && !isDeployed) {
          try {
            const deployRes = await fetch(`/api/tools/${tool.id}/deploy`, { 
              method: 'POST',
              headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
            });
            if (deployRes.ok) {
              const deployData = await deployRes.json();
              setIsDeployed(deployData.isDeployed);
              setDeployedAt(deployData.deployedAt || null);
              if (onUpdate) onUpdate();
            }
          } catch (e) {
            console.error('Auto deploy failed:', e);
          }
        }
      }
    } catch (e) {
      setTestResponse({ error: 'Failed to test tool.' });
    } finally {
      setIsTesting(false);
    }
  };

  const runLivePostTest = async (passedKey?: string) => {
    if (!tool) return;
    setLiveTestStatus('testing');
    setLiveTestMessage('Doing a test call on live POST URL...');
    setLiveTestResponse(null);

    try {
      let currentKey = passedKey || selectedApiKey;
      if (!currentKey) {
        // Fetch or create an API key if none exist
        const keysRes = await fetch('/api/keys', {
          headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
        });
        let keysData = [];
        if (keysRes.ok) {
          const raw = await keysRes.json();
          keysData = Array.isArray(raw) ? raw.filter((k: any) => k.name !== 'Internal System Key') : [];
        }
        if (keysData && keysData.length > 0) {
          currentKey = keysData[0].keyHash;
          setSelectedApiKey(currentKey);
          setApiKeys(keysData);
        } else {
          // Auto create an API key
          setLiveTestMessage('Creating automatic test API Key...');
          const createRes = await fetch('/api/keys', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
               'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
            },
            body: JSON.stringify({ name: 'Auto-generated Test Key' })
          });
          if (createRes.ok) {
            const keyData = await createRes.json();
            currentKey = keyData.apiKey;
            setSelectedApiKey(keyData.apiKey);
            await fetchApiKeys();
          }
        }
      }

      if (!currentKey) {
        setLiveTestStatus('failed');
        setLiveTestResponse({ error: 'No API Key is available to authorize the request.' });
        return;
      }

      setLiveTestMessage('Running execution with saved sample values...');
      const executeUrl = getExecuteUrl();
      const response = await fetch(executeUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${currentKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(testVariables)
      });

      const statusCode = response.status;
      const responseText = await response.text();
      let responseData;
      try {
        responseData = JSON.parse(responseText);
      } catch (e) {
        responseData = responseText;
      }

      setLiveTestResponse({
        status: statusCode,
        statusText: response.statusText,
        data: responseData
      });

      if (statusCode >= 200 && statusCode < 300) {
        setLiveTestStatus('success');
      } else {
        setLiveTestStatus('failed');
      }
    } catch (err: any) {
      console.error('Live POST test failed:', err);
      setLiveTestStatus('failed');
      setLiveTestResponse({ error: err.message || 'An unexpected error occurred during the test call.' });
    }
  };

  const handleToggleMcpServer = async (serverId: string, isConnected: boolean) => {
    if (!tool) return;
    try {
      const targetServer = mcpServersList.find(s => s.id === serverId);
      if (!targetServer) return;
      
      const currentTools = Array.isArray(targetServer.tools) ? [...targetServer.tools] : [];
      let newTools;
      if (isConnected) {
        // Disconnect
        newTools = currentTools.filter(id => id !== tool.id);
      } else {
        // Connect
        newTools = [...new Set([...currentTools, tool.id])];
      }

      const res = await fetch(`/api/mcp/${serverId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          name: targetServer.name,
          tools: newTools,
          skillDescription: targetServer.skillDescription,
          config: targetServer.config
        })
      });

      if (res.ok) {
        // Update local state to reflect the change
        setMcpServersList(prev => prev.map(s => {
          if (s.id === serverId) {
            return { ...s, tools: newTools };
          }
          return s;
        }));
        if (onUpdate) onUpdate();
      }
    } catch (e) {
      console.error('Failed to toggle MCP server connection:', e);
    }
  };

  const handleCreateMcpServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingServerRef.current || isCreatingServer) return;
    if (!newServerName.trim()) {
      setCreateServerError('Server name is required');
      return;
    }
    isCreatingServerRef.current = true;
    setIsCreatingServer(true);
    setCreateServerError('');

    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          name: newServerName.trim(),
          skillDescription: newServerDescription.trim(),
          tools: tool ? [tool.id] : [],
          config: {
            isDeployed: newServerAutoDeploy,
            deployedAt: newServerAutoDeploy ? new Date().toISOString() : null
          }
        })
      });

      if (res.ok) {
        await fetchMcpServers();
        setIsCreateServerModalOpen(false);
        setNewServerName('');
        setNewServerDescription('');
        setNewServerAutoDeploy(true);
        if (onUpdate) onUpdate();
      } else {
        const err = await res.json();
        setCreateServerError(err.error || 'Failed to create MCP server');
      }
    } catch (err: any) {
      setCreateServerError(err.message || 'Network error occurred');
    } finally {
      isCreatingServerRef.current = false;
      setIsCreatingServer(false);
    }
  };

  const handleDeployToggle = async () => {
    if (!tool && !server) return;
    setIsUpdatingDeploy(true);
    
    const targetId = mode === 'server' ? server?.id : tool?.id;
    const basePath = mode === 'server' ? '/api/mcp' : '/api/tools';
    const endpoint = isDeployed ? `${basePath}/${targetId}/undeploy` : `${basePath}/${targetId}/deploy`;
    
    try {
      const res = await fetch(endpoint, { 
        method: 'POST',
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      if (res.ok) {
        const data = await res.json();
        setIsDeployed(data.isDeployed);
        setDeployedAt(data.deployedAt || null);
        if (onUpdate) onUpdate();
        
        if (!data.isDeployed) {
          setLiveTestStatus('idle');
          setLiveTestResponse(null);
          setLiveTestMessage('');
        }
      }
    } catch (e) {
      console.error('Failed to update deployment status:', e);
    } finally {
      setIsUpdatingDeploy(false);
    }
  };

  useEffect(() => {
    // Intentionally left empty as we removed auto-testing
  }, [isOpen, activeTab, isDeployed, mode]);

  const getExecuteUrl = () => {
    if (mode === 'server') {
      return `${window.location.origin}/api/mcp/${server?.id}/http`;
    }
    return `${window.location.origin}/api/tools/${tool?.id}/execute`;
  };

  const getCurlCommand = () => {
    const url = getExecuteUrl();
    const token = selectedApiKey || '<api_key_here>';
    const payloadStr = JSON.stringify(testVariables, null, 2);
    return `curl -X POST "${url}" \\
  -H "Authorization: Bearer ${token}" \\
  -H "Content-Type: application/json" \\
  -d '${payloadStr.replace(/'/g, "'\\''")}'`;
  };

  const copyToClipboard = (type: 'curl' | 'url', text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(type);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const detectedVars = tool ? getToolVariables(tool) : [];

  if (!isOpen) return null;

  return (
    <div className="flex flex-col h-full w-full bg-white select-none">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center shadow-sm border border-blue-100 shrink-0">
            {mode === 'tool' ? (
              <Wrench className="w-5 h-5 text-blue-600" />
            ) : (
              <Server className="w-5 h-5 text-purple-600" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 truncate">
              {mode === 'tool' ? 'Inspect & Attach Tool' : (mode === 'server' ? 'Test & Deploy MCP Server' : 'MCP AI Chatbot')}
            </h2>
            <div className="flex items-center gap-1.5 mt-0.5 animate-fade-in">
              <span className="text-[10px] text-slate-500 font-mono truncate">
                {mode === 'tool' ? tool?.name : server?.name}
              </span>
              {mode !== 'ai' && (
                <>
                  <span className="text-slate-300">•</span>
                  {mode === 'tool' ? (
                    (() => {
                      const attachedCount = mcpServersList.filter(s => Array.isArray(s.tools) && s.tools.includes(tool?.id)).length;
                      return (
                        <span className={`inline-flex items-center text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                          attachedCount > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {attachedCount > 0 ? `Attached (${attachedCount} ${attachedCount === 1 ? 'Server' : 'Servers'})` : 'Unattached'}
                        </span>
                      );
                    })()
                  ) : (
                    <span className={`inline-flex items-center text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                      isDeployed ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {isDeployed ? 'Deployed' : 'Draft'}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
        <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors shrink-0 ml-2">
            <X className="w-4 h-4" />
          </button>
      </div>

      {/* Tabs Switcher */}
      <div className="flex border-b border-slate-100 bg-slate-50 shrink-0 p-1">
        {mode !== 'tool' && (
          <button
            onClick={() => setActiveTab('test')}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'test' 
                ? 'bg-white text-blue-600 shadow-sm' 
                : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'
            }`}
          >
            {mode === 'server' || mode === 'ai' ? '1. Chat' : '1. Test'}
          </button>
        )}
        <button
          onClick={() => setActiveTab('inspector')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
            activeTab === 'inspector' 
              ? 'bg-white text-blue-600 shadow-sm' 
              : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'
          }`}
        >
          {mode === 'tool' ? '1. Inspect' : '2. Inspect'}
        </button>
        
        {mode !== 'ai' && (
          <button
            onClick={() => setActiveTab('deploy')}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'deploy' 
                ? 'bg-white text-blue-600 shadow-sm' 
                : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'
            }`}
          >
            {mode === 'tool' ? '2. Attach to MCP' : '3. Deploy / Endpoint'}
          </button>
        )}
      </div>

      {/* Sidebar Content */}
      <div className={`flex-1 overflow-y-auto bg-slate-50 ${activeTab === 'test' && (mode === 'server' || mode === 'ai' || tool?.config?.type === 'mcp') ? 'p-2 flex flex-col' : 'p-5 space-y-5'}`}>
        {activeTab === 'inspector' ? (
          <MCPInspector tool={tool} server={server} mode={mode} selectedApiKey={selectedApiKey} />
        ) : activeTab === 'test' ? (
          mode === 'server' || mode === 'ai' ? (
            <UnifiedChatbot server={server} mode={mode} testVariables={testVariables} selectedApiKey={selectedApiKey} />
          ) : (
            tool?.config?.type === 'mcp' ? (
              <UnifiedChatbot tool={tool} mode={mode} testVariables={testVariables} selectedApiKey={selectedApiKey} />
            ) : (
              <>
                {/* Input Variables Section */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Test Parameters</h3>
                    <span className="text-[10px] text-slate-500 font-medium">({detectedVars.length} variables detected)</span>
                  </div>

                  {detectedVars.length === 0 ? (
                    <p className="text-xs text-slate-500 italic py-2 text-center">
                      No dynamic variables parsed in this tool schema.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {detectedVars.map(v => {
                        const toolParams = tool ? extractToolParams(tool) : [];
                        const fieldMeta = toolParams.find(f => f.name === v);
                        const anyTool = tool as any;
                        const prop = anyTool?.inputSchema?.properties?.[v] || anyTool?.schema?.properties?.[v];
                        const isRequired = anyTool?.inputSchema?.required?.includes(v) || anyTool?.schema?.required?.includes(v) || fieldMeta?.required || false;
                        const rawType = (fieldMeta?.type || prop?.type || 'string').toLowerCase();
                        const isEnum = rawType === 'enum' || (fieldMeta?.enumOptions && fieldMeta.enumOptions.length > 0) || (Array.isArray(prop?.enum) && prop.enum.length > 0);
                        const enumOptions: string[] = (fieldMeta?.enumOptions && fieldMeta.enumOptions.length > 0)
                          ? fieldMeta.enumOptions
                          : (Array.isArray(prop?.enum) ? prop.enum.map((opt: any) => String(opt)) : []);
                        const isBoolean = rawType === 'boolean' || rawType === 'bool';
                        const isNumber = rawType === 'number' || rawType === 'int' || rawType === 'integer';

                        return (
                          <div key={v} className="flex flex-col gap-1.5 border-b border-slate-100 pb-2.5 last:border-0 last:pb-0">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-slate-700 font-mono flex items-center gap-1">
                                {`{{${v}}}`} {isRequired && <span className="text-red-500">*</span>}
                              </label>
                              <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono uppercase font-bold border ${
                                isEnum
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : isBoolean
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : isNumber
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}>
                                {isEnum ? 'ENUM' : isBoolean ? 'BOOLEAN' : isNumber ? 'NUMBER' : rawType}
                              </span>
                            </div>

                            {isEnum ? (
                              <div className="space-y-1.5">
                                <select
                                  value={testVariables[v] || ''}
                                  onChange={(e) => setTestVariables(prev => ({ ...prev, [v]: e.target.value }))}
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer shadow-2xs"
                                >
                                  <option value="">-- Choose {v} option --</option>
                                  {enumOptions.map(opt => (
                                    <option key={opt} value={opt}>{opt}</option>
                                  ))}
                                </select>
                                {enumOptions.length > 0 && (
                                  <div className="flex items-center gap-1 flex-wrap pt-0.5">
                                    {enumOptions.map(opt => (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() => setTestVariables(prev => ({ ...prev, [v]: opt }))}
                                        className={`text-[9px] px-2 py-0.5 rounded font-mono border transition-colors cursor-pointer ${
                                          testVariables[v] === opt
                                            ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                            : 'bg-indigo-50/70 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                                        }`}
                                      >
                                        {opt}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ) : isBoolean ? (
                              <select
                                value={testVariables[v] || 'true'}
                                onChange={(e) => setTestVariables(prev => ({ ...prev, [v]: e.target.value }))}
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer shadow-2xs"
                              >
                                <option value="true">true</option>
                                <option value="false">false</option>
                              </select>
                            ) : isNumber ? (
                              <input
                                type="number"
                                value={testVariables[v] || ''}
                                onChange={(e) => setTestVariables(prev => ({ ...prev, [v]: e.target.value }))}
                                placeholder={`Enter number for ${v}...`}
                                className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all w-full"
                              />
                            ) : (
                              <input
                                type="text"
                                value={testVariables[v] || ''}
                                onChange={(e) => setTestVariables(prev => ({ ...prev, [v]: e.target.value }))}
                                placeholder={`Enter test value for ${v}...`}
                                className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all w-full"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <button
                    onClick={handleRunTest}
                    disabled={isTesting}
                    className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/60 disabled:cursor-not-allowed text-white font-semibold text-xs py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors shadow-sm"
                  >
                    {isTesting ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                        Running Execution...
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Test Execution
                      </>
                    )}
                  </button>
                </div>

                {/* Test Results Output Panel */}
                {testResponse && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3 animate-fade-in">
                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider border-b border-slate-100 pb-2">
                      Execution Output
                    </h3>

                    {testResponse.error ? (
                      <div className="p-3 bg-rose-50 border border-rose-100 rounded-lg flex gap-2.5 text-xs text-rose-700 leading-relaxed font-sans">
                        <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold">Execution Failed:</span> {testResponse.error}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-500">Status Code:</span>
                          <span className={`font-bold px-2 py-0.5 rounded ${
                            testResponse.response?.status >= 200 && testResponse.response?.status < 300
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}>
                            {testResponse.response?.status} {testResponse.response?.statusText}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Target Endpoint</span>
                          <div className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 text-[10px] font-mono text-slate-700 break-all select-all">
                            <span className="font-bold text-blue-600 mr-1.5">{testResponse.request?.method}</span>
                            {testResponse.request?.url}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Returned Output & Multimedia</span>
                          <MediaViewer
                            data={testResponse.response?.data}
                            inputData={testVariables}
                            allowCopyInput={true}
                            title="Execution Output"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )
          )
        ) : (
          mode === 'tool' ? (
          <div className="space-y-4">
            {/* Informational Banner */}
            <div className="bg-gradient-to-r from-blue-50/80 to-indigo-50/80 border border-blue-100 rounded-xl p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                  <Server className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wide">
                    Deploy Tool via MCP Servers
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Tools are exclusively accessible and executed through MCP servers. Attach this tool to your MCP servers below so external AI clients, Claude, Cursor, and ChatGPT can execute it.
                  </p>
                </div>
              </div>
            </div>

            {/* Connected MCP Servers Section */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Server className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Connected MCP Servers
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                    {tool ? mcpServersList.filter(s => Array.isArray(s.tools) && s.tools.includes(tool.id)).length : 0} / {mcpServersList.length}
                  </span>
                </div>
                
                <button
                  onClick={() => {
                    setNewServerName('');
                    setNewServerDescription('');
                    setNewServerAutoDeploy(true);
                    setCreateServerError('');
                    setIsCreateServerModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create MCP Server</span>
                </button>
              </div>

              {mcpServersList.length === 0 ? (
                <div className="text-center py-8 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-3">
                  <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <Server className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">No MCP Servers Found</h4>
                    <p className="text-[11px] text-slate-500 mt-1 max-w-xs mx-auto">
                      Create an MCP server to attach and deploy this tool for AI agent access.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setNewServerName('');
                      setNewServerDescription('');
                      setNewServerAutoDeploy(true);
                      setCreateServerError('');
                      setIsCreateServerModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create &amp; Attach First MCP Server</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto custom-scrollbar pr-1">
                  {mcpServersList.map(srv => {
                    const isConnected = !!(tool && Array.isArray(srv.tools) && srv.tools.includes(tool.id));
                    const isSrvDeployed = srv.config?.isDeployed !== false;
                    const toolCount = Array.isArray(srv.tools) ? srv.tools.length : 0;

                    return (
                      <div
                        key={srv.id}
                        onClick={() => handleToggleMcpServer(srv.id, isConnected)}
                        className={`group relative flex items-start gap-3 p-3 border rounded-xl cursor-pointer transition-all ${
                          isConnected 
                            ? 'bg-emerald-50/70 border-emerald-300 shadow-xs' 
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-all ${
                          isConnected 
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs' 
                            : 'bg-white border-slate-300 group-hover:border-slate-400'
                        }`}>
                          {isConnected && <Check className="w-3 h-3 text-white stroke-[3]" />}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {srv.name}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                                isSrvDeployed 
                                  ? 'bg-emerald-100 text-emerald-800' 
                                  : 'bg-slate-100 text-slate-600'
                              }`}>
                                {isSrvDeployed ? 'Deployed' : 'Draft'}
                              </span>
                              <span className="text-[10px] text-slate-400 font-medium">
                                {toolCount} {toolCount === 1 ? 'tool' : 'tools'}
                              </span>
                            </div>
                          </div>

                          {srv.skillDescription && (
                            <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                              {srv.skillDescription}
                            </p>
                          )}

                          <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-100/80 text-[10px]">
                            <span className={`font-semibold ${isConnected ? 'text-emerald-700' : 'text-slate-500'}`}>
                              {isConnected ? '✓ Tool Attached to this MCP Server' : 'Click to attach tool'}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Create MCP Server Popup Modal */}
            {isCreateServerModalOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden animate-scale-in">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
                        <Server className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Create &amp; Attach MCP Server</h3>
                        <p className="text-[11px] text-slate-500">This tool will be attached upon server creation</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setIsCreateServerModalOpen(false)}
                      className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form onSubmit={handleCreateMcpServer} className="p-5 space-y-4">
                    {createServerError && (
                      <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                        {createServerError}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        MCP Server Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={newServerName}
                        onChange={(e) => setNewServerName(e.target.value)}
                        placeholder="e.g. Workspace Tools Gateway, Analytics MCP"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all font-medium"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Description / Skill Instructions (Optional)
                      </label>
                      <textarea
                        rows={3}
                        value={newServerDescription}
                        onChange={(e) => setNewServerDescription(e.target.value)}
                        placeholder="Describe what capabilities this MCP server provides to AI models and client agents..."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all resize-none"
                      />
                    </div>

                    <label className="flex items-center gap-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-100/70 transition-colors">
                      <input
                        type="checkbox"
                        checked={newServerAutoDeploy}
                        onChange={(e) => setNewServerAutoDeploy(e.target.checked)}
                        className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 border-slate-300"
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <div className="font-bold text-slate-800">Deploy Server Immediately</div>
                        <div className="text-[11px] text-slate-500">Expose endpoint for external MCP agent clients right away</div>
                      </div>
                    </label>

                    <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setIsCreateServerModalOpen(false)}
                        className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isCreatingServer || !newServerName.trim()}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
                      >
                        {isCreatingServer ? (
                          <>
                            <span className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                            <span>Creating...</span>
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Create &amp; Attach</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        ) : mode === 'server' ? (
            <>
              {/* Deploy Controls Panel for Server */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm text-center space-y-4">
                <div className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center border ${
                  isDeployed 
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-600' 
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}>
                  <Power className="w-6 h-6" />
                </div>

                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    {isDeployed ? 'MCP Server Active & Deployed' : 'Deploy MCP Server'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
                    {isDeployed 
                      ? 'This MCP server is deployed and actively serving attached tools to Claude, Cursor, ChatGPT, and external agents.'
                      : 'Deploy this MCP server to activate endpoints and expose all attached tools to external AI clients.'
                    }
                  </p>
                </div>

                <button
                  onClick={handleDeployToggle}
                  disabled={isUpdatingDeploy}
                  className={`w-full py-2.5 rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm ${
                    isDeployed 
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900' 
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  {isUpdatingDeploy ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-slate-500/20 border-t-slate-700 rounded-full animate-spin"></span>
                      Processing...
                    </>
                  ) : isDeployed ? (
                    <>
                      <X className="w-3.5 h-3.5" />
                      Undeploy MCP Server
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-3.5 h-3.5" />
                      Deploy MCP Server
                    </>
                  )}
                </button>

                {deployedAt && isDeployed && (
                  <div className="text-[10px] font-mono text-slate-400">
                    Deployed at: {new Date(deployedAt).toLocaleString()}
                  </div>
                )}
              </div>

              {/* API Key Credentials Picker & Usage instructions for Server */}
              {isDeployed && (
                <>
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3.5">
                    <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2">
                      <Key className="w-4 h-4 text-blue-500" />
                      <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        Credentials &amp; Access Keys
                      </h3>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase">Select API Key for cURL generation</label>
                      {apiKeys.length === 0 ? (
                        <div className="p-2.5 bg-amber-50 border border-amber-100 rounded-lg text-[11px] text-amber-700 leading-relaxed font-sans">
                          No API Keys found. Please create an API Key under the **Settings menu** to generate ready-to-test CURL templates.
                        </div>
                      ) : (
                        <select
                          value={selectedApiKey}
                          onChange={(e) => setSelectedApiKey(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium text-slate-700"
                        >
                          {apiKeys.map((k) => (
                            <option key={k.id} value={k.keyHash}>
                              {k.name} ({k.keyHash.substring(0, 11)}...)
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  {/* Endpoint URLs and command panels */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-2 gap-2">
                      <div className="flex items-center gap-1.5">
                        <Terminal className="w-4 h-4 text-blue-500" />
                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                          MCP Server Connection Endpoints
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                        <button
                          onClick={() => setMcpEndpointTab('sse')}
                          className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all ${
                            mcpEndpointTab === 'sse'
                              ? 'bg-white text-indigo-700 shadow-sm'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          SSE Endpoint
                        </button>
                        <button
                          onClick={() => setMcpEndpointTab('http')}
                          className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all ${
                            mcpEndpointTab === 'http'
                              ? 'bg-white text-indigo-700 shadow-sm'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          HTTP Endpoint
                        </button>
                      </div>
                    </div>

                    {/* URL */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase">
                        <span>{mcpEndpointTab === 'sse' ? 'GET Connection URL' : 'POST Request Execution URL'}</span>
                        <button 
                          onClick={() => copyToClipboard('url', getExecuteUrl())}
                          className="text-blue-600 hover:text-blue-700 font-semibold"
                        >
                          {copiedText === 'url' ? 'Copied!' : 'Copy Link'}
                        </button>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-[10px] font-mono text-slate-700 break-all select-all flex items-center justify-between gap-2">
                        <span className="truncate">{getExecuteUrl()}</span>
                      </div>
                    </div>

                    {/* CURL Command */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase">
                        <span>cURL Code Snippet</span>
                        <button 
                          onClick={() => copyToClipboard('curl', getCurlCommand())}
                          className="text-blue-600 hover:text-blue-700 font-semibold"
                        >
                          {copiedText === 'curl' ? 'Copied!' : 'Copy Code'}
                        </button>
                      </div>
                      <pre className="bg-slate-900 text-emerald-400 rounded-lg p-3.5 text-[9px] font-mono overflow-x-auto leading-relaxed select-all">
                        {getCurlCommand()}
                      </pre>
                    </div>
                  </div>
                </>
              )}
            </>
          ) : null
        )}
      </div>
    </div>
  );
}

