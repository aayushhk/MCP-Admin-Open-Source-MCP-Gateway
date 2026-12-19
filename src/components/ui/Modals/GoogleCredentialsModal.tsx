import React, { useState, useEffect } from 'react';
import {
  X,
  Shield,
  ShieldCheck,
  Check,
  Copy,
  ExternalLink,
  Key,
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Sparkles,
  RefreshCw,
  Trash2,
  Layers,
  ArrowRight,
  Info,
  Globe,
  FileText,
  Calendar,
  Mail,
  Table,
  CheckSquare,
  Users
} from 'lucide-react';

interface GoogleCredentialsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  targetAppName?: string;
  initialMessage?: string;
}

export function GoogleCredentialsModal({
  isOpen,
  onClose,
  onSuccess,
  targetAppName,
  initialMessage
}: GoogleCredentialsModalProps) {
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  
  // Verification and save state
  const [verifyResult, setVerifyResult] = useState<{
    tested: boolean;
    valid: boolean;
    message: string;
    details?: any;
    error?: string;
  } | null>(null);

  const [currentConfig, setCurrentConfig] = useState<{
    configured: boolean;
    inVault: boolean;
    clientId: string;
    maskedClientId: string;
    hasSecret: boolean;
    source: string;
    configuredAt?: string;
  } | null>(null);

  const [notification, setNotification] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'credentials' | 'guide'>('credentials');
  const [expandedStep, setExpandedStep] = useState<number>(1);

  const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const redirectUri = `${appOrigin}/api/auth/google/callback`;

  // Fetch current Google OAuth config
  const fetchConfig = async () => {
    setIsLoadingConfig(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('githubToken') || '';
      const userId = localStorage.getItem('githubUsername') || 'user';
      const res = await fetch('/api/vault/google-oauth-config', {
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'x-user-id': userId
        }
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentConfig(data);
        if (data.clientId && !clientId) {
          setClientId(data.clientId);
        }
      }
    } catch (err) {
      console.error('Failed to load Google OAuth config:', err);
    } finally {
      setIsLoadingConfig(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchConfig();
      setVerifyResult(null);
      setNotification(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const copyToClipboard = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2500);
  };

  // Test and verify credentials with live Google OAuth probe
  const handleVerify = async () => {
    if (!clientId.trim()) {
      setNotification({ type: 'error', message: 'Please enter your Google Client ID.' });
      return;
    }
    if (!clientSecret.trim()) {
      setNotification({ type: 'error', message: 'Please enter your Google Client Secret.' });
      return;
    }

    setIsVerifying(true);
    setVerifyResult(null);
    setNotification(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('githubToken') || '';
      const res = await fetch('/api/vault/google-oauth-config/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : ''
        },
        body: JSON.stringify({
          clientId: clientId.trim(),
          clientSecret: clientSecret.trim()
        })
      });

      const data = await res.json();
      if (res.ok && data.valid) {
        setVerifyResult({
          tested: true,
          valid: true,
          message: data.message || 'Google Cloud OAuth 2.0 Web Client credentials verified successfully!',
          details: data.details
        });
        setNotification({
          type: 'success',
          message: 'Credentials verified with Google authentication servers.'
        });
      } else {
        setVerifyResult({
          tested: true,
          valid: false,
          message: data.error || 'Credentials verification failed.',
          error: data.error
        });
        setNotification({
          type: 'error',
          message: data.error || 'Google rejected the Client ID / Secret combination.'
        });
      }
    } catch (err: any) {
      setVerifyResult({
        tested: true,
        valid: false,
        message: err.message || 'Network error verifying credentials.',
        error: err.message
      });
      setNotification({
        type: 'error',
        message: 'Could not contact verification server.'
      });
    } finally {
      setIsVerifying(false);
    }
  };

  // Save credentials to Vault
  const handleSaveToVault = async () => {
    if (!clientId.trim() || !clientSecret.trim()) {
      setNotification({ type: 'error', message: 'Both Client ID and Client Secret are required.' });
      return;
    }

    setIsSaving(true);
    setNotification(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('githubToken') || '';
      const userId = localStorage.getItem('githubUsername') || 'user';
      const res = await fetch('/api/vault/google-oauth-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : '',
          'x-user-id': userId
        },
        body: JSON.stringify({
          clientId: clientId.trim(),
          clientSecret: clientSecret.trim()
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setNotification({
          type: 'success',
          message: 'Google Cloud OAuth credentials saved securely to your Vault!'
        });
        await fetchConfig();
        
        // Notify success callback after brief moment so user sees the success checkmark
        setTimeout(() => {
          if (onSuccess) {
            onSuccess();
          }
          onClose();
        }, 1200);
      } else {
        setNotification({
          type: 'error',
          message: data.error || 'Failed to save Google credentials to Vault.'
        });
      }
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Failed to save to Vault.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Remove credentials from Vault
  const handleDeleteConfig = async () => {
    if (!confirm('Are you sure you want to remove your Google Cloud credentials from Vault? Connected Google apps will require reconfiguration.')) {
      return;
    }

    setIsDeleting(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('githubToken') || '';
      const userId = localStorage.getItem('githubUsername') || 'user';
      const res = await fetch('/api/vault/google-oauth-config', {
        method: 'DELETE',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'x-user-id': userId
        }
      });
      if (res.ok) {
        setClientId('');
        setClientSecret('');
        setVerifyResult(null);
        setNotification({ type: 'info', message: 'Google Cloud credentials removed from Vault.' });
        await fetchConfig();
      }
    } catch (err: any) {
      setNotification({ type: 'error', message: 'Failed to delete credentials.' });
    } finally {
      setIsDeleting(false);
    }
  };

  const googleApiLinks = [
    { name: 'Google Drive API', icon: Globe, url: 'https://console.cloud.google.com/apis/library/drive.googleapis.com', desc: 'Read & write files, spreadsheets, and docs' },
    { name: 'Google Sheets API', icon: Table, url: 'https://console.cloud.google.com/apis/library/sheets.googleapis.com', desc: 'Read, edit, and append spreadsheet rows' },
    { name: 'Gmail API', icon: Mail, url: 'https://console.cloud.google.com/apis/library/gmail.googleapis.com', desc: 'Send emails and search mail messages' },
    { name: 'Google Calendar API', icon: Calendar, url: 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com', desc: 'Create, schedule, and sync calendar events' },
    { name: 'Google Docs API', icon: FileText, url: 'https://console.cloud.google.com/apis/library/docs.googleapis.com', desc: 'Create and format rich Google Docs' },
    { name: 'Google Tasks API', icon: CheckSquare, url: 'https://console.cloud.google.com/apis/library/tasks.googleapis.com', desc: 'Manage task lists and action items' },
    { name: 'Google People / Contacts API', icon: Users, url: 'https://console.cloud.google.com/apis/library/people.googleapis.com', desc: 'Access and manage contact entries' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div 
        className="relative w-full max-w-3xl max-h-[90vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/90 sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-gradient-to-tr from-blue-600/30 to-indigo-500/20 border border-blue-500/30 rounded-xl text-blue-400">
              <svg className="w-6 h-6" viewBox="0 0 24 24">
                <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"/>
                <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.6h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.9z"/>
                <path fill="#FBBC05" d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3 0-.8.1-1.6.4-2.3L1.9 7.3C.7 9.7 0 12.3 0 15.2s.7 5.5 1.9 7.9l3.7-2.9z"/>
                <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16c1.8 3.7 5.6 7 10.1 7z"/>
              </svg>
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-lg font-semibold text-white">Google Cloud OAuth 2.0 Credentials</h3>
                {currentConfig?.inVault ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 rounded-full">
                    <ShieldCheck className="w-3 h-3" /> Configured in Vault
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/30 rounded-full">
                    <AlertTriangle className="w-3 h-3" /> Vault Setup Required
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {targetAppName 
                  ? `Enter your Google Client ID & Secret to connect ${targetAppName} and Google Workspace apps.`
                  : 'Configure your own Google Cloud Client ID & Secret in your Vault to securely connect Google apps.'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-950/40 px-6">
          <button
            onClick={() => setActiveTab('credentials')}
            className={`flex items-center gap-2 py-3 px-4 text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'credentials'
                ? 'border-blue-500 text-blue-400 bg-blue-500/5'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Key className="w-4 h-4" />
            Vault Credentials & Verification
          </button>
          <button
            onClick={() => setActiveTab('guide')}
            className={`flex items-center gap-2 py-3 px-4 text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'guide'
                ? 'border-blue-500 text-blue-400 bg-blue-500/5'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            Step-by-Step Setup Guide & Cloud Console
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {initialMessage && (
            <div className="p-3.5 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-300 text-xs flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-400 mt-0.5 shrink-0" />
              <div>{initialMessage}</div>
            </div>
          )}

          {notification && (
            <div className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 animate-fadeIn ${
              notification.type === 'success'
                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
                : notification.type === 'error'
                ? 'bg-red-500/10 border border-red-500/30 text-red-300'
                : 'bg-blue-500/10 border border-blue-500/30 text-blue-300'
            }`}>
              {notification.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
              ) : notification.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
              ) : (
                <Info className="w-4 h-4 text-blue-400 mt-0.5 shrink-0" />
              )}
              <div className="flex-1">{notification.message}</div>
            </div>
          )}

          {/* Quick Copy Callback Box (Always shown at top) */}
          <div className="p-4 bg-slate-800/60 border border-slate-700/60 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-blue-400" />
                Required Google Cloud Console URIs (Copy these when creating credentials)
              </span>
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300 hover:underline"
              >
                Go to Credentials <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Authorized JavaScript origins:</label>
                <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg overflow-hidden">
                  <input
                    type="text"
                    readOnly
                    value={appOrigin}
                    className="flex-1 bg-transparent px-3 py-1.5 text-xs text-slate-300 focus:outline-none font-mono selection:bg-blue-500 selection:text-white"
                  />
                  <button
                    onClick={() => copyToClipboard(appOrigin, 'origin')}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs flex items-center gap-1 border-l border-slate-700 transition-colors"
                  >
                    {copiedField === 'origin' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedField === 'origin' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-400 block mb-1 font-medium text-amber-400">
                  Authorized redirect URIs (Required):
                </label>
                <div className="flex items-center bg-slate-900 border border-amber-500/40 rounded-lg overflow-hidden">
                  <input
                    type="text"
                    readOnly
                    value={redirectUri}
                    className="flex-1 bg-transparent px-3 py-1.5 text-xs text-amber-200 focus:outline-none font-mono selection:bg-blue-500 selection:text-white"
                  />
                  <button
                    onClick={() => copyToClipboard(redirectUri, 'redirect')}
                    className="px-2.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 hover:text-amber-100 text-xs flex items-center gap-1 border-l border-amber-500/30 transition-colors"
                  >
                    {copiedField === 'redirect' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedField === 'redirect' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {activeTab === 'credentials' && (
            <div className="space-y-4">
              {/* Credentials Input Fields */}
              <div className="space-y-4 bg-slate-800/40 border border-slate-700/50 rounded-xl p-5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-blue-400" />
                      Google Client ID
                    </label>
                    <span className="text-[11px] text-slate-400">
                      Ends with <code className="text-blue-300 font-mono">.apps.googleusercontent.com</code>
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="e.g. 123456789012-abcdefghijklmnopqrstuvwxyz.apps.googleusercontent.com"
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                      className="w-full bg-slate-900/90 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                    />
                    {clientId && (
                      <button
                        onClick={() => setClientId('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-xs"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-400" />
                      Google Client Secret
                    </label>
                    <span className="text-[11px] text-slate-400">
                      Starts with <code className="text-amber-300 font-mono">GOCSPX-</code>
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type={showSecret ? 'text' : 'password'}
                      placeholder="e.g. GOCSPX-xxxxxxxxxxxxxxxxxxxxxxxx"
                      value={clientSecret}
                      onChange={(e) => setClientSecret(e.target.value)}
                      className="w-full bg-slate-900/90 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors pr-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret(!showSecret)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                    >
                      {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Verification Result Card */}
              {verifyResult && (
                <div className={`p-4 rounded-xl border text-xs space-y-2 animate-fadeIn ${
                  verifyResult.valid
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-red-500/10 border-red-500/30 text-red-200'
                }`}>
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    {verifyResult.valid ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-red-400" />
                    )}
                    <span>{verifyResult.valid ? 'Verification Successful' : 'Verification Failed'}</span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{verifyResult.message}</p>
                  
                  {!verifyResult.valid && (
                    <div className="pt-2 border-t border-red-500/20 text-slate-400 space-y-1 text-[11px]">
                      <div className="font-semibold text-red-300">Troubleshooting Tips:</div>
                      <ul className="list-disc list-inside space-y-0.5">
                        <li>Make sure the Client ID and Client Secret are copied without trailing spaces.</li>
                        <li>Verify that the application type is set to <strong>Web application</strong> in Google Cloud Console.</li>
                        <li>Ensure <strong>{redirectUri}</strong> is added to Authorized redirect URIs.</li>
                        <li>Switch to the <strong>Step-by-Step Setup Guide</strong> tab for detailed walkthrough.</li>
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleVerify}
                    disabled={isVerifying || !clientId.trim() || !clientSecret.trim()}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-medium border border-slate-700 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isVerifying ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-400" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                    )}
                    <span>{isVerifying ? 'Testing with Google...' : 'Test & Verify Credentials'}</span>
                  </button>

                  {currentConfig?.inVault && (
                    <button
                      type="button"
                      onClick={handleDeleteConfig}
                      disabled={isDeleting}
                      className="px-3 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 rounded-xl text-xs font-medium border border-red-500/30 transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isDeleting ? 'Removing...' : 'Remove from Vault'}</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveToVault}
                    disabled={isSaving || !clientId.trim() || !clientSecret.trim()}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-xl text-xs shadow-lg shadow-blue-600/30 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSaving ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    )}
                    <span>{isSaving ? 'Saving to Vault...' : 'Save & Add to Vault'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'guide' && (
            <div className="space-y-4">
              {/* Cloud Navigation Quick Bar */}
              <div className="p-4 bg-gradient-to-r from-blue-900/30 via-indigo-900/20 to-slate-900 border border-blue-500/30 rounded-xl flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-blue-400" />
                    Google Cloud Console Shortcuts
                  </h4>
                  <p className="text-[11px] text-slate-300">Direct links to navigate Google Cloud and configure credentials</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="https://console.cloud.google.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium rounded-lg shadow transition-colors"
                  >
                    Cloud Console <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href="https://console.cloud.google.com/apis/library"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600/80 hover:bg-indigo-600 text-white text-xs font-medium rounded-lg shadow transition-colors"
                  >
                    APIs Marketplace <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href="https://console.cloud.google.com/apis/credentials"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg border border-slate-700 transition-colors"
                  >
                    Credentials Page <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Step-by-Step Accordion */}
              <div className="space-y-3">
                {/* Step 1 */}
                <div className="border border-slate-700/70 rounded-xl overflow-hidden bg-slate-800/40">
                  <button
                    onClick={() => setExpandedStep(expandedStep === 1 ? 0 : 1)}
                    className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-xs font-bold">
                        1
                      </span>
                      <div>
                        <div className="text-xs font-bold text-white">Create or Select a Google Cloud Project</div>
                        <div className="text-[11px] text-slate-400">Set up a project in Google Cloud Console</div>
                      </div>
                    </div>
                    <span className="text-xs text-blue-400 font-medium">{expandedStep === 1 ? 'Hide' : 'Show'}</span>
                  </button>
                  {expandedStep === 1 && (
                    <div className="p-4 pt-1 border-t border-slate-700/50 space-y-3 text-xs text-slate-300">
                      <p>
                        1. Visit the <a href="https://console.cloud.google.com/" target="_blank" rel="noreferrer" className="text-blue-400 hover:underline inline-flex items-center gap-0.5">Google Cloud Console <ExternalLink className="w-3 h-3" /></a> and sign in with your Google account.
                      </p>
                      <p>
                        2. Click the project dropdown in the top navigation bar, then click <strong>"New Project"</strong> (or select an existing project).
                      </p>
                      <div className="flex gap-2 pt-1">
                        <a
                          href="https://console.cloud.google.com/projectcreate"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-medium rounded-lg border border-slate-700"
                        >
                          Create New Project <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 2 */}
                <div className="border border-slate-700/70 rounded-xl overflow-hidden bg-slate-800/40">
                  <button
                    onClick={() => setExpandedStep(expandedStep === 2 ? 0 : 2)}
                    className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-xs font-bold">
                        2
                      </span>
                      <div>
                        <div className="text-xs font-bold text-white">Configure OAuth Consent Screen</div>
                        <div className="text-[11px] text-slate-400">Set user type, app branding, and test users</div>
                      </div>
                    </div>
                    <span className="text-xs text-blue-400 font-medium">{expandedStep === 2 ? 'Hide' : 'Show'}</span>
                  </button>
                  {expandedStep === 2 && (
                    <div className="p-4 pt-1 border-t border-slate-700/50 space-y-3 text-xs text-slate-300">
                      <p>
                        1. In the sidebar, navigate to <strong>APIs & Services &gt; OAuth consent screen</strong>.
                      </p>
                      <p>
                        2. Select User Type: <strong>External</strong> (or <em>Internal</em> if using Google Workspace domain), then click <strong>Create</strong>.
                      </p>
                      <p>
                        3. Fill in <strong>App name</strong> (e.g. <code>MCP Admin</code>), <strong>User support email</strong>, and <strong>Developer contact email</strong>.
                      </p>
                      <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-lg text-amber-300 text-[11px]">
                        <strong>Important:</strong> Under the <strong>"Test users"</strong> section, add your personal Google email address so your account can authorize access while the app is in testing mode.
                      </div>
                      <div className="flex gap-2 pt-1">
                        <a
                          href="https://console.cloud.google.com/apis/credentials/consent"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-medium rounded-lg border border-slate-700"
                        >
                          Configure Consent Screen <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 3 */}
                <div className="border border-slate-700/70 rounded-xl overflow-hidden bg-slate-800/40">
                  <button
                    onClick={() => setExpandedStep(expandedStep === 3 ? 0 : 3)}
                    className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-xs font-bold">
                        3
                      </span>
                      <div>
                        <div className="text-xs font-bold text-white">Create OAuth 2.0 Web Client ID</div>
                        <div className="text-[11px] text-slate-400">Add Authorized Origins and Redirect URIs</div>
                      </div>
                    </div>
                    <span className="text-xs text-blue-400 font-medium">{expandedStep === 3 ? 'Hide' : 'Show'}</span>
                  </button>
                  {expandedStep === 3 && (
                    <div className="p-4 pt-1 border-t border-slate-700/50 space-y-3 text-xs text-slate-300">
                      <p>
                        1. Go to <strong>APIs & Services &gt; Credentials</strong>.
                      </p>
                      <p>
                        2. Click <strong>+ CREATE CREDENTIALS</strong> &gt; <strong>OAuth client ID</strong>.
                      </p>
                      <p>
                        3. Set Application type to <strong>Web application</strong>.
                      </p>
                      <p>
                        4. Enter a name (e.g. <code>MCP Admin Client</code>).
                      </p>
                      <div className="space-y-2 p-3 bg-slate-900 border border-slate-700 rounded-lg">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-slate-400">Authorized JavaScript origins:</span>
                          <button
                            onClick={() => copyToClipboard(appOrigin, 'origin_step')}
                            className="text-blue-400 hover:text-blue-300 text-[11px] flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" /> {copiedField === 'origin_step' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <code className="block text-xs text-slate-200 font-mono bg-slate-950 p-2 rounded">{appOrigin}</code>

                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-amber-400 font-semibold">Authorized redirect URIs (Must match exactly):</span>
                          <button
                            onClick={() => copyToClipboard(redirectUri, 'redirect_step')}
                            className="text-amber-300 hover:text-amber-200 text-[11px] flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" /> {copiedField === 'redirect_step' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <code className="block text-xs text-amber-200 font-mono bg-slate-950 p-2 rounded">{redirectUri}</code>
                      </div>
                      <p>
                        5. Click <strong>CREATE</strong> and copy the generated <strong>Client ID</strong> and <strong>Client Secret</strong>.
                      </p>
                      <div className="flex gap-2 pt-1">
                        <a
                          href="https://console.cloud.google.com/apis/credentials/oauthclient"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-medium rounded-lg border border-slate-700"
                        >
                          Create OAuth Client ID <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 4 */}
                <div className="border border-slate-700/70 rounded-xl overflow-hidden bg-slate-800/40">
                  <button
                    onClick={() => setExpandedStep(expandedStep === 4 ? 0 : 4)}
                    className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-xs font-bold">
                        4
                      </span>
                      <div>
                        <div className="text-xs font-bold text-white">Enable Required Google APIs</div>
                        <div className="text-[11px] text-slate-400">Enable Google Drive, Sheets, Gmail, Calendar, Docs APIs</div>
                      </div>
                    </div>
                    <span className="text-xs text-blue-400 font-medium">{expandedStep === 4 ? 'Hide' : 'Show'}</span>
                  </button>
                  {expandedStep === 4 && (
                    <div className="p-4 pt-1 border-t border-slate-700/50 space-y-3 text-xs text-slate-300">
                      <p>
                        In Google Cloud, navigate to <strong>APIs & Services &gt; Library</strong> (or Marketplace) and click <strong>Enable</strong> for the APIs your app needs:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {googleApiLinks.map((api) => {
                          const IconComp = api.icon;
                          return (
                            <a
                              key={api.name}
                              href={api.url}
                              target="_blank"
                              rel="noreferrer"
                              className="p-2.5 bg-slate-900 hover:bg-slate-800/80 border border-slate-700 hover:border-blue-500/50 rounded-xl flex items-start justify-between gap-2 transition-all group"
                            >
                              <div className="flex items-start gap-2.5">
                                <div className="p-1.5 bg-blue-500/10 text-blue-400 rounded-lg shrink-0 mt-0.5">
                                  <IconComp className="w-4 h-4" />
                                </div>
                                <div>
                                  <div className="font-semibold text-slate-200 group-hover:text-blue-400 transition-colors flex items-center gap-1">
                                    {api.name}
                                    <ExternalLink className="w-3 h-3 opacity-60" />
                                  </div>
                                  <div className="text-[10px] text-slate-400">{api.desc}</div>
                                </div>
                              </div>
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 5 */}
                <div className="border border-slate-700/70 rounded-xl overflow-hidden bg-slate-800/40">
                  <button
                    onClick={() => setExpandedStep(expandedStep === 5 ? 0 : 5)}
                    className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-xs font-bold">
                        5
                      </span>
                      <div>
                        <div className="text-xs font-bold text-white">Paste Credentials, Test & Add to Vault</div>
                        <div className="text-[11px] text-slate-400">Save your verified credentials into Vault</div>
                      </div>
                    </div>
                    <span className="text-xs text-blue-400 font-medium">{expandedStep === 5 ? 'Hide' : 'Show'}</span>
                  </button>
                  {expandedStep === 5 && (
                    <div className="p-4 pt-1 border-t border-slate-700/50 space-y-3 text-xs text-slate-300">
                      <p>
                        Switch back to the <strong>Vault Credentials & Verification</strong> tab, paste your Client ID and Client Secret, click <strong>Test & Verify Credentials</strong>, and then <strong>Save & Add to Vault</strong>.
                      </p>
                      <button
                        onClick={() => setActiveTab('credentials')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold"
                      >
                        Go to Credentials Tab <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
