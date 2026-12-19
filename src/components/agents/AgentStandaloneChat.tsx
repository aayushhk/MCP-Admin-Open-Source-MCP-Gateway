import React, { useState, useEffect, useRef } from 'react';
import { 
  Bot, Send, Sparkles, RefreshCw, Terminal, 
  ChevronDown, ChevronRight, Globe, Calculator, BookOpen,
  CheckCircle2, AlertCircle, ShieldAlert, Activity, ArrowRight,
  Radio, Layers, Copy, Check, Lock, LogIn, UserPlus, Eye, EyeOff,
  Github, User, ShieldCheck, LogOut, ArrowLeft, Mail, Clock
} from 'lucide-react';
import { AgentChatMessage } from '../../types';
import { MarkdownMessage } from '../common/MarkdownMessage';
import { MediaViewer } from '../common/MediaViewer';

interface AgentStandaloneChatProps {
  agentId: string;
  isWidgetMode?: boolean;
}

export function AgentStandaloneChat({
  agentId,
  isWidgetMode = false
}: AgentStandaloneChatProps) {
  const [agentData, setAgentData] = useState<any>(null);
  const [messages, setMessages] = useState<AgentChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isExpired, setIsExpired] = useState(false);
  const [expiredReason, setExpiredReason] = useState<string>('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [privateAgentName, setPrivateAgentName] = useState<string>('Private AI Agent');
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string>(() => {
    return 'sess_' + Math.random().toString(36).substring(2, 10);
  });
  const [expandedToolMap, setExpandedToolMap] = useState<Record<string, boolean>>({});
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Private Auth Form State
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [showResendPrompt, setShowResendPrompt] = useState(false);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [resendLoading, setResendLoading] = useState(false);
  const [currentUsername, setCurrentUsername] = useState<string | null>(() => {
    return localStorage.getItem('githubUsername') || localStorage.getItem('userId') || null;
  });

  // 1-second countdown ticker for 60s cooldown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  const handleResendVerification = async (targetEmail?: string) => {
    const emailToSend = targetEmail || unverifiedEmail || authEmail.trim();
    if (!emailToSend) return;

    setResendLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailToSend })
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.cooldownRemaining) {
          setResendCooldown(data.cooldownRemaining);
        }
        throw new Error(data.error || 'Failed to send confirmation email.');
      }

      setResendCooldown(data.cooldown || 60);
      setAuthSuccess(data.message || `A fresh confirmation email has been dispatched to ${emailToSend}. The old verification link was revoked.`);
      setShowResendPrompt(true);
      setUnverifiedEmail(emailToSend);
    } catch (err: any) {
      setAuthError(err.message || 'Could not send verification email. Please try again.');
    } finally {
      setResendLoading(false);
    }
  };

  const handleCopyMessage = (msgId: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMsgId(msgId);
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const getAuthToken = () => {
    return localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
  };

  const fetchAgentInfo = async () => {
    setIsLoading(true);
    setFetchError(null);
    setAuthError(null);

    const token = getAuthToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const res = await fetch(`/api/agents/${agentId}/public`, { headers });
      const text = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(text);
      } catch (parseErr) {
        // If response is HTML or text, handle gracefully
        if (res.status === 403 || res.status === 401) {
          setIsPrivate(true);
          setIsExpired(false);
          setAuthError('Authentication required to access this agent.');
          setAgentData(null);
          return;
        }
        if (res.status === 404) {
          throw new Error(`Agent ID "${agentId}" was not found. Please verify the URL.`);
        }
        throw new Error(`Agent service unavailable (${res.status}). Please verify the agent link.`);
      }

      // Check for private agent requires auth
      if (data.isPrivate || data.requiresAuth || res.status === 403 || res.status === 401) {
        setIsPrivate(true);
        setIsExpired(false);
        setPrivateAgentName(data.name || 'Private AI Agent');
        setAuthError(data.error || 'This AI agent is set to Private. Please sign in with the owner account.');
        setCurrentUsername(localStorage.getItem('githubUsername') || data.currentUser || null);
        setAgentData(null);
        return;
      }

      // Check if trigger is expired or switched to MCP server
      if (data.isExpired || (data.triggerType && data.triggerType !== 'chat')) {
        setIsExpired(true);
        setIsPrivate(false);
        setExpiredReason(
          data.error || 
          `This agent's trigger is currently set to ${data.triggerType === 'mcp_server' ? 'MCP Server' : data.triggerType || 'an external trigger'}. Web chat embedding is deactivated.`
        );
        setAgentData(data);
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || `Agent unavailable (${res.status})`);
      }

      // Successfully loaded agent
      setIsExpired(false);
      setIsPrivate(false);
      setAgentData(data);
      const cfg = data.chatTriggerConfig || {};
      const greeting = `Hello! I am ${cfg.widgetTitle || data.name || 'your AI assistant'}. How can I help you today?`;
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          content: greeting,
          timestamp: new Date().toISOString()
        }
      ]);
    } catch (err: any) {
      console.error('Failed to load agent:', err);
      setFetchError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAgentInfo();
  }, [agentId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Handle Login & Signup Submission for Private Agent
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);
    setAuthLoading(true);

    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authEmail.trim(), password: authPassword })
      });

      const data = await res.json();

      if (res.status === 403 || data.requiresVerification || data.unverifiedEmail) {
        const target = data.unverifiedEmail || authEmail.trim();
        setUnverifiedEmail(target);
        setShowResendPrompt(true);
        if (typeof data.cooldownRemaining === 'number') {
          setResendCooldown(data.cooldownRemaining);
        } else if (authMode === 'signup') {
          setResendCooldown(60);
        }
        setAuthSuccess(data.message || 'Confirmation email already sent. Do you want a new confirmation email to verify your email address?');
        setAuthLoading(false);
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      if (!data.token) {
        setAuthSuccess(data.message || `Verification email sent to ${authEmail}! Please check your inbox.`);
        setAuthMode('login');
        setAuthLoading(false);
        return;
      }

      const userToStore = data.username || (data.user && data.user.username) || authEmail.trim();
      const tokenToStore = data.token;
      const isAdminToStore = data.isAdmin || (data.user && data.user.isAdmin) || false;

      localStorage.setItem('githubUsername', userToStore);
      localStorage.setItem('githubToken', tokenToStore);
      localStorage.setItem('token', tokenToStore);
      localStorage.setItem('userId', userToStore);
      localStorage.setItem('isAdmin', isAdminToStore ? 'true' : 'false');
      setCurrentUsername(userToStore);

      // Re-fetch agent info with fresh token to verify ownership & unlock chat immediately
      const verifyHeaders = { 'Authorization': `Bearer ${tokenToStore}` };
      const verifyRes = await fetch(`/api/agents/${agentId}/public`, { headers: verifyHeaders });
      const verifyText = await verifyRes.text();
      let verifyData: any = {};
      try {
        verifyData = JSON.parse(verifyText);
      } catch (e) {
        verifyData = {};
      }

      if (verifyRes.ok && !verifyData.isPrivate && !verifyData.requiresAuth) {
        setIsPrivate(false);
        setIsExpired(false);
        setAgentData(verifyData);
        const cfg = verifyData.chatTriggerConfig || {};
        const greeting = `Hello! I am ${cfg.widgetTitle || verifyData.name || 'your AI assistant'}. How can I help you today?`;
        setMessages([
          {
            id: 'welcome',
            role: 'assistant',
            content: greeting,
            timestamp: new Date().toISOString()
          }
        ]);
      } else if (verifyData.requiresAuth || verifyData.isPrivate) {
        setAuthError(`Signed in as "${userToStore}", but this account does not own this private agent. Please sign in with the owner account.`);
      } else {
        // Fallback re-fetch
        fetchAgentInfo();
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed. Please verify your credentials.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Handle GitHub OAuth popup login
  const handleOAuthLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/github/url');
      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Failed to initialize GitHub OAuth');
      }

      const width = 600, height = 700;
      const left = window.screen.width / 2 - width / 2;
      const top = window.screen.height / 2 - height / 2;
      const popup = window.open(
        data.url,
        'GitHub OAuth',
        `width=${width},height=${height},left=${left},top=${top},status=no,resizable=yes,scrollbars=yes`
      );

      if (!popup) throw new Error('Popup blocker active. Please allow popups for this site.');

      const handleMessage = async (event: MessageEvent) => {
        if (event.data && event.data.type === 'OAUTH_AUTH_SUCCESS') {
          window.removeEventListener('message', handleMessage);
          const payload = event.data.payload || event.data;
          const { token, username, isAdmin } = payload;
          localStorage.setItem('githubUsername', username);
          localStorage.setItem('githubToken', token);
          localStorage.setItem('token', token);
          localStorage.setItem('userId', username);
          localStorage.setItem('isAdmin', isAdmin ? 'true' : 'false');
          setCurrentUsername(username);
          setAuthLoading(false);
          fetchAgentInfo();
        }
      };
      window.addEventListener('message', handleMessage);
    } catch (err: any) {
      setAuthError(err.message || 'Failed to start GitHub OAuth.');
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('githubUsername');
    localStorage.removeItem('githubToken');
    localStorage.removeItem('token');
    localStorage.removeItem('userId');
    localStorage.removeItem('isAdmin');
    setCurrentUsername(null);
    setAuthError(null);
    setAuthSuccess(null);
    setAuthEmail('');
    setAuthPassword('');
  };

  const cfg = agentData?.chatTriggerConfig || {};
  const primaryColor = cfg.primaryColor || '#4f46e5';
  const title = cfg.widgetTitle || agentData?.name || 'AI Assistant';
  const subtitle = cfg.widgetSubtitle || 'Autonomous Assistant';
  const placeholderText = cfg.placeholderText || 'Ask anything...';
  const starterMessages = cfg.starterMessages || [];
  const showToolBadges = cfg.showToolBadges !== false;

  const toggleToolExpand = (toolKey: string) => {
    setExpandedToolMap(prev => ({
      ...prev,
      [toolKey]: !prev[toolKey]
    }));
  };

  const getToolIcon = (name: string, type?: string) => {
    const n = (name || '').toLowerCase();
    if (n.includes('web') || n.includes('search')) return <Globe className="w-3.5 h-3.5 text-blue-500" />;
    if (n.includes('calc') || n.includes('math')) return <Calculator className="w-3.5 h-3.5 text-amber-500" />;
    if (n.includes('kb') || n.includes('knowledge') || type === 'kb') return <BookOpen className="w-3.5 h-3.5 text-purple-500" />;
    return <Terminal className="w-3.5 h-3.5 text-indigo-500" />;
  };

  const handleSend = async (textToSend?: string) => {
    const query = textToSend || inputValue;
    if (!query.trim() || isLoading || isExpired || isPrivate) return;

    const userMsg: AgentChatMessage = {
      id: 'usr_' + Date.now(),
      role: 'user',
      content: query.trim(),
      timestamp: new Date().toISOString()
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setIsLoading(true);

    const token = getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const res = await fetch(`/api/agents/${agentId}/public-chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: query.trim(),
          sessionId
        })
      });

      const resText = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(resText);
      } catch (parseErr) {
        throw new Error(`Server returned invalid response (${res.status})`);
      }

      if (data.isPrivate || data.requiresAuth || (res.status === 403 && data.isPrivate)) {
        setIsPrivate(true);
        setAuthError(data.error || 'Access denied: Please sign in with the owner account to chat.');
        return;
      }

      if (res.status === 403 || data.isExpired) {
        setIsExpired(true);
        setExpiredReason(data.error || 'This agent trigger was switched to MCP Server. Web embed expired.');
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || 'Failed to process request');
      }

      const assistantMsg: AgentChatMessage = {
        id: 'ast_' + Date.now(),
        role: 'assistant',
        content: data.response || 'Task completed.',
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
          content: `Sorry, I encountered an issue: ${err.message}`,
          timestamp: new Date().toISOString()
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetSession = () => {
    setSessionId('sess_' + Math.random().toString(36).substring(2, 10));
    setExpandedToolMap({});
    const greeting = `Conversation reset. How can I help you?`;
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content: greeting,
        timestamp: new Date().toISOString()
      }
    ]);
  };

  // 1. PRIVATE AGENT AUTHENTICATION VIEW
  if (isPrivate) {
    return (
      <div className={`flex flex-col h-full w-full min-h-screen items-center justify-center p-4 sm:p-6 bg-slate-900 text-slate-100 ${isWidgetMode ? 'min-h-[500px] bg-slate-950 p-3' : ''}`}>
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900 animate-in fade-in zoom-in-95 duration-200">
          
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-700 p-6 text-white text-center relative">
            <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center mx-auto mb-3 border border-white/20 shadow-md">
              <Lock className="w-7 h-7 text-white" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-white/20 border border-white/25 text-white mb-2 shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              Private AI Agent
            </div>
            <h2 className="text-lg font-bold text-white tracking-tight leading-snug">
              {privateAgentName}
            </h2>
            <p className="text-xs text-indigo-100 mt-1">
              Owner authentication is required to access and chat with this private agent.
            </p>
          </div>

          <div className="p-6 space-y-4">
            
            {/* If user is signed in but not the owner */}
            {currentUsername && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-800">
                    <User className="w-4 h-4 text-amber-600" />
                    <span>Signed in as: <span className="font-mono text-slate-900">{currentUsername}</span></span>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="text-[11px] font-medium text-amber-700 hover:text-amber-900 underline flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" />
                    Log Out
                  </button>
                </div>
                <p className="text-[11px] text-amber-700 leading-relaxed">
                  This account does not have permission for this agent. Please sign in with the owner account below.
                </p>
              </div>
            )}

            {/* Mode Switch Tabs */}
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                  setAuthSuccess(null);
                }}
                className={`py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthError(null);
                  setAuthSuccess(null);
                }}
                className={`py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  authMode === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create Account</span>
              </button>
            </div>

            {/* Unverified Account Prompt & 60s Resend Action */}
            {showResendPrompt && unverifiedEmail && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200/90 shadow-2xs space-y-2.5 animate-in fade-in">
                <div className="flex items-start gap-2">
                  <Mail className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-amber-950">
                      Email Verification Required
                    </h4>
                    <p className="text-[11px] text-amber-800 leading-relaxed">
                      An email was sent to <strong className="font-semibold text-amber-950">{unverifiedEmail}</strong>. Please click on the link in your email to verify your account before logging in.
                    </p>
                    <p className="text-[10px] text-amber-700/80 font-medium pt-0.5">
                      Didn't receive the email verification link? Resend now
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleResendVerification(unverifiedEmail)}
                    disabled={resendLoading || resendCooldown > 0}
                    className="flex-1 py-2 px-3 bg-amber-600 hover:bg-amber-700 disabled:bg-amber-200 disabled:cursor-not-allowed text-white font-bold text-xs rounded-lg shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {resendLoading ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending...</span>
                      </>
                    ) : resendCooldown > 0 ? (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span>Resend in {resendCooldown}s</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Resend now</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowResendPrompt(false); setAuthError(null); }}
                    className="py-2 px-3 bg-white hover:bg-slate-100 border border-amber-200 text-slate-700 text-xs font-semibold rounded-lg transition-all cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Error & Success Messages */}
            {authError && !showResendPrompt && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{authError}</span>
              </div>
            )}

            {authSuccess && !showResendPrompt && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-xs text-emerald-800 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{authSuccess}</span>
              </div>
            )}

            {/* Auth Form with High Contrast Inputs */}
            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-800 mb-1.5">
                  Email Address or Username
                </label>
                <input
                  type="text"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                  autoFocus
                  className="w-full px-3.5 py-2.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-xl placeholder:text-slate-400 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all shadow-2xs"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-semibold text-slate-800">
                    Password
                  </label>
                </div>
                <div className="relative">
                  <input
                    type={showAuthPassword ? 'text' : 'password'}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="••••••••••••"
                    required
                    className="w-full pl-3.5 pr-10 py-2.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-xl placeholder:text-slate-400 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all shadow-2xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthPassword(!showAuthPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer transition-colors p-1"
                  >
                    {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading || !authEmail.trim() || !authPassword}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-semibold rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {authLoading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Verifying Access...</span>
                  </>
                ) : (
                  <>
                    <span>{authMode === 'login' ? 'Sign In & Access Agent' : 'Create Account & Access'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>

            <div className="relative flex items-center justify-center my-3">
              <div className="border-t border-slate-200 w-full" />
              <span className="bg-white px-2.5 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                or
              </span>
            </div>

            {/* GitHub OAuth Button */}
            <button
              type="button"
              onClick={handleOAuthLogin}
              disabled={authLoading}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Github className="w-4 h-4" />
              <span>Continue with GitHub</span>
            </button>

            {/* Recheck / Return Navigation */}
            <div className="pt-2 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100">
              <button
                type="button"
                onClick={fetchAgentInfo}
                disabled={isLoading}
                className="flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Retry Access Check</span>
              </button>
              
              <a
                href="/"
                className="flex items-center gap-1 text-slate-500 hover:text-slate-800 font-medium"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>MCP Admin Builder</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. EXPIRED OR TRIGGER CHANGED VIEW
  if (isExpired) {
    return (
      <div className={`flex flex-col h-full w-full min-h-screen items-center justify-center p-6 text-center bg-slate-50 text-slate-800 ${isWidgetMode ? 'min-h-[480px]' : ''}`}>
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200/80 p-6 flex flex-col items-center animate-in fade-in zoom-in-95 duration-200">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mb-4 shadow-xs">
            <ShieldAlert className="w-7 h-7" />
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/60 mb-2">
            <Radio className="w-3 h-3 text-amber-500 animate-pulse" />
            Embed Code Expired
          </span>

          <h2 className="text-base font-bold text-slate-900 mb-2">
            Trigger Changed to MCP Server
          </h2>

          <p className="text-xs text-slate-600 leading-relaxed mb-5">
            {expiredReason || 'This agent is no longer configured for public web embedding because its trigger mode was updated to MCP Server.'}
          </p>

          <div className="w-full bg-slate-50 rounded-xl p-3.5 border border-slate-200/60 text-left mb-5 space-y-2">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span>How to re-enable web chat:</span>
            </div>
            <ol className="list-decimal pl-4 text-[11px] text-slate-600 space-y-1">
              <li>Open the MCP Admin Builder</li>
              <li>Navigate to your Agent's Canvas layout</li>
              <li>Switch the trigger node from <b>MCP Server</b> back to <b>Chat / Embed Widget</b></li>
            </ol>
          </div>

          <button
            onClick={fetchAgentInfo}
            disabled={isLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Check Status Again</span>
          </button>
        </div>
      </div>
    );
  }

  // 3. ERROR VIEW
  if (fetchError && !agentData) {
    return (
      <div className="flex flex-col h-full w-full min-h-screen items-center justify-center p-6 text-center bg-slate-50">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-lg border border-slate-200 p-6 flex flex-col items-center">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mb-3">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 mb-1">Agent Unavailable</h3>
          <p className="text-xs text-slate-500 mb-4">{fetchError}</p>
          <button
            onClick={fetchAgentInfo}
            className="py-2 px-4 rounded-xl bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  // 4. MAIN CHATBOT INTERFACE
  return (
    <div className={`flex flex-col h-full w-full overflow-hidden ${isWidgetMode ? 'bg-white' : 'min-h-screen bg-slate-50'}`}>
      {/* Header */}
      <div
        className="px-4 py-3 text-white flex items-center justify-between shadow-sm shrink-0 select-none z-10"
        style={{ backgroundColor: primaryColor }}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-xs shadow-xs">
            <Bot className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-xs font-semibold leading-tight">{title}</h2>
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" title="Online" />
            </div>
            <p className="text-[10px] text-white/80 leading-tight">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleResetSession}
            title="Reset conversation"
            className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Messages Scroll Area - occupies all available vertical space */}
      <div className="flex-1 min-h-0 p-4 overflow-y-auto space-y-4 custom-scrollbar bg-slate-50/50">
        {messages.map((m, idx) => {
          const isUser = m.role === 'user';
          return (
            <div
              key={m.id || idx}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div className="flex items-center gap-1.5 mb-1 text-[10px] text-slate-400 px-1">
                {isUser ? <span>You</span> : <span className="font-medium text-slate-600">{title}</span>}
              </div>

              {/* Tool execution badges if present */}
              {showToolBadges && m.toolCalls && m.toolCalls.length > 0 && (
                <div className="w-full max-w-[95%] mb-2 space-y-1.5 animate-in fade-in duration-200">
                  <div className="flex items-center gap-1 px-1 text-[10px] text-slate-500 font-medium">
                    <Activity className="w-3 h-3 text-indigo-500" />
                    <span>Tools Executed ({m.toolCalls.length})</span>
                  </div>
                  {m.toolCalls.map((tc, tcIdx) => {
                    const toolKey = `${m.id || idx}_tool_${tcIdx}`;
                    const isExpanded = !!expandedToolMap[toolKey];
                    const isFailed = tc.status === 'failed';

                    return (
                      <div
                        key={tcIdx}
                        className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden text-xs transition-all"
                      >
                        <button
                          onClick={() => toggleToolExpand(toolKey)}
                          className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2 overflow-hidden">
                            {getToolIcon(tc.name, tc.toolType)}
                            <span className="font-semibold text-slate-800 text-[11px] truncate">
                              {tc.name}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono flex items-center gap-1 ${
                              isFailed 
                                ? 'bg-rose-100 text-rose-700' 
                                : 'bg-emerald-100 text-emerald-700'
                            }`}>
                              {isFailed ? <AlertCircle className="w-2.5 h-2.5" /> : <CheckCircle2 className="w-2.5 h-2.5" />}
                              {tc.durationMs ? `${tc.durationMs}ms` : 'executed'}
                            </span>
                          </div>
                          <div className="text-slate-400 ml-2">
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="p-3 bg-white border-t border-slate-100 space-y-3">
                            {tc.input && Object.keys(tc.input).length > 0 && (
                              <div>
                                <span className="text-slate-400 uppercase text-[9px] font-semibold block mb-1">
                                  Input Parameters:
                                </span>
                                <div className="bg-slate-900 text-indigo-300 p-2.5 rounded-lg font-mono text-[10px] overflow-x-auto border border-slate-800">
                                  <pre>{JSON.stringify(tc.input, null, 2)}</pre>
                                </div>
                              </div>
                            )}
                            <div>
                              <span className="text-slate-400 uppercase text-[9px] font-semibold block mb-1">
                                Output & Media:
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

              {/* Message Content Bubble with Markdown & Image Support */}
              <div
                className={`rounded-2xl px-4 py-3 max-w-[88%] shadow-2xs group relative ${
                  isUser
                    ? 'text-white'
                    : 'bg-white border border-slate-200 text-slate-800'
                }`}
                style={isUser ? { backgroundColor: primaryColor } : {}}
              >
                {isUser ? (
                  <div className="whitespace-pre-wrap text-xs leading-relaxed">{m.content}</div>
                ) : (
                  <MarkdownMessage content={m.content} />
                )}

                {/* Copy Button */}
                <div className={`flex justify-end mt-1.5 -mb-0.5 ${isUser ? 'opacity-75 hover:opacity-100' : ''}`}>
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(m.id || String(idx), m.content)}
                    className={`flex items-center gap-1 text-[10px] transition-colors bg-transparent border-none cursor-pointer ${
                      isUser ? 'text-white/80 hover:text-white' : 'text-slate-400 hover:text-indigo-600'
                    }`}
                    title="Copy message text"
                  >
                    {copiedMsgId === (m.id || String(idx)) ? (
                      <><Check className="w-3 h-3 text-emerald-400" /> <span className={isUser ? 'text-emerald-200' : 'text-emerald-600'}>Copied!</span></>
                    ) : (
                      <><Copy className="w-3 h-3" /> Copy</>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex flex-col items-start gap-1.5 animate-in fade-in duration-150">
            <div className="flex items-center gap-2 bg-white border border-slate-200 shadow-2xs rounded-xl px-3 py-2 text-xs text-slate-600">
              <Sparkles className="w-3.5 h-3.5 animate-spin" style={{ color: primaryColor }} />
              <span className="text-[11px] font-medium">Agent executing tools & reasoning...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Starter Suggestions */}
      {starterMessages.length > 0 && messages.length <= 2 && (
        <div className="px-3 py-2 flex flex-wrap gap-1.5 bg-white border-t border-slate-100 shrink-0">
          {starterMessages.map((msg: string, i: number) => (
            <button
              key={i}
              onClick={() => handleSend(msg)}
              className="px-2.5 py-1 rounded-full text-[11px] bg-slate-50 border border-slate-200 text-slate-700 hover:border-slate-400 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {msg}
            </button>
          ))}
        </div>
      )}

      {/* Input Docked to the Bottom - High Contrast Form Inputs */}
      <div className="border-t border-slate-200 bg-white shrink-0 z-10 shadow-xs">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 pb-1.5 flex items-center gap-2"
        >
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={placeholderText}
            disabled={isLoading || isExpired || isPrivate}
            style={{ color: '#000000' }}
            className="flex-1 px-3.5 py-2 text-xs text-black text-slate-950 bg-white border border-slate-300 rounded-xl placeholder:text-slate-500 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || isLoading || isExpired || isPrivate}
            className="p-2 text-white rounded-xl disabled:opacity-40 transition-opacity cursor-pointer shadow-xs hover:opacity-90"
            style={{ backgroundColor: primaryColor }}
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <div className="px-3 pb-2 pt-0.5 flex items-center justify-center select-none">
          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 font-medium">
            <span>Powered by</span>
            <span className="font-semibold text-slate-600">MCP Admin Gateway</span>
          </span>
        </div>
      </div>
    </div>
  );
}
