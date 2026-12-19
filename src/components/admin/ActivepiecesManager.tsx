import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import {
  Boxes,
  Search,
  Download,
  CheckCircle2,
  AlertCircle,
  Trash2,
  RefreshCw,
  ExternalLink,
  Eye,
  Check,
  Plus,
  Zap,
  Sparkles,
  Layers,
  X,
  Loader2,
  Key,
  ShieldCheck,
  Globe,
  Radio,
  Sliders
} from 'lucide-react';

interface ActivepiecePiece {
  name: string;
  displayName: string;
  logoUrl?: string;
  description?: string;
  version?: string;
  actions?: number | Record<string, any>;
  triggers?: number | Record<string, any>;
  auth?: any;
  categories?: string[];
  mappedCategory?: string;
  isInstalled?: boolean;
  installedId?: string;
  installedAt?: string;
}

interface PieceDetailsModalProps {
  piece: ActivepiecePiece | null;
  isOpen: boolean;
  onClose: () => void;
  onInstall: (piece: ActivepiecePiece) => Promise<void>;
  onUninstall: (piece: ActivepiecePiece) => Promise<void>;
  isProcessing: boolean;
}

const FEATURED_PIECES = [
  { name: '@activepieces/piece-github', displayName: 'GitHub', logo: 'https://cdn.activepieces.com/pieces/github.png', desc: 'Repositories & PRs' },
  { name: '@activepieces/piece-gmail', displayName: 'Gmail', logo: 'https://cdn.activepieces.com/pieces/gmail.png', desc: 'Send & receive emails' },
  { name: '@activepieces/piece-slack', displayName: 'Slack', logo: 'https://cdn.activepieces.com/pieces/slack.png', desc: 'Team communication & bots' },
  { name: '@activepieces/piece-google-calendar', displayName: 'Google Calendar', logo: 'https://cdn.activepieces.com/pieces/google-calendar.png', desc: 'Events & scheduling' },
  { name: '@activepieces/piece-discord', displayName: 'Discord', logo: 'https://cdn.activepieces.com/pieces/discord.png', desc: 'Community messaging' },
  { name: '@activepieces/piece-stripe', displayName: 'Stripe', logo: 'https://cdn.activepieces.com/pieces/stripe.png', desc: 'Payments & billing events' },
  { name: '@activepieces/piece-hubspot', displayName: 'HubSpot', logo: 'https://cdn.activepieces.com/pieces/hubspot.png', desc: 'CRM & customer leads' },
  { name: '@activepieces/piece-openai', displayName: 'OpenAI', logo: 'https://cdn.activepieces.com/pieces/openai.png', desc: 'GPT models & embeddings' }
];

const CATEGORIES = [
  { id: 'ALL', label: 'All Categories' },
  { id: 'COMMUNICATION', label: 'Communication' },
  { id: 'PRODUCTIVITY', label: 'Productivity' },
  { id: 'CRM', label: 'CRM & Sales' },
  { id: 'DEVELOPER_TOOLS', label: 'Developer & DevOps' },
  { id: 'ARTIFICIAL_INTELLIGENCE', label: 'AI & Models' },
  { id: 'MARKETING', label: 'Marketing & Social' },
  { id: 'COMMERCE', label: 'Commerce & Payments' }
];

