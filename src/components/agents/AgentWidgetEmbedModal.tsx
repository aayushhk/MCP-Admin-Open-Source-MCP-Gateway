import React, { useState } from 'react';
import { 
  X, MessageSquare, Copy, Check, ExternalLink, Code2, 
  Palette, Sliders, Shield, Sparkles, Send, Bot, Eye
} from 'lucide-react';
import { AgentChatWidgetConfig } from '../../types';
import { MarkdownMessage } from '../common/MarkdownMessage';

interface AgentWidgetEmbedModalProps {
  isOpen: boolean;
  onClose: () => void;
  agentId: string;
  agentName: string;
  config: AgentChatWidgetConfig;
  onUpdateConfig: (newConfig: AgentChatWidgetConfig) => void;
}

export function AgentWidgetEmbedModal({
  isOpen,
  onClose,
  agentId,
  agentName,
  config,
  onUpdateConfig
}: AgentWidgetEmbedModalProps) {
  const [activeTab, setActiveTab] = useState<'customize' | 'embed' | 'preview'>('customize');
  const [copiedType, setCopiedType] = useState<string | null>(null);

  // Local state for widget appearance
  const [widgetTitle, setWidgetTitle] = useState(config.widgetTitle || agentName);
  const [widgetSubtitle, setWidgetSubtitle] = useState(config.widgetSubtitle || 'Autonomous AI Assistant');
  const [primaryColor, setPrimaryColor] = useState(config.primaryColor || '#4f46e5');
  const [placeholderText, setPlaceholderText] = useState(config.placeholderText || 'Ask anything...');
  const [position, setPosition] = useState<'bottom-right' | 'bottom-left' | 'inline'>(config.position || 'bottom-right');
  const [showToolBadges, setShowToolBadges] = useState(config.showToolBadges !== false);
  const [starterMessages, setStarterMessages] = useState<string[]>(
    config.starterMessages || ['How can you help me?', 'What tools do you have access to?']
  );
  const [newStarterInput, setNewStarterInput] = useState('');
  const [allowedDomains, setAllowedDomains] = useState((config.allowedOrigins || ['*']).join(', '));

  // Interactive Live Preview state
  const [previewOpen, setPreviewOpen] = useState(true);
  const [previewMessages, setPreviewMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string; toolCalls?: any[] }>>([
    { role: 'assistant', text: `Hi there! I'm ${widgetTitle}. How can I help you today?` }
  ]);
  const [previewInput, setPreviewInput] = useState('');
  const [previewThinking, setPreviewThinking] = useState(false);

  if (!isOpen) return null;

  const origin = window.location.origin;
  const scriptCode = `<script src="${origin}/widget.js" data-agent-id="${agentId}" async></script>`;
  const iframeCode = `<iframe\n  src="${origin}/agents/${agentId}/widget"\n  width="100%"\n  height="600"\n  style="border: none; border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.1);"\n></iframe>`;
  const shareableUrl = `${origin}/agents/${agentId}/chat`;

  const handleCopy = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  const handleSave = () => {
    const updated: AgentChatWidgetConfig = {
      ...config,
      widgetTitle,
      widgetSubtitle,
      primaryColor,
      placeholderText,
      position,
      showToolBadges,
      starterMessages,
      allowedOrigins: allowedDomains.split(',').map(s => s.trim()).filter(Boolean)
    };
    onUpdateConfig(updated);
  };

  const handlePreviewSend = async (textToSend?: string) => {
    const query = textToSend || previewInput;
    if (!query.trim() || previewThinking) return;

    const newMsgs = [...previewMessages, { role: 'user' as const, text: query.trim() }];
    setPreviewMessages(newMsgs);
    setPreviewInput('');
    setPreviewThinking(true);

    try {
      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
      const res = await fetch(`/api/agents/${agentId}/public-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ message: query.trim() })
      });

      if (res.ok) {
        const data = await res.json();
        setPreviewMessages([
          ...newMsgs,
          { role: 'assistant', text: data.response || 'Task completed.', toolCalls: data.toolCalls }
        ]);
      } else {
        setPreviewMessages([
          ...newMsgs,
          { role: 'assistant', text: 'Simulated preview response: Ready to answer your questions!' }
        ]);
      }
    } catch {
      setPreviewMessages([
        ...newMsgs,
        { role: 'assistant', text: 'Simulated preview response: Ready to answer your questions!' }
      ]);
    } finally {
      setPreviewThinking(false);
    }
  };

  const colorPresets = [
    { name: 'Indigo', color: '#4f46e5' },
    { name: 'Violet', color: '#7c3aed' },
    { name: 'Emerald', color: '#059669' },
    { name: 'Blue', color: '#2563eb' },
    { name: 'Rose', color: '#e11d48' },
    { name: 'Amber', color: '#d97706' },
    { name: 'Slate', color: '#0f172a' }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Embeddable Chat Widget Configurator
              </h3>
              <p className="text-xs text-slate-500">
                Customize, test, and embed the chat widget on any website or app.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-100 px-6 bg-slate-50/50 gap-2 pt-2">
          <button
            onClick={() => setActiveTab('customize')}
            className={`px-3.5 py-2 text-xs font-medium rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === 'customize'
                ? 'bg-white text-indigo-600 border-indigo-600 shadow-2xs font-semibold'
                : 'text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            Appearance & Behavior
          </button>

          <button
            onClick={() => setActiveTab('embed')}
            className={`px-3.5 py-2 text-xs font-medium rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === 'embed'
                ? 'bg-white text-indigo-600 border-indigo-600 shadow-2xs font-semibold'
                : 'text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            Embed Code & Sharing
          </button>
        </div>

        {/* Main Body with Split View */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-100 text-slate-800">
          
          {/* Left Column: Form Controls */}
          <div className="md:col-span-6 p-6 space-y-5 overflow-y-auto">
            {activeTab === 'customize' ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Widget Title
                  </label>
                  <input
                    type="text"
                    value={widgetTitle}
                    onChange={(e) => setWidgetTitle(e.target.value)}
                    placeholder="e.g. Research Chatbot"
                    className="w-full px-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 placeholder:text-slate-400 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Subtitle / Status
                  </label>
                  <input
                    type="text"
                    value={widgetSubtitle}
                    onChange={(e) => setWidgetSubtitle(e.target.value)}
                    placeholder="e.g. MCP ADMIN"
                    className="w-full px-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 placeholder:text-slate-400 font-medium"
                  />
                </div>

                {/* Brand Color Picker */}
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                    Brand Color
                  </label>
                  <div className="flex items-center gap-2 mb-2">
                    {colorPresets.map((p) => (
                      <button
                        key={p.color}
                        type="button"
                        onClick={() => setPrimaryColor(p.color)}
                        className={`w-6 h-6 rounded-full transition-transform cursor-pointer flex items-center justify-center ${
                          primaryColor === p.color ? 'scale-110 ring-2 ring-offset-1 ring-slate-400' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: p.color }}
                      >
                        {primaryColor === p.color && <Check className="w-3 h-3 text-white" />}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="w-8 h-8 rounded border border-slate-200 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="w-28 px-2 py-1 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                {/* Placement & Toggles */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Placement
                    </label>
                    <select
                      value={position}
                      onChange={(e) => setPosition(e.target.value as any)}
                      className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium cursor-pointer"
                    >
                      <option value="bottom-right">Bottom Right</option>
                      <option value="bottom-left">Bottom Left</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Input Placeholder
                    </label>
                    <input
                      type="text"
                      value={placeholderText}
                      onChange={(e) => setPlaceholderText(e.target.value)}
                      placeholder="e.g. Ask anything..."
                      className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 placeholder:text-slate-400 font-medium"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-xs font-semibold text-slate-800">Show Tool Badges</span>
                    <p className="text-[11px] text-slate-500">Displays real-time step badges when tools are invoked.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={showToolBadges}
                    onChange={(e) => setShowToolBadges(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded cursor-pointer accent-indigo-600"
                  />
                </div>

                {/* Starter Prompts */}
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                    Starter Prompt Suggestions
                  </label>
                  <div className="space-y-1.5 mb-2">
                    {starterMessages.map((msg, i) => (
                      <div key={i} className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                        <span className="text-slate-800 font-medium">{msg}</span>
                        <button
                          type="button"
                          onClick={() => setStarterMessages(starterMessages.filter((_, idx) => idx !== i))}
                          className="text-slate-400 hover:text-rose-500 p-0.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add a suggestion chip..."
                      value={newStarterInput}
                      onChange={(e) => setNewStarterInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newStarterInput.trim()) {
                          e.preventDefault();
                          setStarterMessages([...starterMessages, newStarterInput.trim()]);
                          setNewStarterInput('');
                        }
                      }}
                      className="flex-1 px-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 placeholder:text-slate-400 font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newStarterInput.trim()) {
                          setStarterMessages([...starterMessages, newStarterInput.trim()]);
                          setNewStarterInput('');
                        }
                      }}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg cursor-pointer border border-slate-200"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Allowed Domains */}
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-slate-600" />
                    Allowed Domains / CORS
                  </label>
                  <input
                    type="text"
                    value={allowedDomains}
                    onChange={(e) => setAllowedDomains(e.target.value)}
                    placeholder="* or https://yourdomain.com, localhost"
                    className="w-full px-3 py-1.5 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 placeholder:text-slate-400 font-medium"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Use * for open access, or comma-separate allowed web domains.
                  </span>
                </div>
              </>
            ) : (
              /* Embed Code Tab */
              <div className="space-y-5">
                {/* 1. Script Tag */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-indigo-600" />
                      1. Floating Bubble Embed (Recommended)
                    </label>
                    <button
                      onClick={() => handleCopy(scriptCode, 'script')}
                      className="text-xs text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-medium cursor-pointer"
                    >
                      {copiedType === 'script' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedType === 'script' ? 'Copied!' : 'Copy Script'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Paste this snippet just before the closing <code>&lt;/body&gt;</code> tag on any web page:
                  </p>
                  <pre className="p-3 bg-slate-900 text-slate-200 text-[11px] font-mono rounded-xl overflow-x-auto border border-slate-800">
                    {scriptCode}
                  </pre>
                </div>

                {/* 2. Iframe */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-violet-600" />
                      2. Inline Iframe Container
                    </label>
                    <button
                      onClick={() => handleCopy(iframeCode, 'iframe')}
                      className="text-xs text-violet-600 hover:text-violet-800 flex items-center gap-1 font-medium cursor-pointer"
                    >
                      {copiedType === 'iframe' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedType === 'iframe' ? 'Copied!' : 'Copy Iframe'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Embed the agent directly into a page layout or dashboard:
                  </p>
                  <pre className="p-3 bg-slate-900 text-slate-200 text-[11px] font-mono rounded-xl overflow-x-auto border border-slate-800">
                    {iframeCode}
                  </pre>
                </div>

                {/* 3. Direct Shareable Link */}
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">Direct Shareable Link</span>
                    <a
                      href={shareableUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-medium"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      value={shareableUrl}
                      className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-600 select-all"
                    />
                    <button
                      onClick={() => handleCopy(shareableUrl, 'link')}
                      className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-xs font-medium text-slate-700 cursor-pointer flex items-center gap-1 shrink-0"
                    >
                      {copiedType === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      Copy
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Interactive Live Preview */}
          <div className="md:col-span-6 p-6 bg-slate-50/70 flex flex-col items-center justify-center min-h-[420px]">
            <div className="w-full max-w-sm flex flex-col items-center">
              <div className="w-full flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-indigo-600" />
                  Interactive Live Preview
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {position}
                </span>
              </div>

              {/* Chat Frame Mockup */}
              <div className="w-full bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col h-[400px]">
                {/* Header */}
                <div
                  className="px-4 py-3 text-white flex items-center justify-between transition-colors"
                  style={{ backgroundColor: primaryColor }}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
                      <Bot className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold leading-tight">{widgetTitle}</h4>
                      <p className="text-[10px] text-white/80 leading-tight">{widgetSubtitle}</p>
                    </div>
                  </div>
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                </div>

                {/* Messages Body */}
                <div className="flex-1 p-3.5 overflow-y-auto space-y-2.5 text-xs">
                  {previewMessages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      {showToolBadges && m.toolCalls && m.toolCalls.length > 0 && (
                        <div className="w-full max-w-[85%] mb-1.5 space-y-1">
                          {m.toolCalls.map((tc, tcIdx) => (
                            <div
                              key={tcIdx}
                              className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 text-[10px] flex items-center justify-between"
                            >
                              <span className="font-semibold text-slate-700 truncate">{tc.name}</span>
                              <span className="text-[9px] text-emerald-700 bg-emerald-100 px-1 py-0.2 rounded font-mono">
                                {tc.durationMs ? `${tc.durationMs}ms` : 'executed'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div
                        className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                          m.role === 'user'
                            ? 'text-white'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                        style={m.role === 'user' ? { backgroundColor: primaryColor } : {}}
                      >
                        {m.role === 'user' ? (
                          <div className="whitespace-pre-wrap">{m.text}</div>
                        ) : (
                          <MarkdownMessage content={m.text} />
                        )}
                      </div>
                    </div>
                  ))}

                  {previewThinking && (
                    <div className="flex justify-start">
                      <div className="bg-slate-100 text-slate-500 rounded-2xl px-3 py-2 text-xs flex items-center gap-1.5">
                        <div className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
                        <div className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce delay-100" />
                        <div className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce delay-200" />
                        <span className="text-[10px] ml-1">Thinking...</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Starter Chips */}
                {starterMessages.length > 0 && previewMessages.length <= 2 && (
                  <div className="px-3 py-1.5 flex flex-wrap gap-1.5 border-t border-slate-50 bg-slate-50/50">
                    {starterMessages.map((chip, idx) => (
                      <button
                        key={idx}
                        onClick={() => handlePreviewSend(chip)}
                        className="px-2.5 py-1 rounded-full text-[10px] bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 hover:text-indigo-600 transition-colors cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}

                {/* Input Bar */}
                <div className="border-t border-slate-100 bg-white">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handlePreviewSend();
                    }}
                    className="p-2 pb-1 flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={previewInput}
                      onChange={(e) => setPreviewInput(e.target.value)}
                      placeholder={placeholderText}
                      className="flex-1 px-3 py-1.5 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none placeholder:text-slate-400 font-medium"
                    />
                    <button
                      type="submit"
                      disabled={!previewInput.trim() || previewThinking}
                      className="p-1.5 text-white rounded-xl disabled:opacity-40 transition-opacity cursor-pointer"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>

                  <div className="px-2 pb-1.5 pt-0 flex items-center justify-center select-none">
                    <span className="inline-flex items-center gap-1 text-[9px] text-slate-400 font-medium">
                      <span>Powered by</span>
                      <span className="font-semibold text-slate-600">MCP Admin Gateway</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Simulated Floating Bubble */}
              <div className="mt-3 flex items-center gap-2">
                <span className="text-[11px] text-slate-400">Trigger bubble:</span>
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white shadow-md cursor-pointer"
                  style={{ backgroundColor: primaryColor }}
                >
                  <MessageSquare className="w-5 h-5" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-medium rounded-lg transition-colors cursor-pointer"
          >
            Close
          </button>

          <button
            onClick={() => {
              handleSave();
              onClose();
            }}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Apply Settings
          </button>
        </div>
      </div>
    </div>
  );
}
