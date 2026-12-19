import React, { useState, useEffect } from 'react';
import { Database, Plus, Trash2, ChevronRight, FileText, Upload, Loader2, Server, Check, HardDrive, Sparkles, Layers, Cpu, AlertTriangle, ArrowUpRight, BarChart3, Clock, Hash, Search, X } from 'lucide-react';
import { IntegrationModal } from '../../components/ui/Modals/IntegrationModal';
import { getAuthHeaders } from '../../utils/api';
import { PageHeader } from '../../components/layout/PageHeader';

interface KB {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

interface Doc {
  id: string;
  kbId: string;
  title: string;
  content: string;
  createdAt: string;
  metadata?: any;
}

interface KbStats {
  tier: 'FREE' | 'PAID';
  limitBytes: number;
  limitMb: number;
  usedBytes: number;
  usedMb: number;
  usedPercentage: number;
  totalKbs: number;
  totalDocs: number;
  totalVectors: number;
  totalCharacters: number;
  totalWords: number;
}

export function KnowledgeBaseView() {
  const [kbs, setKbs] = useState<KB[]>([]);
  const [selectedKb, setSelectedKb] = useState<KB | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [stats, setStats] = useState<KbStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  
  const [isCreating, setIsCreating] = useState(false);
  const [newKbName, setNewKbName] = useState('');
  const [newKbDesc, setNewKbDesc] = useState('');

  const [isAddingDoc, setIsAddingDoc] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocContent, setNewDocContent] = useState('');
  const [uploadMode, setUploadMode] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [integrationModalOpen, setIntegrationModalOpen] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

  const [mcpServers, setMcpServers] = useState<any[]>([]);
  const [aiCredentials, setAiCredentials] = useState<any[]>([]);
  const [selectedCredentialId, setSelectedCredentialId] = useState<string>('');

  // Similarity Search Tester state
  const [testQuery, setTestQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<{
    matches: { id: string; title: string; content: string; similarity: number; createdAt: string }[];
    query: string;
    totalMatches: number;
    latencyMs?: number;
  } | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const loadAiCredentials = async () => {
    try {
      const res = await fetch('/api/ai/credentials', {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setAiCredentials(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error('Failed to load AI credentials:', e);
    }
  };

  const loadStats = async () => {
    setLoadingStats(true);
    try {
      const res = await fetch('/api/kb/stats', {
        headers: getAuthHeaders(),
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (e) {
      console.error('Failed to load KB stats:', e);
    } finally {
      setLoadingStats(false);
    }
  };

  const loadMcpServers = async () => {
    try {
      const res = await fetch('/api/mcp', {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        setMcpServers(await res.json());
      }
    } catch(e) {
      console.error('Failed to fetch MCP servers', e);
    }
  };

  const loadKBs = async () => {
    try {
      const res = await fetch('/api/kb', {
        headers: getAuthHeaders(),
        cache: 'no-store'
      });
      if (res.ok) {
        setKbs(await res.json());
      }
    } catch(e) {}
  };

  const loadDocs = async (kbId: string) => {
    try {
      const res = await fetch(`/api/kb/${kbId}/docs`, {
        headers: getAuthHeaders(),
        cache: 'no-store'
      });
      if (res.ok) {
        setDocs(await res.json());
      }
    } catch(e) {}
  };

  useEffect(() => {
    loadKBs();
    loadStats();
    loadMcpServers();
    loadAiCredentials();
  }, []);

  useEffect(() => {
    if (selectedKb) {
      loadDocs(selectedKb.id);
      setSearchResults(null);
      setTestQuery('');
      setSearchError(null);
    }
  }, [selectedKb]);

  const handleSimilaritySearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedKb || !testQuery.trim()) return;
    setIsSearching(true);
    setSearchError(null);
    const start = performance.now();
    try {
      const res = await fetch(`/api/kb/${selectedKb.id}/query`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ query: testQuery.trim(), topK: 5, credentialId: selectedCredentialId || undefined })
      });
      const end = performance.now();
      if (!res.ok) {
        const errText = await res.text();
        let parsed = errText;
        try { parsed = JSON.parse(errText).error || errText; } catch {}
        throw new Error(parsed || 'Search failed');
      }
      const data = await res.json();
      setSearchResults({
        ...data,
        latencyMs: Math.round(end - start)
      });
    } catch (err: any) {
      console.error('Similarity search error:', err);
      setSearchError(err.message || 'Similarity search query failed');
    } finally {
      setIsSearching(false);
    }
  };

  const handleCreateKb = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/kb', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ name: newKbName, description: newKbDesc })
      });
      if (res.ok) {
        setIsCreating(false);
        setNewKbName('');
        setNewKbDesc('');
        loadKBs();
        loadStats();
      } else {
        alert(await res.text());
      }
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleDeleteKb = async (id: string) => {
    setKbs(prev => prev.filter(k => k.id !== id));
    if (selectedKb?.id === id) setSelectedKb(null);
    try {
      const res = await fetch(`/api/kb/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (!res.ok) throw new Error(await res.text());
      loadKBs();
      loadStats();
    } catch(e: any) {
      alert('Error deleting KB: ' + e.message);
      loadKBs();
      loadStats();
    }
  };

  const handleToggleMcpServer = async (serverId: string, isConnected: boolean) => {
    if (!selectedKb) return;
    try {
      const targetServer = mcpServers.find(s => s.id === serverId);
      if (!targetServer) return;
      
      const currentTools = Array.isArray(targetServer.tools) ? [...targetServer.tools] : [];
      let newTools;
      if (isConnected) {
        newTools = currentTools.filter(id => id !== selectedKb.id);
      } else {
        newTools = [...new Set([...currentTools, selectedKb.id])];
      }

      const res = await fetch(`/api/mcp/${serverId}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: targetServer.name,
          tools: newTools,
          skillDescription: targetServer.skillDescription,
          config: targetServer.config
        })
      });