export function ActivepiecesManager() {
  const [pieces, setPieces] = useState<ActivepiecePiece[]>([]);
  const [installedPieceNames, setInstalledPieceNames] = useState<Set<string>>(new Set());
  const [totalInCatalog, setTotalInCatalog] = useState(0);
  const [installedCount, setInstalledCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | 'INSTALLED' | 'AVAILABLE'>('ALL');

  // Selected piece for inspection modal
  const [inspectingPiece, setInspectingPiece] = useState<ActivepiecePiece | null>(null);
  const [detailedPieceData, setDetailedPieceData] = useState<any>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  // In-flight action states
  const [processingPieceName, setProcessingPieceName] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Uninstall confirm modal state
  const [confirmUninstallPiece, setConfirmUninstallPiece] = useState<ActivepiecePiece | null>(null);

  const getAuthHeaders = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
  });

  const showToast = (type: 'success' | 'error', text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => {
      setToastMessage(prev => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const fetchPieces = async (isManualRefresh = false) => {
    if (isManualRefresh) setIsRefreshing(true);
    else setIsLoading(true);

    try {
      const params = new URLSearchParams({
        search: searchQuery,
        category: selectedCategory,
        status: selectedStatus,
        limit: '200'
      });

      const res = await fetch(`/api/admin/activepieces/pieces?${params.toString()}`, {
        headers: getAuthHeaders()
      });

      if (!res.ok) {
        throw new Error(`Failed to load pieces (HTTP ${res.status})`);
      }

      const data = await res.json();
      setPieces(data.pieces || []);
      setTotalInCatalog(data.totalCatalog || 765);
      setInstalledCount(data.installedCount || 0);
      if (Array.isArray(data.installedPieceNames)) {
        setInstalledPieceNames(new Set(data.installedPieceNames));
      }
    } catch (err: any) {
      console.error('Error fetching Activepieces registry:', err);
      showToast('error', err.message || 'Could not connect to Activepieces registry');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchPieces();
  }, [selectedCategory, selectedStatus]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPieces();
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleInspectPiece = async (piece: ActivepiecePiece) => {
    setInspectingPiece(piece);
    setIsLoadingDetails(true);
    setDetailedPieceData(null);
    try {
      const res = await fetch(`/api/admin/activepieces/pieces/${encodeURIComponent(piece.name)}`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const details = await res.json();
        setDetailedPieceData(details);
      } else {
        setDetailedPieceData(piece);
      }
    } catch (err) {
      console.error('Error fetching piece details:', err);
      setDetailedPieceData(piece);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const handleInstall = async (piece: ActivepiecePiece) => {
    setProcessingPieceName(piece.name);
    try {
      const res = await fetch('/api/admin/activepieces/install', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          pieceName: piece.name,
          pieceData: detailedPieceData && detailedPieceData.name === piece.name ? detailedPieceData : undefined
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to install piece');
      }

      showToast('success', `"${piece.displayName}" installed successfully! It is now visible to all users platform-wide.`);
      
      // Update local states immediately
      setPieces(prev => prev.map(p => {
        if (p.name === piece.name) {
          return { ...p, isInstalled: true, installedAt: new Date().toISOString() };
        }
        return p;
      }));
      setInstalledCount(prev => prev + 1);

      if (inspectingPiece && inspectingPiece.name === piece.name) {
        setInspectingPiece(prev => prev ? { ...prev, isInstalled: true } : null);
      }

      // Notify other views of registry update
      window.dispatchEvent(new CustomEvent('integrations-updated'));
    } catch (err: any) {
      console.error('Install error:', err);
      showToast('error', err.message || 'Failed to install integration');
    } finally {
      setProcessingPieceName(null);
    }
  };

  const handleUninstall = async (piece: ActivepiecePiece) => {
    setProcessingPieceName(piece.name);
    try {
      const res = await fetch('/api/admin/activepieces/uninstall', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          pieceName: piece.name,
          pieceId: piece.installedId
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to uninstall piece');
      }

      showToast('success', `"${piece.displayName}" uninstalled and hidden from platform.`);

      setPieces(prev => prev.map(p => {
        if (p.name === piece.name) {
          return { ...p, isInstalled: false, installedAt: undefined, installedId: undefined };
        }
        return p;
      }));
      setInstalledCount(prev => Math.max(0, prev - 1));

      if (inspectingPiece && inspectingPiece.name === piece.name) {
        setInspectingPiece(prev => prev ? { ...prev, isInstalled: false } : null);
      }

      setConfirmUninstallPiece(null);
      window.dispatchEvent(new CustomEvent('integrations-updated'));
    } catch (err: any) {
      console.error('Uninstall error:', err);
      showToast('error', err.message || 'Failed to uninstall integration');
    } finally {
      setProcessingPieceName(null);
    }
  };

  const getActionsCount = (piece: ActivepiecePiece): number => {
    if (typeof piece.actions === 'number') return piece.actions;
    if (piece.actions && typeof piece.actions === 'object') return Object.keys(piece.actions).length;
    return 0;
  };

  const getTriggersCount = (piece: ActivepiecePiece): number => {
    if (typeof piece.triggers === 'number') return piece.triggers;
    if (piece.triggers && typeof piece.triggers === 'object') return Object.keys(piece.triggers).length;
    return 0;
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div 
          className={`p-4 rounded-xl text-sm font-medium flex items-center justify-between shadow-md transition-all ${
            toastMessage.type === 'success' 
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' 
              : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
          <button 
            onClick={() => setToastMessage(null)}
            className="text-xs font-bold px-2 py-1 rounded hover:bg-black/5"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Hero / Ecosystem Summary Card */}
      <Card className="border border-indigo-100 bg-gradient-to-br from-indigo-50/50 via-white to-violet-50/30 shadow-sm">
        <CardContent className="p-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-700 flex items-center gap-1.5">
                  <Boxes className="w-3.5 h-3.5" />
                  Activepieces Ecosystem
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 flex items-center gap-1">
                  <Globe className="w-3 h-3" />
                  Official &amp; Community Catalog
                </span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                Global Activepieces Integration Store
              </h2>
              <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
                Search across <strong>{totalInCatalog || 760}+ prebuilt pieces</strong> from the Activepieces open-source registry. 
                When an administrator clicks <strong>Install</strong>, the piece with all its authentication fields, 
                actions, and event triggers is instantly registered into the system and made visible to <strong>all users</strong>.
              </p>
            </div>

            {/* Live Stats Pills */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-xs text-center min-w-[110px]">
                <div className="text-2xl font-extrabold text-indigo-600">{totalInCatalog || 765}</div>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Available Pieces</div>
              </div>
              <div className="p-3 bg-white border border-emerald-200 rounded-xl shadow-xs text-center min-w-[110px]">
                <div className="text-2xl font-extrabold text-emerald-600">{installedCount}</div>
                <div className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">Installed &amp; Active</div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => fetchPieces(true)}
                disabled={isRefreshing}
                className="h-12 px-3 border-slate-200 hover:bg-slate-50 rounded-xl flex items-center gap-1.5 text-xs font-semibold text-slate-600"
                title="Sync and refresh pieces from Activepieces Cloud"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-indigo-600' : ''}`} />
                <span className="hidden sm:inline">Refresh Catalog</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick Install Essentials Strip */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Quick Install Essentials (Frequently Requested)
          </h3>
          <span className="text-xs text-slate-400">One-click activation for common apps</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {FEATURED_PIECES.map(item => {
            const isInstalled = installedPieceNames.has(item.name) || pieces.some(p => p.name === item.name && p.isInstalled);
            const isProcessing = processingPieceName === item.name;

            return (
              <div 
                key={item.name}
                className={`p-3 rounded-xl border transition-all flex flex-col items-center text-center justify-between gap-2 ${
                  isInstalled 
                    ? 'bg-emerald-50/50 border-emerald-200' 
                    : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-xs'
                }`}
              >
                <img 
                  src={item.logo} 
                  alt={item.displayName}
                  className="w-8 h-8 object-contain rounded-md"
                  onError={(e) => {
                    (e.currentTarget as HTMLElement).style.display = 'none';
                  }}
                />
                <div>
                  <div className="text-xs font-bold text-slate-800 truncate w-full">{item.displayName}</div>
                  <div className="text-[10px] text-slate-500 truncate">{item.desc}</div>
                </div>

                {isInstalled ? (
                  <button
                    onClick={() => {
                      const full = pieces.find(p => p.name === item.name) || { name: item.name, displayName: item.displayName, logoUrl: item.logo, isInstalled: true };
                      handleInspectPiece(full);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100/80 hover:bg-emerald-200/80 px-2 py-1 rounded-md transition-colors cursor-pointer"
                    title="Click to view actions & triggers"
                  >
                    <Check className="w-2.5 h-2.5" /> Installed
                  </button>
                ) : (
                  <button
                    onClick={() => handleInstall({ name: item.name, displayName: item.displayName, logoUrl: item.logo })}
                    disabled={isProcessing}
                    className="w-full text-[10px] font-bold px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                  >
                    {isProcessing ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <>
                        <Plus className="w-3 h-3" /> Install
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card className="border border-slate-200 shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col md:flex-row items-center gap-3">
            {/* Search Input */}
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search pieces by name, description, author, or keyword (e.g., Slack, Stripe, HubSpot, Telegram)..."
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Status Filter Segment */}
            <div className="flex items-center p-1 bg-slate-100 rounded-xl w-full md:w-auto shrink-0 border border-slate-200">
              <button
                onClick={() => setSelectedStatus('ALL')}
                className={`flex-1 md:flex-initial px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  selectedStatus === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                All Pieces
              </button>
              <button
                onClick={() => setSelectedStatus('INSTALLED')}
                className={`flex-1 md:flex-initial px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  selectedStatus === 'INSTALLED' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                Installed ({installedCount})
              </button>
              <button
                onClick={() => setSelectedStatus('AVAILABLE')}
                className={`flex-1 md:flex-initial px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  selectedStatus === 'AVAILABLE' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Available to Install
              </button>
            </div>
          </div>

          {/* Category Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 no-scrollbar text-xs">
            <span className="text-slate-400 font-semibold flex items-center gap-1 shrink-0 mr-1">
              <Sliders className="w-3 h-3" /> Filter:
            </span>
            {CATEGORIES.map(cat => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1 rounded-lg font-medium whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-indigo-600 text-white shadow-xs font-semibold'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Grid of Pieces */}
      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center text-slate-500 space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
          <p className="text-sm font-medium">Querying Activepieces Cloud Registry...</p>
        </div>
      ) : pieces.length === 0 ? (
        <div className="p-12 text-center bg-white border border-slate-200 rounded-2xl space-y-3">
          <Boxes className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">No Activepieces found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {searchQuery 
              ? `No integrations matched "${searchQuery}". Try searching for another keyword or check category filters.`
              : 'No integrations match the selected filter.'}
          </p>
          {(searchQuery || selectedCategory !== 'ALL' || selectedStatus !== 'ALL') && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('ALL');
                setSelectedStatus('ALL');
              }}
              className="text-xs"
            >
              Reset Filters
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {pieces.map(piece => {
            const isInstalled = !!piece.isInstalled;
            const isProcessing = processingPieceName === piece.name;
            const actionsCount = getActionsCount(piece);
            const triggersCount = getTriggersCount(piece);

            return (
              <div
                key={piece.name}
                className={`p-4 rounded-xl border flex flex-col justify-between transition-all bg-white relative group ${
                  isInstalled 
                    ? 'border-emerald-300 ring-1 ring-emerald-500/20 shadow-xs' 
                    : 'border-slate-200 hover:border-slate-300 hover:shadow-md'
                }`}
              >
                {/* Header: Logo, Title, Badge */}
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl border border-slate-200 p-1.5 flex items-center justify-center bg-white shadow-xs shrink-0">
                        {piece.logoUrl ? (
                          <img 
                            src={piece.logoUrl} 
                            alt={piece.displayName}
                            className="w-full h-full object-contain"
                            onError={(e) => {
                              (e.currentTarget as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <Boxes className="w-5 h-5 text-indigo-600" />
                        )}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors flex items-center gap-1.5">
                          {piece.displayName}
                        </h4>
                        <span className="text-[11px] font-mono text-slate-400 block truncate max-w-[150px]">
                          {piece.name.replace('@activepieces/', '')}
                        </span>
                      </div>
                    </div>

                    {/* Status Badge */}
                    {isInstalled && (
                      <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        <Check className="w-3 h-3 text-emerald-600" />
                        Active
                      </span>
                    )}
                  </div>

                  {/* Description */}
                  <p className="text-xs text-slate-600 line-clamp-2 min-h-[32px] mb-3 leading-relaxed">
                    {piece.description || `${piece.displayName} integration powered by Activepieces.`}
                  </p>

                  {/* Capability Chips */}
                  <div className="flex flex-wrap items-center gap-1.5 mb-4">
                    {actionsCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 flex items-center gap-1">
                        <Zap className="w-2.5 h-2.5 text-amber-500" />
                        {actionsCount} Actions
                      </span>
                    )}
                    {triggersCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 flex items-center gap-1">
                        <Radio className="w-2.5 h-2.5 text-emerald-500" />
                        {triggersCount} Triggers
                      </span>
                    )}
                    {piece.version && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono bg-slate-50 text-slate-400 border border-slate-100">
                        v{piece.version}
                      </span>
                    )}
                  </div>
                </div>

                {/* Footer Controls */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleInspectPiece(piece)}
                    className="text-xs font-semibold text-slate-600 hover:text-indigo-600 flex items-center gap-1 transition-colors cursor-pointer py-1 px-2 rounded-lg hover:bg-slate-50"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Details
                  </button>

                  {isInstalled ? (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-bold text-emerald-600 mr-1 hidden sm:inline">
                        Installed
                      </span>
                      <button
                        onClick={() => setConfirmUninstallPiece(piece)}
                        disabled={isProcessing}
                        className="text-xs font-semibold text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg transition-colors cursor-pointer"
                        title="Uninstall from platform"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => handleInstall(piece)}
                      disabled={isProcessing}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      {isProcessing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Installing...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>Install Piece</span>
                        </>
                      )}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Piece Details Modal */}
      {inspectingPiece && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-4 bg-slate-50/50">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl border border-slate-200 p-2 flex items-center justify-center bg-white shadow-xs">
                  {inspectingPiece.logoUrl ? (
                    <img src={inspectingPiece.logoUrl} alt={inspectingPiece.displayName} className="w-full h-full object-contain" />
                  ) : (
                    <Boxes className="w-6 h-6 text-indigo-600" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-slate-900">{inspectingPiece.displayName}</h3>
                    {inspectingPiece.isInstalled && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                        Installed &amp; Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-slate-500">{inspectingPiece.name}</p>
                </div>
              </div>
              <button
                onClick={() => setInspectingPiece(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs sm:text-sm">
              {/* Description */}
              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Description</h4>
                <p className="text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                  {inspectingPiece.description || `${inspectingPiece.displayName} integration for automations and workflows.`}
                </p>
              </div>

              {isLoadingDetails ? (
                <div className="py-8 flex flex-col items-center justify-center text-slate-500 gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                  <span className="text-xs">Fetching schema &amp; actions from Activepieces...</span>
                </div>
              ) : (
                <>
                  {/* Actions List */}
                  {detailedPieceData?.actions && (
                    <div>
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-500" />
                        Available Actions ({Object.keys(detailedPieceData.actions).length})
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                        {Object.entries<any>(detailedPieceData.actions).map(([key, action]) => (
                          <div key={key} className="p-2.5 rounded-lg border border-slate-100 bg-slate-50">
                            <div className="font-bold text-slate-800 text-xs">{action.displayName || key}</div>
                            {action.description && (
                              <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{action.description}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Triggers List */}
                  {detailedPieceData?.triggers && Object.keys(detailedPieceData.triggers).length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 text-emerald-500" />
                        Event Triggers ({Object.keys(detailedPieceData.triggers).length})
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                        {Object.entries<any>(detailedPieceData.triggers).map(([key, trigger]) => (
                          <div key={key} className="p-2.5 rounded-lg border border-emerald-50 bg-emerald-50/40">
                            <div className="font-bold text-emerald-900 text-xs">{trigger.displayName || key}</div>
                            {trigger.description && (
                              <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{trigger.description}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Auth Requirements */}
                  <div>
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-indigo-500" />
                      Required Authentication
                    </h4>
                    <div className="p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl space-y-1.5">
                      <div className="text-xs font-semibold text-indigo-900">
                        Credentials auto-configured on installation
                      </div>
                      <p className="text-[11px] text-indigo-700">
                        When users connect to this integration, the system prompts them for their keys or tokens
                        and safely protects them in the encrypted Vault.
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <button
                onClick={() => setInspectingPiece(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 px-3 py-1.5"
              >
                Close
              </button>

              {inspectingPiece.isInstalled ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setConfirmUninstallPiece(inspectingPiece);
                    setInspectingPiece(null);
                  }}
                  className="text-rose-600 border-rose-200 hover:bg-rose-50 text-xs font-bold px-4 py-2"
                >
                  <Trash2 className="w-4 h-4 mr-1.5" />
                  Uninstall Integration
                </Button>
              ) : (
                <Button
                  onClick={() => handleInstall(inspectingPiece)}
                  disabled={processingPieceName === inspectingPiece.name}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-5 py-2 rounded-xl shadow-xs"
                >
                  {processingPieceName === inspectingPiece.name ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
                      Installing Piece...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 mr-1.5" />
                      Install Piece for Everyone
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Uninstall */}
      {confirmUninstallPiece && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-slate-900">
                Uninstall "{confirmUninstallPiece.displayName}"?
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                This integration will be deactivated and removed from the public gallery for all users. 
                Existing automations using this piece might become inactive.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmUninstallPiece(null)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => handleUninstall(confirmUninstallPiece)}
                disabled={processingPieceName === confirmUninstallPiece.name}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                {processingPieceName === confirmUninstallPiece.name ? 'Uninstalling...' : 'Yes, Uninstall'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
