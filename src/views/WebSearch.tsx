import React, { useState } from 'react';
import { Globe, Search, ExternalLink, ArrowRight, RefreshCw, FileText, Link as LinkIcon, Copy, Check, LayoutTemplate } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { PageHeader } from '../components/layout/PageHeader';

export function WebSearch() {
  const [activeTab, setActiveTab] = useState<'search' | 'fetch' | 'mcp_servers'>('search');

  // Search States
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState('duckduckgo');
  const [searchResults, setSearchResults] = useState<any[] | null>(null);
  const [searchIsLoading, setSearchIsLoading] = useState(false);
  const [searchError, setSearchError] = useState('');

  // Fetch States
  const [url, setUrl] = useState('');
  const [format, setFormat] = useState('markdown');
  const [fetchResult, setFetchResult] = useState<string | null>(null);
  const [fetchIsLoading, setFetchIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [copied, setCopied] = useState(false);

  // MCP Servers States
  const [servers, setServers] = useState<any[]>([]);
  const [serversLoading, setServersLoading] = useState(false);
  const [selectedServerIds, setSelectedServerIds] = useState<Set<string>>(new Set());
  const [updateLoading, setUpdateLoading] = useState(false);

  const fetchServers = async () => {
    setServersLoading(true);
    try {
      const response = await fetch('/api/mcp', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token') || localStorage.getItem('githubToken') || ''}`,
          
        }
      });
      if (response.ok) {
        const data = await response.json();
        setServers(data);
        const selected = new Set<string>();
        data.forEach((server: any) => {
          const config = server.config || {};
          const enabledTools = config.enabledSystemTools || [];
          if (enabledTools.includes('search_web') || enabledTools.includes('fetch_url')) {
            selected.add(server.id);
          }
        });
        setSelectedServerIds(selected);
      }
    } catch (err) {
      console.error('Failed to fetch servers:', err);
    } finally {
      setServersLoading(false);
    }
  };

  React.useEffect(() => {
    if (activeTab === 'mcp_servers') {
      fetchServers();
    }
  }, [activeTab]);

  const handleUpdateServers = async () => {
    setUpdateLoading(true);
    try {
      for (const server of servers) {
        const isSelected = selectedServerIds.has(server.id);
        const config = server.config || {};
        const enabledTools = config.enabledSystemTools || [];
        const hasTools = enabledTools.includes('search_web') || enabledTools.includes('fetch_url');
        
        if (isSelected !== hasTools) {
          let newEnabledTools = [...enabledTools];
          if (isSelected) {
            if (!newEnabledTools.includes('search_web')) newEnabledTools.push('search_web');
            if (!newEnabledTools.includes('fetch_url')) newEnabledTools.push('fetch_url');
          } else {
            newEnabledTools = newEnabledTools.filter((t: string) => t !== 'search_web' && t !== 'fetch_url');
          }
          
          await fetch(`/api/mcp/${server.id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('token') || localStorage.getItem('githubToken') || ''}`,
              
            },
            body: JSON.stringify({
              name: server.name,
              tools: server.tools,
              skillDescription: server.skillDescription,
              config: { ...config, enabledSystemTools: newEnabledTools }
            })
          });
        }
      }
      await fetchServers();
    } catch (err) {
      console.error('Failed to update servers:', err);
    } finally {
      setUpdateLoading(false);
    }
  };

  const toggleServer = (id: string) => {
    const newSet = new Set(selectedServerIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedServerIds(newSet);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setSearchIsLoading(true);
    setSearchError('');
    setSearchResults(null);

    try {
      const response = await fetch('/api/mcp/master/tool/call', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token') || localStorage.getItem('githubToken') || ''}`,
          
        },
        body: JSON.stringify({
          name: 'search_web',
          arguments: { q: query.trim(), provider }
        })
      });

      const text = await response.text();
      let data: any = {};
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`Server returned status ${response.status}: ${text.slice(0, 200)}`);
      }
      
      if (!response.ok) throw new Error(data.error || 'Failed to perform web search');
      if (data.error) throw new Error(data.error);

      if (typeof data.results === 'string') {
        setSearchError(data.results);
      } else {
        setSearchResults(data.results || []);
      }
    } catch (err: any) {
      setSearchError(err.message || 'An unexpected error occurred while searching.');
    } finally {
      setSearchIsLoading(false);
    }
  };

  const handleFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    setFetchIsLoading(true);
    setFetchError('');
    setFetchResult(null);

    try {
      const response = await fetch('/api/mcp/master/tool/call', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token') || localStorage.getItem('githubToken') || ''}`,
          
        },
        body: JSON.stringify({
          name: 'fetch_url',
          arguments: { url: url.trim(), format }
        })
      });

      const text = await response.text();
      let data: any = {};
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`Server returned status ${response.status}: ${text.slice(0, 200)}`);
      }
      
      if (!response.ok) throw new Error(data.error || 'Failed to fetch URL');
      if (data.error) throw new Error(data.error);

      if (data.result && Array.isArray(data.result)) {
        const textContent = data.result.find((c: any) => c.type === 'text')?.text;
        setFetchResult(textContent || JSON.stringify(data.result, null, 2));
      } else {
        setFetchResult(JSON.stringify(data, null, 2));
      }
    } catch (err: any) {
      setFetchError(err.message || 'An unexpected error occurred while fetching.');
    } finally {
      setFetchIsLoading(false);
    }
  };

  const copyToClipboard = () => {
    if (!fetchResult) return;
    navigator.clipboard.writeText(fetchResult);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6 w-full pb-20">
      <PageHeader
        title="Web Capabilities"
        description="Native deep web search, full-text URL extraction, and Model Context Protocol browser capabilities."
        badge="MCP Tools"
        badgeVariant="brand"
        icon={<Globe className="w-5 h-5 text-indigo-600" />}
      />

      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100/90 rounded-xl border border-slate-200/80 overflow-x-auto w-full sm:w-fit">
        <button
          onClick={() => setActiveTab('search')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'search'
              ? 'bg-white text-indigo-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Search className="w-3.5 h-3.5" />
          <span>search_web</span>
        </button>
        <button
          onClick={() => setActiveTab('fetch')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'fetch'
              ? 'bg-white text-indigo-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <LinkIcon className="w-3.5 h-3.5" />
          <span>fetch_url</span>
        </button>
        <button
          onClick={() => setActiveTab('mcp_servers')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'mcp_servers'
              ? 'bg-white text-indigo-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <LayoutTemplate className="w-3.5 h-3.5" />
          <span>Attached MCP Servers</span>
        </button>
      </div>

      {activeTab === 'search' && (
        <div className="space-y-6">
          <Card className="border-indigo-100 shadow-sm bg-white overflow-hidden">
            <div className="p-6">
              <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Search className="h-5 w-5 text-indigo-400" />
                  </div>
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Ask anything or search the live web..."
                    className="block w-full pl-11 pr-4 py-3.5 border border-indigo-200 rounded-xl text-slate-900 font-medium placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all bg-indigo-50/30"
                  />
                </div>
                <div className="w-full sm:w-48 shrink-0">
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    className="block w-full px-4 py-3.5 border border-indigo-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                  >
                    <option value="duckduckgo">DuckDuckGo</option>
                    <option value="bing">Bing</option>
                    <option value="searxng">SearXNG</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={searchIsLoading || !query.trim()}
                  className="px-8 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {searchIsLoading ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      Searching
                    </>
                  ) : (
                    <>
                      Search
                      <ArrowRight className="w-5 h-5" />
                    </>
                  )}
                </button>
              </form>
            </div>
          </Card>

          {searchError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <span className="text-rose-600 font-bold">!</span>
              </div>
              <div className="flex-1 pt-1.5">
                <h3 className="text-sm font-bold text-rose-800">Search Issue</h3>
                <p className="text-sm font-medium text-rose-600 mt-1">{searchError}</p>
              </div>
            </div>
          )}

          {searchResults && searchResults.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 px-1">
                <Globe className="w-5 h-5 text-indigo-500" />
                Search Results
              </h2>
              
              <div className="grid gap-4">
                {searchResults.map((result, idx) => (
                  <a 
                    key={idx} 
                    href={result.url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="group block p-5 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 hover:shadow-md transition-all relative overflow-hidden"
                  >
                    <div className="absolute top-0 left-0 w-1 h-full bg-slate-200 group-hover:bg-indigo-500 transition-colors" />
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-1 mb-2">
                          {result.title}
                        </h3>
                        <p className="text-sm font-medium text-slate-600 leading-relaxed">
                          {result.snippet}
                        </p>
                        <div className="flex items-center gap-1.5 mt-4 text-xs font-semibold text-slate-400 group-hover:text-indigo-500 transition-colors truncate">
                          <Globe className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{result.url}</span>
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center shrink-0 group-hover:bg-indigo-50 transition-colors border border-slate-100 group-hover:border-indigo-100">
                        <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-indigo-600" />
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'fetch' && (
        <div className="space-y-6">
          <Card className="border-indigo-100 shadow-sm bg-white overflow-hidden">
            <div className="p-6">
              <form onSubmit={handleFetch} className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <LinkIcon className="h-5 w-5 text-indigo-400" />
                  </div>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://example.com/article"
                    className="block w-full pl-11 pr-4 py-3.5 border border-indigo-200 rounded-xl text-slate-900 font-medium placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all bg-indigo-50/30"
                  />
                </div>
                <div className="w-full sm:w-48 shrink-0">
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                    className="block w-full px-4 py-3.5 border border-indigo-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                  >
                    <option value="markdown">Markdown</option>
                    <option value="text">Raw Text</option>
                    <option value="html">HTML</option>
                    <option value="metadata">Metadata Only</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={fetchIsLoading || !url.trim()}
                  className="px-8 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {fetchIsLoading ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      Fetching
                    </>
                  ) : (
                    <>
                      Extract
                      <ArrowRight className="w-5 h-5" />
                    </>
                  )}
                </button>
              </form>
            </div>
          </Card>

          {fetchError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <span className="text-rose-600 font-bold">!</span>
              </div>
              <div className="flex-1 pt-1.5">
                <h3 className="text-sm font-bold text-rose-800">Fetch Issue</h3>
                <p className="text-sm font-medium text-rose-600 mt-1">{fetchError}</p>
              </div>
            </div>
          )}

          {fetchResult && (
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-indigo-500" />
                  Extracted Content
                </h2>
                <button
                  onClick={copyToClipboard}
                  className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-200 hover:border-indigo-300 text-slate-600 hover:text-indigo-600 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied!' : 'Copy Text'}
                </button>
              </div>
              
              <div className="bg-slate-900 rounded-xl border border-slate-800 p-4 max-h-[600px] overflow-y-auto">
                <pre className="text-sm font-mono text-slate-300 whitespace-pre-wrap word-break-break-word">
                  {fetchResult}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
      {activeTab === 'mcp_servers' && (
        <div className="space-y-6">
          <Card className="border-indigo-100 shadow-sm bg-white overflow-hidden">
            <div className="p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Manage Web Capabilities</h2>
                  <p className="text-sm font-medium text-slate-500">Enable or disable web search and fetch tools for your MCP servers.</p>
                </div>
                <button
                  onClick={handleUpdateServers}
                  disabled={updateLoading}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-sm transition-all disabled:opacity-50 flex items-center gap-2"
                >
                  {updateLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  {updateLoading ? 'Updating...' : 'Update Servers'}
                </button>
              </div>

              {serversLoading ? (
                <div className="flex justify-center items-center py-12">
                  <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin" />
                </div>
              ) : servers.length === 0 ? (
                <div className="text-center py-12 border border-slate-100 bg-slate-50 rounded-xl">
                  <LayoutTemplate className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                  <h3 className="text-base font-bold text-slate-700">No MCP Servers Found</h3>
                  <p className="text-sm text-slate-500 mt-1">Create an MCP server first to attach web capabilities.</p>
                </div>
              ) : (
                <div className="grid gap-3">
                  {servers.map((server) => {
                    const isSelected = selectedServerIds.has(server.id);
                    return (
                      <div 
                        key={server.id} 
                        onClick={() => toggleServer(server.id)}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border-2 transition-all cursor-pointer ${
                          isSelected ? 'border-indigo-500 bg-indigo-50/30' : 'border-slate-100 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3 mb-2 sm:mb-0">
                          <div className={`w-6 h-6 shrink-0 rounded flex items-center justify-center border transition-colors ${
                            isSelected ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-300 text-transparent'
                          }`}>
                            <Check className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">{server.name}</h3>
                            <p className="text-xs font-medium text-slate-500">ID: {server.id}</p>
                          </div>
                        </div>
                        {isSelected && (
                          <div className="flex items-center gap-2 pl-9 sm:pl-0">
                            <span className="px-2 py-1 bg-indigo-100 text-indigo-700 text-[10px] uppercase tracking-wider font-bold rounded">search_web</span>
                            <span className="px-2 py-1 bg-indigo-100 text-indigo-700 text-[10px] uppercase tracking-wider font-bold rounded">fetch_url</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