      if (res.ok) {
        setMcpServers(prev => prev.map(s => {
          if (s.id === serverId) {
            return { ...s, tools: newTools };
          }
          return s;
        }));
      }
    } catch (e) {
      console.error('Failed to toggle MCP server connection:', e);
    }
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKb) return;
    setIsSubmitting(true);
    setDocError(null);
    try {
      let res;
      if (uploadMode && uploadFile) {
        // Pre-check file size locally if stats available
        if (stats && (stats.usedBytes + uploadFile.size > stats.limitBytes)) {
          const limitStr = stats.limitMb >= 1024 ? `${(stats.limitMb/1024).toFixed(0)} GB` : `${stats.limitMb} MB`;
          throw new Error(`File size (${(uploadFile.size / (1024*1024)).toFixed(1)} MB) exceeds the configured workspace storage limit (${limitStr} max).`);
        }

        const formData = new FormData();
        formData.append('file', uploadFile);
        if (selectedCredentialId) {
          formData.append('credentialId', selectedCredentialId);
        }
        const { 'Content-Type': _contentType, ...uploadHeaders } = getAuthHeaders();
        res = await fetch(`/api/kb/${selectedKb.id}/docs/upload`, {
          method: 'POST',
          headers: uploadHeaders,
          body: formData
        });
      } else {
        res = await fetch(`/api/kb/${selectedKb.id}/docs`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ 
            title: newDocTitle, 
            content: newDocContent, 
            credentialId: selectedCredentialId || undefined 
          })
        });
      }
      
      if (res.ok) {
        setIsAddingDoc(false);
        setNewDocTitle('');
        setNewDocContent('');
        setUploadFile(null);
        setDocError(null);
        loadDocs(selectedKb.id);
        loadStats();
      } else {
        const errText = await res.text();
        let msg = errText;
        try { msg = JSON.parse(errText).error || errText; } catch {}
        setDocError(msg);
        if (msg.includes('No AI') || msg.includes('AI API key') || msg.includes('credential')) {
          setIntegrationModalOpen(true);
        }
      }
    } catch (e: any) {
      console.error(e);
      setDocError(e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    if (!selectedKb) return;
    setDocs(prev => prev.filter(d => d.id !== id));
    try {
      const res = await fetch(`/api/kb/${selectedKb.id}/docs/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (!res.ok) throw new Error(await res.text());
      loadDocs(selectedKb.id);
      loadStats();
    } catch(e: any) {
      alert('Error deleting: ' + e.message);
      loadDocs(selectedKb.id);
      loadStats();
    }
  };

  const getByteLength = (str: string) => {
    try {
      return new TextEncoder().encode(str || '').length;
    } catch {
      return (str || '').length;
    }
  };

  const formatStorageSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const mb = bytes / (1024 * 1024);
    if (mb < 0.1) {
      const kb = bytes / 1024;
      return `${kb.toFixed(1)} KB`;
    }
    if (mb >= 1000) {
      const gb = mb / 1024;
      return `${gb.toFixed(2)} GB`;
    }
    return `${mb.toFixed(1)} MB`;
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat().format(num || 0);
  };

  // Render Single KB Details View
  if (selectedKb) {
    const kbDocCount = docs.length;
    const approxKbBytes = docs.reduce((acc, d) => acc + getByteLength(d.content || '') + getByteLength(d.title || '') + 3072, 0);

    return (
      <div className="space-y-6">
        <PageHeader
          title={selectedKb.name}
          description={selectedKb.description || 'Vector knowledge repository with pgvector embeddings.'}
          badge={`${kbDocCount} Documents · ${formatStorageSize(approxKbBytes)}`}
          breadcrumbs={[
            { label: 'Knowledge Bases', onClick: () => setSelectedKb(null) },
            { label: selectedKb.name }
          ]}
          actions={
            <button 
              onClick={() => setIsAddingDoc(true)} 
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2 text-xs font-semibold transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Document
            </button>
          }
        />

        {/* Storage Bar Indicator in KB View */}
        {stats && (
          <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs mb-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-purple-400" />
                <span className="font-semibold text-slate-200">Workspace Storage:</span>
                <span className="font-mono text-purple-300">{formatStorageSize(stats.usedBytes)} / {stats.limitMb >= 1024 ? `${(stats.limitMb/1024).toFixed(0)} GB` : `${stats.limitMb} MB`}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                  SELF-HOSTED
                </span>
              </div>
              <span className="font-mono text-slate-300 font-bold">{stats.usedPercentage}% used</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-500 ${
                  stats.usedPercentage > 85 ? 'bg-rose-500' : stats.usedPercentage > 65 ? 'bg-amber-500' : 'bg-gradient-to-r from-purple-500 to-indigo-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(2, stats.usedPercentage))}%` }}
              />
            </div>
          </div>
        )}

        {/* Connected MCP Servers */}
        {mcpServers.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-emerald-600" />
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Connected MCP Servers & Tools
                </h3>
              </div>
              <span className="text-[11px] text-slate-400 font-medium">Expose this vector knowledge base to connected AI agents</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {mcpServers.map(server => {
                const isConnected = Array.isArray(server.tools) && server.tools.includes(selectedKb.id);
                return (
                  <label 
                    key={server.id} 
                    className={`flex items-center gap-3 p-3 border rounded-xl cursor-pointer transition-all ${
                      isConnected 
                        ? 'bg-emerald-50/70 border-emerald-300 shadow-2xs' 
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                      isConnected ? 'bg-emerald-600 border-emerald-600' : 'bg-white border-slate-300'
                    }`}>
                      {isConnected && <Check className="w-3.5 h-3.5 text-white" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 truncate">{server.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">{isConnected ? 'Tool attached' : 'Click to attach'}</div>
                    </div>
                    <input 
                      type="checkbox" 
                      className="hidden" 
                      checked={isConnected} 
                      onChange={() => handleToggleMcpServer(server.id, isConnected)} 
                    />
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Add Document Form Modal / Collapse */}
        {isAddingDoc && (
          <div className="p-6 bg-white border border-purple-200 rounded-2xl shadow-md animate-fade-in">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-purple-600" />
                Add Document to {selectedKb.name}
              </h3>
              <span className="text-xs text-slate-500">
                Storage Limit: <strong className="text-slate-800">{stats?.limitMb && stats.limitMb >= 1024 ? `${(stats.limitMb/1024).toFixed(0)} GB` : `${stats?.limitMb || 2048} MB`}</strong>
              </span>
            </div>

            {docError && (
              <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="font-medium">{docError}</span>
                </div>
                {docError.includes('AI') && (
                  <button
                    type="button"
                    onClick={() => setIntegrationModalOpen(true)}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs shrink-0 cursor-pointer shadow-2xs"
                  >
                    + Connect AI Key
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleAddDoc} className="space-y-4">
              <div className="flex gap-2 p-1 bg-slate-100 rounded-xl w-fit">
                <button 
                  type="button" 
                  onClick={() => setUploadMode(false)} 
                  className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    !uploadMode ? 'bg-white text-purple-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Manual Text Entry
                </button>
                <button 
                  type="button" 
                  onClick={() => setUploadMode(true)} 
                  className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    uploadMode ? 'bg-white text-purple-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  File Upload (.pdf, .docx, .txt, .csv)
                </button>
              </div>

              {/* LLM Embedding Model & Key Selector */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-purple-600" />
                    Embedding Model & LLM Key
                  </label>
                  <button
                    type="button"
                    onClick={() => setIntegrationModalOpen(true)}
                    className="text-[11px] font-bold text-purple-600 hover:text-purple-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    + Connect New AI Key
                  </button>
                </div>
                <select
                  value={selectedCredentialId}
                  onChange={e => setSelectedCredentialId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:border-purple-500 text-slate-800"
                >
                  <option value="">Default / Env Key: OpenAI (text-embedding-3-small, 768-dim)</option>
                  {aiCredentials.map(cred => (
                    <option key={cred.id} value={cred.id}>
                      {cred.provider === 'openai'
                        ? `OpenAI (${cred.name}) · text-embedding-3-small (768-dim)`
                        : `${cred.providerLabel} (${cred.name})`}
                    </option>
                  ))}
                </select>
                <div className="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>
                    {selectedCredentialId
                      ? "Selected LLM API key will be used to generate vector embeddings."
                      : "Uses OPENAI_API_KEY from environment or connect a Vault key."}
                  </span>
                  <span className="font-mono text-purple-600 font-semibold">pgvector 768-dim</span>
                </div>
              </div>

              {!uploadMode ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Document Title</label>
                    <input 
                      required={!uploadMode} 
                      value={newDocTitle} 
                      onChange={e => setNewDocTitle(e.target.value)} 
                      type="text" 
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 text-sm" 
                      placeholder="E.g., Company API Reference, Engineering Runbook" 
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Document Content</label>
                    <textarea 
                      required={!uploadMode} 
                      value={newDocContent} 
                      onChange={e => setNewDocContent(e.target.value)} 
                      rows={6} 
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 text-sm font-mono" 
                      placeholder="Paste the raw text content to be vectorized with pgvector embeddings..."
                    />
                    <div className="flex justify-between items-center text-[11px] text-slate-400 mt-1">
                      <span>Characters: {formatNumber(newDocContent.length)}</span>
                      <span>Approx size: {formatStorageSize(getByteLength(newDocContent || ''))}</span>
                    </div>
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Select Document File</label>
                  <input 
                    type="file" 
                    required={uploadMode} 
                    accept=".txt,.csv,.md,.docx,.pptx,.xlsx,.pdf,.odt,.odp,.ods,.rtf,.epub,.html" 
                    onChange={e => setUploadFile(e.target.files?.[0] || null)} 
                    className="w-full text-sm text-slate-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-purple-50 file:text-purple-700 hover:file:bg-purple-100 border border-slate-300 rounded-xl" 
                  />
                  <p className="text-xs text-slate-500 mt-2">
                    Supports <strong>PDF, DOCX, PPTX, XLSX, Markdown, CSV, RTF, EPUB, TXT</strong>. Text is automatically parsed and vectorized.
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button 
                  type="button" 
                  onClick={() => { setIsAddingDoc(false); setDocError(null); }} 
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl text-sm font-medium transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={isSubmitting} 
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-sm font-bold shadow-sm flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  Vectorize & Save
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Similarity Search & Vector Retrieval Live Tester */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                <Search className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Similarity Search & Vector Retrieval</h3>
                <p className="text-xs text-slate-500">Test live semantic cosine similarity retrieval on this knowledge base</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-mono font-semibold flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                pgvector 768-dim active
              </span>
            </div>
          </div>

          {aiCredentials.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
              <div className="flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span className="font-semibold text-slate-700">Query Embedding Key:</span>
                <select
                  value={selectedCredentialId}
                  onChange={e => setSelectedCredentialId(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-purple-500 text-slate-800"
                >
                  <option value="">Default: OpenAI (text-embedding-3-small)</option>
                  {aiCredentials.map(cred => (
                    <option key={cred.id} value={cred.id}>
                      {cred.provider === 'openai'
                        ? `OpenAI (${cred.name}) · text-embedding-3-small`
                        : `${cred.providerLabel} (${cred.name})`}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setIntegrationModalOpen(true)}
                className="text-purple-600 hover:text-purple-700 font-bold hover:underline"
              >
                + Connect Key
              </button>
            </div>
          )}

          <form onSubmit={handleSimilaritySearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={testQuery}
                onChange={e => setTestQuery(e.target.value)}
                placeholder="Ask a question or enter a search query to test vector retrieval..."
                className="w-full pl-9 pr-4 py-2.5 bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-all"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || !testQuery.trim() || docs.length === 0}
              className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-all active:scale-95 shadow-sm shrink-0 cursor-pointer"
            >
              {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>Retrieve</span>
            </button>
            {searchResults && (
              <button
                type="button"
                onClick={() => { setSearchResults(null); setTestQuery(''); setSearchError(null); }}
                className="px-3 py-2.5 text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl text-sm transition-colors"
                title="Clear results"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </form>

          {searchError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{searchError}</span>
            </div>
          )}

          {searchResults && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
                <span>
                  Query: <strong className="text-slate-800 font-sans">"{searchResults.query}"</strong>
                </span>
                <span>
                  {searchResults.totalMatches} matches found {searchResults.latencyMs !== undefined && `(${searchResults.latencyMs}ms)`}
                </span>
              </div>

              {searchResults.matches.length === 0 ? (
                <div className="text-center py-6 bg-slate-50 rounded-xl text-xs text-slate-500">
                  No matching documents found above similarity threshold. Try rephrasing your search query.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {searchResults.matches.map((match, idx) => {
                    const similarityPct = Math.round(match.similarity * 100);
                    return (
                      <div key={match.id || idx} className="p-3.5 bg-purple-50/40 border border-purple-200/80 rounded-xl space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded-md bg-purple-600 text-white text-[10px] flex items-center justify-center font-mono">
                              #{idx + 1}
                            </span>
                            {match.title}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold font-mono ${
                            similarityPct >= 75
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : similarityPct >= 50
                              ? 'bg-purple-100 text-purple-800 border border-purple-300'
                              : 'bg-slate-100 text-slate-700'
                          }`}>
                            {similarityPct}% Match ({match.similarity})
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 font-mono whitespace-pre-wrap line-clamp-3 bg-white/80 p-2.5 rounded-lg border border-purple-100">
                          {match.content}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4 text-purple-600" />
              Indexed Documents ({docs.length})
            </h3>
            <span className="text-xs text-slate-400 font-mono">pgvector 768-dim embeddings</span>
          </div>

          {docs.length === 0 && !isAddingDoc && (
            <div className="text-center py-14 bg-white border border-slate-200 border-dashed rounded-2xl p-6">
              <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-500 flex items-center justify-center mx-auto mb-3">
                <FileText className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">No documents indexed yet</h3>
              <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                Add text documents, manuals, or policies to give your AI agent long-term semantic memory.
              </p>
              <button 
                onClick={() => setIsAddingDoc(true)} 
                className="mt-4 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl inline-flex items-center gap-2 text-xs font-bold transition-all shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Add First Document
              </button>
            </div>
          )}

          {docs.map(doc => {
            const docSize = getByteLength(doc.content || '');
            return (
              <div key={doc.id} className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs hover:border-slate-300 transition-all flex items-start justify-between group">
                <div className="flex gap-3.5 min-w-0 flex-1 pr-4">
                  <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 shrink-0 mt-0.5">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-slate-900">{doc.title}</h4>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-mono font-medium">
                        {formatStorageSize(docSize)}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
                      {doc.content}
                    </p>
                  </div>
                </div>
                <button 
                  type="button" 
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleDeleteDoc(doc.id); }} 
                  className="p-2 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 transition-all shrink-0 cursor-pointer"
                  title="Delete Document"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>

        <IntegrationModal
          isOpen={integrationModalOpen}
          onClose={() => { setIntegrationModalOpen(false); loadAiCredentials(); }}
          onBack={() => { setIntegrationModalOpen(false); loadAiCredentials(); }}
          onConnect={() => { setIntegrationModalOpen(false); loadAiCredentials(); }}
        />
      </div>
    );
  }

  // Render Main Knowledge Bases Overview Page
  return (
    <div className="space-y-6">
      <PageHeader
        title="Knowledge Bases"
        description="Persistent vector memory databases powered by pgvector. Connect documents directly to your MCP servers and AI agents."
        badge={`${kbs.length} Repositories`}
        actions={
          <button 
            onClick={() => setIsCreating(true)} 
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-2 text-xs font-semibold transition-all shadow-xs shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Knowledge Base
          </button>
        }
      />

      {/* Storage Utilization & Plan Quota Banner */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-sm relative overflow-hidden border border-slate-800">
        <div className="relative z-10 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold tracking-wide uppercase bg-indigo-500/30 text-indigo-300 border border-indigo-400/40">
                  Self-Hosted Storage
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  {stats?.limitMb && stats.limitMb >= 1024 ? `${(stats.limitMb/1024).toFixed(0)} GB Soft Cap` : `${stats?.limitMb || 2048} MB Soft Cap`}
                </span>
              </div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Knowledge Base Storage Utilization
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Total Utilized</div>
                <div className="text-lg font-bold text-indigo-300 font-mono">
                  {formatStorageSize(stats?.usedBytes || 0)} / {stats?.limitMb && stats.limitMb >= 1024 ? `${(stats.limitMb/1024).toFixed(0)} GB` : `${stats?.limitMb || 2048} MB`}
                </div>
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="w-full bg-slate-800/80 rounded-full h-2.5 overflow-hidden border border-slate-700/50 p-0.5">
              <div 
                className={`h-full rounded-full transition-all duration-700 ${
                  (stats?.usedPercentage || 0) > 85 
                    ? 'bg-rose-500' 
                    : (stats?.usedPercentage || 0) > 65 
                      ? 'bg-amber-500' 
                      : 'bg-indigo-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(1, stats?.usedPercentage || 0))}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-slate-400">
              <span>Used: {stats?.usedMb || 0} MB ({stats?.usedPercentage || 0}%)</span>
              <span>Available: {Math.max(0, (stats?.limitMb || 500) - (stats?.usedMb || 0)).toFixed(1)} MB</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Knowledge Bases */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <Database className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
              Active Repos
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">{formatNumber(stats?.totalKbs || kbs.length)}</div>
            <div className="text-xs font-semibold text-slate-500 mt-0.5">Knowledge Bases</div>
          </div>
          <div className="text-[11px] text-slate-400 border-t border-slate-100 pt-2 flex items-center justify-between">
            <span>Configured Repos</span>
            <span className="font-mono font-bold text-slate-700">{kbs.length}</span>
          </div>
        </div>

        {/* Card 2: Indexed Documents */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <FileText className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
              Vector Docs
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">{formatNumber(stats?.totalDocs || 0)}</div>
            <div className="text-xs font-semibold text-slate-500 mt-0.5">Indexed Documents</div>
          </div>
          <div className="text-[11px] text-slate-400 border-t border-slate-100 pt-2 flex items-center justify-between">
            <span>Total Words</span>
            <span className="font-mono font-bold text-slate-700">{formatNumber(stats?.totalWords || 0)}</span>
          </div>
        </div>

        {/* Card 3: Vector Embeddings */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
              <Cpu className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
              pgvector 768d
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">{formatNumber(stats?.totalVectors || 0)}</div>
            <div className="text-xs font-semibold text-slate-500 mt-0.5">Embeddings Generated</div>
          </div>
          <div className="text-[11px] text-slate-400 border-t border-slate-100 pt-2 flex items-center justify-between">
            <span>Dimension Size</span>
            <span className="font-mono font-bold text-slate-700">768 Float32</span>
          </div>
        </div>

        {/* Card 4: Quota Status */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
              <HardDrive className="w-5 h-5" />
            </div>
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
              (stats?.usedPercentage || 0) > 85 ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}>
              {(stats?.usedPercentage || 0) > 85 ? 'High Usage' : 'Healthy Quota'}
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">{stats?.usedPercentage || 0}%</div>
            <div className="text-xs font-semibold text-slate-500 mt-0.5">Quota Utilized</div>
          </div>
          <div className="text-[11px] text-slate-400 border-t border-slate-100 pt-2 flex items-center justify-between">
            <span>Storage Cap</span>
            <span className="font-mono font-bold text-slate-700">
              {stats?.limitMb && stats.limitMb >= 1024 ? `${(stats.limitMb/1024).toFixed(1)} GB` : `${stats?.limitMb || 2048} MB`}
            </span>
          </div>
        </div>
      </div>

      {/* Create Knowledge Base Modal / Collapse */}
      {isCreating && (
        <div className="p-6 bg-white border border-indigo-200 rounded-2xl shadow-sm mb-6 animate-fade-in">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-indigo-600" />
              New Knowledge Base
            </h3>
            <span className="text-xs text-slate-500 font-medium">Vector memory repository</span>
          </div>
          <form onSubmit={handleCreateKb} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Name</label>
              <input 
                required 
                value={newKbName} 
                onChange={e => setNewKbName(e.target.value)} 
                type="text" 
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200/90 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm outline-none transition-all" 
                placeholder="E.g., Engineering Runbooks, Customer FAQs, Product Specs" 
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Description</label>
              <input 
                value={newKbDesc} 
                onChange={e => setNewKbDesc(e.target.value)} 
                type="text" 
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200/90 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm outline-none transition-all" 
                placeholder="Optional description of the contents and use case" 
              />
            </div>
            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
              <button 
                type="button" 
                onClick={() => setIsCreating(false)} 
                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-2 transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Repository
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Grid of Knowledge Bases */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {kbs.length === 0 && !isCreating && (
          <div className="col-span-full text-center py-16 px-6 bg-slate-50/50 border border-dashed border-slate-200/90 rounded-2xl">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3 shadow-xs">
              <Database className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 mb-1">No Knowledge Bases Yet</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4 leading-relaxed">
              Create a knowledge base to start indexing documents with pgvector embeddings for your AI workflows and MCP tools.
            </p>
            <button 
              onClick={() => setIsCreating(true)} 
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl inline-flex items-center gap-2 text-xs font-semibold transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create First Knowledge Base
            </button>
          </div>
        )}
        {kbs.map(kb => (
          <div 
            key={kb.id} 
            onClick={() => setSelectedKb(kb)} 
            className="p-5 bg-white border border-slate-200/90 rounded-2xl hover:shadow-md hover:border-indigo-300 transition-all cursor-pointer flex flex-col group relative shadow-xs"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 group-hover:scale-105 transition-transform shadow-2xs">
                <Database className="w-5 h-5" />
              </div>
              <button 
                onClick={(e) => { e.stopPropagation(); handleDeleteKb(kb.id); }} 
                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 transition-all cursor-pointer"
                title="Delete Knowledge Base"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <h3 className="text-sm font-bold text-slate-900 mb-1 group-hover:text-indigo-600 transition-colors">
              {kb.name}
            </h3>
            <p className="text-xs text-slate-500 line-clamp-2 mb-4 flex-1 leading-relaxed">
              {kb.description || 'Vector memory repository for AI MCP server agents.'}
            </p>

            <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-[10px] font-mono text-slate-400">ID: {kb.id}</span>
              <span className="font-semibold text-indigo-600 group-hover:translate-x-0.5 transition-transform flex items-center gap-1 text-xs">
                Open Documents <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        ))}
      </div>

      <IntegrationModal
        isOpen={integrationModalOpen}
        onClose={() => { setIntegrationModalOpen(false); loadAiCredentials(); }}
        onBack={() => { setIntegrationModalOpen(false); loadAiCredentials(); }}
        onConnect={() => { setIntegrationModalOpen(false); loadAiCredentials(); }}
      />
    </div>
  );
}
