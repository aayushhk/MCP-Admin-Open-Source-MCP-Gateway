import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Send, Save, Share2, Copy, Check, Plus, Trash2, X, Globe, 
  Code, FileJson, Sparkles, RefreshCw, ChevronDown, ExternalLink, 
  AlertCircle, CheckCircle2, Pin, Settings, FileText, Eye, EyeOff, 
  Lock, Shield, Terminal, ArrowRight, Play, Search, Clock, Database,
  CornerDownRight, CheckSquare, Square, Layers, HelpCircle, Download,
  Maximize2, Minimize2, GripHorizontal
} from 'lucide-react';
import type { VaultSecret } from '../../types';
import { useDynamicVariables, type DynamicVariable, type DynamicVariableType } from '../../contexts/DynamicVariablesContext';
import { DynamicVariablesModal } from '../ui/Modals/DynamicVariablesModal';
import { EnumOptionsEditor } from '../ui/EnumOptionsEditor';

interface PostmanHttpEditorProps {
  initialTool?: any;
  vaultSecrets?: VaultSecret[];
  onSave: (toolData: {
    name: string;
    description: string;
    schema: any;
    config: any;
  }) => Promise<void>;
  onClose: () => void;
  onPinResponse?: (response: any) => void;
}

interface KeyValueRow {
  id: string;
  enabled: boolean;
  key: string;
  value: string;
  valueType?: 'manual' | 'vault' | 'argument';
  description?: string;
}

interface RequestHistoryItem {
  id: string;
  timestamp: Date;
  method: string;
  url: string;
  status?: number;
  statusText?: string;
  timeMs?: number;
  sizeBytes?: number;
  response?: any;
}

const COMMON_HEADER_SUGGESTIONS = [
  'Accept',
  'Accept-Encoding',
  'Accept-Language',
  'Authorization',
  'Cache-Control',
  'Content-Type',
  'Origin',
  'User-Agent',
  'X-API-Key',
  'X-Requested-With',
  'x-webhook-secret',
];

const METHOD_COLORS: Record<string, { text: string; bg: string; border: string }> = {
  GET: { text: 'text-sky-400', bg: 'bg-sky-500/10', border: 'border-sky-500/20' },
  POST: { text: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },
  PUT: { text: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20' },
  PATCH: { text: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/20' },
  DELETE: { text: 'text-rose-400', bg: 'bg-rose-500/10', border: 'border-rose-500/20' },
  HEAD: { text: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
  OPTIONS: { text: 'text-slate-400', bg: 'bg-slate-500/10', border: 'border-slate-500/20' },
};

export function PostmanHttpEditor({
  initialTool,
  vaultSecrets = [],
  onSave,
  onClose,
  onPinResponse,
}: PostmanHttpEditorProps) {
  const { variables: globalVariables, upsertVariable } = useDynamicVariables();

  // Tool Identity State
  const [toolName, setToolName] = useState(initialTool?.name || 'Custom HTTP Tool');
  const [toolDescription, setToolDescription] = useState(
    initialTool?.description || 'Execute custom HTTP requests with rich headers, auth, query params, and body payloads.'
  );

  // Parse initial schema
  const initialApiSchema = initialTool?.schema?.api_schema || {};

  // Request URL & Method
  const [method, setMethod] = useState<string>(initialApiSchema.method || 'POST');
  const [url, setUrl] = useState<string>(initialApiSchema.url || 'https://api.example.com/v1/resource');
  const [methodDropdownOpen, setMethodDropdownOpen] = useState(false);

  // Active Tab: 'params' | 'authorization' | 'headers' | 'body' | 'variables' | 'scripts' | 'settings' | 'docs'
  const [activeTab, setActiveTab] = useState<'params' | 'authorization' | 'headers' | 'body' | 'variables' | 'scripts' | 'settings' | 'docs'>('body');

  // Query Params
  const [queryParams, setQueryParams] = useState<KeyValueRow[]>(() => {
    if (Array.isArray(initialApiSchema.query_params_schema) && initialApiSchema.query_params_schema.length > 0) {
      return initialApiSchema.query_params_schema.map((p: any, idx: number) => ({
        id: `param-${idx}-${Date.now()}`,
        enabled: p.enabled !== false,
        key: p.name || p.key || '',
        value: p.value || '',
        valueType: p.valueType || 'manual',
        description: p.description || '',
      }));
    }
    return [
      { id: 'param-0', enabled: true, key: '', value: '', valueType: 'manual', description: '' }
    ];
  });
  const [bulkEditParams, setBulkEditParams] = useState(false);
  const [bulkParamsText, setBulkParamsText] = useState('');

  // Headers
  const [headers, setHeaders] = useState<KeyValueRow[]>(() => {
    if (Array.isArray(initialApiSchema.request_headers) && initialApiSchema.request_headers.length > 0) {
      return initialApiSchema.request_headers.map((h: any, idx: number) => ({
        id: `header-${idx}-${Date.now()}`,
        enabled: h.enabled !== false,
        key: h.name || h.key || '',
        value: h.value || '',
        valueType: h.valueType || 'manual',
        description: h.description || '',
      }));
    }
    return [
      { id: 'h-1', enabled: true, key: 'Content-Type', value: 'application/json', valueType: 'manual', description: 'JSON payload' },
      { id: 'h-2', enabled: true, key: 'Accept', value: 'application/json', valueType: 'manual', description: '' },
      { id: 'h-3', enabled: false, key: 'User-Agent', value: 'AgentOS/1.0', valueType: 'manual', description: '' },
      { id: 'h-empty', enabled: true, key: '', value: '', valueType: 'manual', description: '' }
    ];
  });
  const [bulkEditHeaders, setBulkEditHeaders] = useState(false);
  const [bulkHeadersText, setBulkHeadersText] = useState('');

  // Authorization State
  const initialAuth = initialApiSchema.auth || {};
  const [authType, setAuthType] = useState<'none' | 'bearer' | 'api_key' | 'basic' | 'vault'>(
    initialAuth.type || (initialTool?.config?.vaultSecretId ? 'vault' : 'none')
  );
  const [bearerToken, setBearerToken] = useState(initialAuth.token || '');
  const [bearerPrefix, setBearerPrefix] = useState(initialAuth.prefix || 'Bearer');
  const [apiKeyName, setApiKeyName] = useState(initialAuth.key || 'X-API-Key');
  const [apiKeyValue, setApiKeyValue] = useState(initialAuth.value || '');
  const [apiKeyAddTo, setApiKeyAddTo] = useState<'header' | 'query'>(initialAuth.addTo || 'header');
  const [basicUsername, setBasicUsername] = useState(initialAuth.username || '');
  const [basicPassword, setBasicPassword] = useState(initialAuth.password || '');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedVaultSecretId, setSelectedVaultSecretId] = useState(
    initialAuth.vaultSecretId || initialTool?.config?.vaultSecretId || ''
  );

  // Body State
  const [bodyType, setBodyType] = useState<'none' | 'form-data' | 'x-www-form-urlencoded' | 'raw' | 'binary' | 'graphql'>(
    initialApiSchema.body_type || 'raw'
  );
  const [rawFormat, setRawFormat] = useState<'json' | 'text' | 'javascript' | 'html' | 'xml'>('json');
  const [rawBody, setRawBody] = useState<string>(() => {
    if (typeof initialApiSchema.raw_body === 'string') return initialApiSchema.raw_body;
    if (initialApiSchema.request_body_schema && Array.isArray(initialApiSchema.request_body_schema)) {
      const sampleObj: any = {};
      initialApiSchema.request_body_schema.forEach((p: any) => {
        if (p.name) sampleObj[p.name] = p.value || '';
      });
      return JSON.stringify(sampleObj, null, 2);
    }
    return JSON.stringify({
      title: "Sample Webhook Request",
      priority: "high",
      payload: {
        timestamp: new Date().toISOString()
      }
    }, null, 2);
  });

  // Form Data & URL-encoded rows
  const [formData, setFormData] = useState<Array<{ id: string; enabled: boolean; key: string; value: string; type: 'text' | 'file'; description?: string }>>([
    { id: 'fd-0', enabled: true, key: '', value: '', type: 'text', description: '' }
  ]);
  const [urlencodedData, setUrlencodedData] = useState<KeyValueRow[]>([
    { id: 'urlenc-0', enabled: true, key: '', value: '', description: '' }
  ]);
  const [graphqlQuery, setGraphqlQuery] = useState('query GetResources {\n  resources {\n    id\n    name\n  }\n}');
  const [graphqlVariables, setGraphqlVariables] = useState('{\n  "limit": 10\n}');

  // Settings
  const [timeoutSeconds, setTimeoutSeconds] = useState<number>(initialApiSchema.settings?.timeout || 30);
  const [followRedirects, setFollowRedirects] = useState<boolean>(initialApiSchema.settings?.followRedirects !== false);
  const [verifySsl, setVerifySsl] = useState<boolean>(initialApiSchema.settings?.verifySsl !== false);

  // Tests & Scripts
  const [testScript, setTestScript] = useState(
    initialApiSchema.test_scripts || 
    `// Pre-request and Test Assertions\npm.test("Status code is 200", function () {\n    pm.response.to.have.status(200);\n});\n\npm.test("Response time is less than 1500ms", function () {\n    pm.expect(pm.response.responseTime).to.be.below(1500);\n});`
  );

  // Execution & Response State
  const [isSending, setIsSending] = useState(false);
  const [testResponse, setTestResponse] = useState<any>(initialTool?.config?.pinnedResponse || null);
  const [pinnedResponse, setPinnedResponse] = useState<any>(initialTool?.config?.pinnedResponse || null);
  const [responseSubTab, setResponseSubTab] = useState<'body' | 'headers' | 'request' | 'tests'>('body');
  const [responseBodyView, setResponseBodyView] = useState<'pretty' | 'raw' | 'preview'>('pretty');
  const [searchResponseQuery, setSearchResponseQuery] = useState('');
  const [history, setHistory] = useState<RequestHistoryItem[]>([]);
  const [historyDropdownOpen, setHistoryDropdownOpen] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [showCurlModal, setShowCurlModal] = useState(false);
  const [showSchemaModal, setShowSchemaModal] = useState(false);
  const [showDynamicVarsModal, setShowDynamicVarsModal] = useState(false);
  const [newVarKey, setNewVarKey] = useState('');
  const [newVarVal, setNewVarVal] = useState('');
  const [newVarDesc, setNewVarDesc] = useState('');
  const [newVarType, setNewVarType] = useState<'string' | 'number' | 'boolean' | 'enum'>('string');
  const [newVarOptions, setNewVarOptions] = useState<string[]>([]);

  // Local variables state for the current tool (transient until explicitly saved)
  const [localVariables, setLocalVariables] = useState<DynamicVariable[]>(() => {
    const list: DynamicVariable[] = [];
    const dynPlaceholders = initialTool?.schema?.dynamic_variables?.dynamic_variable_placeholders;
    if (dynPlaceholders && typeof dynPlaceholders === 'object') {
      for (const [key, v] of Object.entries<any>(dynPlaceholders)) {
        if (!key) continue;
        const rawType = (v?.type || 'string').toLowerCase();
        const isEnum = rawType === 'enum' || (Array.isArray(v?.options) && v.options.length > 0);
        const options = Array.isArray(v?.options) ? v.options : (Array.isArray(v?.enum) ? v.enum : undefined);
        const val = v?.value !== undefined ? String(v.value) : '';
        const desc = v?.description || '';
        const varType: DynamicVariableType = isEnum ? 'enum' : (rawType === 'number' || rawType === 'int') ? 'number' : (rawType === 'boolean' || rawType === 'bool') ? 'boolean' : 'string';
        list.push({
          id: `var-${key}-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          key,
          value: val,
          type: varType,
          description: desc,
          options: options || []
        });
      }
    }
    return list;
  });

  // Real-time synchronization: When variables are changed via the Dynamic Variables Popup modal,
  // instantly update the matching local variables in this tool
  useEffect(() => {
    if (!globalVariables || globalVariables.length === 0) return;
    setLocalVariables(prev => {
      let hasChanged = false;
      const next = prev.map(locVar => {
        const gVar = globalVariables.find(gv => gv.key.toLowerCase() === locVar.key.toLowerCase());
        if (gVar) {
          const valDiff = gVar.value !== locVar.value;
          const descDiff = (gVar.description || '') !== (locVar.description || '');
          const typeDiff = gVar.type !== locVar.type;
          const optsDiff = JSON.stringify(gVar.options || []) !== JSON.stringify(locVar.options || []);
          if (valDiff || descDiff || typeDiff || optsDiff) {
            hasChanged = true;
            return {
              ...locVar,
              value: gVar.value,
              description: gVar.description || '',
              type: gVar.type,
              options: gVar.options || []
            };
          }
        }
        return locVar;
      });
      return hasChanged ? next : prev;
    });
  }, [globalVariables]);

  // Local variable mutators (only updates local state, never writes to DB or global context directly)
  const upsertLocalVariable = (
    key: string,
    value = '',
    description?: string,
    type?: DynamicVariableType,
    options?: string[]
  ) => {
    const cleanKey = key.trim().replace(/^\{\{\s*|\s*\}\}$/g, '').trim();
    if (!cleanKey) return;
    setLocalVariables(prev => {
      const idx = prev.findIndex(v => v.key.toLowerCase() === cleanKey.toLowerCase());
      const gVar = globalVariables.find(gv => gv.key.toLowerCase() === cleanKey.toLowerCase());
      const resolvedType: DynamicVariableType = type || gVar?.type || 'string';
      const resolvedVal = value !== undefined && value !== '' ? value : (gVar?.value || '');
      const resolvedDesc = description !== undefined ? description : (gVar?.description || '');
      const resolvedOpts = options !== undefined ? options : (gVar?.options || []);

      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          value: resolvedVal,
          description: resolvedDesc,
          type: resolvedType,
          options: resolvedOpts
        };
        return copy;
      }
      return [
        ...prev,
        {
          id: `var-${cleanKey}-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          key: cleanKey,
          value: resolvedVal,
          description: resolvedDesc,
          type: resolvedType,
          options: resolvedOpts
        }
      ];
    });
  };

  const updateLocalVariable = (id: string, updates: Partial<DynamicVariable>) => {
    setLocalVariables(prev => prev.map(v => v.id === id ? { ...v, ...updates } : v));
  };

  const removeLocalVariable = (id: string) => {
    setLocalVariables(prev => prev.filter(v => v.id !== id));
  };

  // Combined variables for insertion dropdowns (local takes precedence)
  const allAvailableVariables = useMemo(() => {
    const map = new Map<string, DynamicVariable>();
    globalVariables.forEach(gv => map.set(gv.key.toLowerCase(), gv));
    localVariables.forEach(lv => map.set(lv.key.toLowerCase(), lv));
    return Array.from(map.values());
  }, [globalVariables, localVariables]);

  // Real-time detection of {{var}} anywhere inside PostmanHttpEditor
  const detectedVariablesMap = useMemo(() => {
    const map = new Map<string, string[]>(); // varKey -> locations[]

    const scan = (text: any, locationName: string) => {
      if (!text || typeof text !== 'string') return;
      const matches = [...text.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)].map(m => m[1]?.trim()).filter(Boolean);
      for (const ph of matches) {
        if (!ph || ph.startsWith('_') || ph.toLowerCase() === 'id' || ph.toLowerCase().includes('lastpoll')) continue;
        const list = map.get(ph) || [];
        if (!list.includes(locationName)) {
          list.push(locationName);
        }
        map.set(ph, list);
      }
    };

    // 1. URL
    scan(url, 'URL');

    // 2. Query Params
    queryParams.forEach((p, i) => {
      if (p.key) scan(p.key, `Query Param #${i + 1} Key`);
      if (p.value) scan(p.value, `Query Param: ${p.key || `#${i + 1}`}`);
    });

    // 3. Headers
    headers.forEach((h, i) => {
      if (h.key) scan(h.key, `Header #${i + 1} Key`);
      if (h.value) scan(h.value, `Header: ${h.key || `#${i + 1}`}`);
    });

    // 4. Auth
    if (authType === 'bearer') scan(bearerToken, 'Bearer Token');
    if (authType === 'api_key') {
      scan(apiKeyName, 'API Key Name');
      scan(apiKeyValue, 'API Key Value');
    }
    if (authType === 'basic') {
      scan(basicUsername, 'Basic Auth Username');
      scan(basicPassword, 'Basic Auth Password');
    }

    // 5. Body
    if (bodyType === 'raw') scan(rawBody, 'Raw Body');
    if (bodyType === 'graphql') {
      scan(graphqlQuery, 'GraphQL Query');
      scan(graphqlVariables, 'GraphQL Variables');
    }
    if (bodyType === 'x-www-form-urlencoded') {
      urlencodedData.forEach((u, i) => {
        if (u.key) scan(u.key, `Form Key #${i + 1}`);
        if (u.value) scan(u.value, `Form: ${u.key || `#${i + 1}`}`);
      });
    }

    return map;
  }, [url, queryParams, headers, authType, bearerToken, apiKeyName, apiKeyValue, basicUsername, basicPassword, bodyType, rawBody, graphqlQuery, graphqlVariables, urlencodedData]);

  const detectedVariables = useMemo(() => Array.from(detectedVariablesMap.keys()), [detectedVariablesMap]);

  // Detected variables in specific areas for quick inline visual chips
  const urlVariables = useMemo(() => {
    if (!url) return [];
    return [...url.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)].map(m => m[1]?.trim()).filter(Boolean);
  }, [url]);

  const bodyVariables = useMemo(() => {
    if (bodyType !== 'raw' || !rawBody) return [];
    return [...rawBody.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)].map(m => m[1]?.trim()).filter(Boolean);
  }, [bodyType, rawBody]);

  // Detected variables that have not yet been added to local variables
  const unsavedDetectedVariables = useMemo(() => {
    return detectedVariables.filter(k => 
      k.length > 1 && 
      !k.startsWith('_') && 
      !localVariables.some(v => v.key.toLowerCase() === k.toLowerCase())
    );
  }, [detectedVariables, localVariables]);

  // Response Panel Height & Drag Resize State
  const [responseHeight, setResponseHeight] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('postman_response_panel_height');
      if (saved) {
        const val = Number(saved);
        if (!isNaN(val) && val >= 90 && val <= 1200) return val;
      }
    } catch {}
    return 290;
  });
  const [isResizingResponse, setIsResizingResponse] = useState(false);
  const [isResponseMinimized, setIsResponseMinimized] = useState(false);

  const handleStartResizeResponse = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizingResponse(true);
    const startY = e.clientY;
    const startHeight = isResponseMinimized ? 40 : responseHeight;

    const onMouseMove = (ev: MouseEvent) => {
      // Moving mouse UP (smaller clientY) increases response height
      const delta = startY - ev.clientY;
      const maxHeight = Math.max(220, window.innerHeight - 220);
      const newH = Math.max(90, Math.min(maxHeight, startHeight + delta));
      if (isResponseMinimized && newH > 90) {
        setIsResponseMinimized(false);
      }
      setResponseHeight(newH);
    };

    const onMouseUp = (ev: MouseEvent) => {
      setIsResizingResponse(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      const delta = startY - ev.clientY;
      const maxHeight = Math.max(220, window.innerHeight - 220);
      const finalH = Math.max(90, Math.min(maxHeight, startHeight + delta));
      try {
        localStorage.setItem('postman_response_panel_height', String(finalH));
      } catch {}
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Calculate active parameter count for badges
  const activeParamCount = useMemo(() => queryParams.filter(p => p.enabled && p.key.trim()).length, [queryParams]);
  const activeHeaderCount = useMemo(() => headers.filter(h => h.enabled && h.key.trim()).length, [headers]);
  const isAuthActive = authType !== 'none';
  const isBodyActive = bodyType !== 'none' && (
    (bodyType === 'raw' && rawBody.trim().length > 0) ||
    (bodyType === 'form-data' && formData.some(f => f.enabled && f.key.trim())) ||
    (bodyType === 'x-www-form-urlencoded' && urlencodedData.some(u => u.enabled && u.key.trim())) ||
    (bodyType === 'graphql' && graphqlQuery.trim().length > 0)
  );

  // Auto-sync query params from URL when URL is typed with query string
  const handleUrlChange = (newUrl: string) => {
    setUrl(newUrl);
    try {
      if (newUrl.includes('?')) {
        const queryStr = newUrl.substring(newUrl.indexOf('?') + 1);
        const searchParams = new URLSearchParams(queryStr);
        const extracted: KeyValueRow[] = [];
        searchParams.forEach((val, key) => {
          extracted.push({
            id: `param-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            enabled: true,
            key,
            value: val,
            valueType: 'manual',
            description: ''
          });
        });
        if (extracted.length > 0) {
          extracted.push({ id: 'param-empty', enabled: true, key: '', value: '', valueType: 'manual', description: '' });
          setQueryParams(extracted);
        }
      }
    } catch (e) {}
  };

  // Sync Params table back into URL query string
  const syncParamsToUrl = (newParams: KeyValueRow[]) => {
    try {
      const baseUrl = url.split('?')[0];
      const validParams = newParams.filter(p => p.enabled && p.key.trim());
      if (validParams.length === 0) {
        setUrl(baseUrl);
        return;
      }
      const searchParams = new URLSearchParams();
      validParams.forEach(p => {
        searchParams.append(p.key.trim(), p.value);
      });
      const queryString = searchParams.toString();
      setUrl(queryString ? `${baseUrl}?${queryString}` : baseUrl);
    } catch (e) {}
  };

  // Add / Update Query Params
  const updateQueryParam = (index: number, field: keyof KeyValueRow, val: any) => {
    const updated = [...queryParams];
    updated[index] = { ...updated[index], [field]: val };

    // If typing in the last row, automatically append an empty row
    if (index === updated.length - 1 && (updated[index].key || updated[index].value)) {
      updated.push({
        id: `param-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        enabled: true,
        key: '',
        value: '',
        valueType: 'manual',
        description: ''
      });
    }

    setQueryParams(updated);
    if (field === 'key' || field === 'value' || field === 'enabled') {
      syncParamsToUrl(updated);
    }
  };

  const removeQueryParam = (index: number) => {
    const updated = queryParams.filter((_, i) => i !== index);
    if (updated.length === 0) {
      updated.push({ id: 'param-empty', enabled: true, key: '', value: '', valueType: 'manual', description: '' });
    }
    setQueryParams(updated);
    syncParamsToUrl(updated);
  };

  // Bulk Edit Params toggle
  const toggleBulkParams = () => {
    if (!bulkEditParams) {
      const text = queryParams
        .filter(p => p.key.trim())
        .map(p => `${p.enabled ? '' : '//'}${p.key}:${p.value}`)
        .join('\n');
      setBulkParamsText(text);
      setBulkEditParams(true);
    } else {
      const lines = bulkParamsText.split('\n').filter(l => l.trim());
      const parsed: KeyValueRow[] = lines.map((l, i) => {
        const isCommented = l.trim().startsWith('//');
        const clean = isCommented ? l.replace(/^\/\/\s*/, '') : l;
        const [k, ...vParts] = clean.split(':');
        return {
          id: `param-bulk-${i}`,
          enabled: !isCommented,
          key: (k || '').trim(),
          value: vParts.join(':').trim(),
          valueType: 'manual',
          description: ''
        };
      });
      parsed.push({ id: 'param-empty', enabled: true, key: '', value: '', valueType: 'manual', description: '' });
      setQueryParams(parsed);
      syncParamsToUrl(parsed);
      setBulkEditParams(false);
    }
  };

  // Add / Update Headers
  const updateHeader = (index: number, field: keyof KeyValueRow, val: any) => {
    const updated = [...headers];
    updated[index] = { ...updated[index], [field]: val };

    if (index === updated.length - 1 && (updated[index].key || updated[index].value)) {
      updated.push({
        id: `h-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        enabled: true,
        key: '',
        value: '',
        valueType: 'manual',
        description: ''
      });
    }

    setHeaders(updated);
  };

  const removeHeader = (index: number) => {
    const updated = headers.filter((_, i) => i !== index);
    if (updated.length === 0) {
      updated.push({ id: 'h-empty', enabled: true, key: '', value: '', valueType: 'manual', description: '' });
    }
    setHeaders(updated);
  };

  // Bulk Edit Headers toggle
  const toggleBulkHeaders = () => {
    if (!bulkEditHeaders) {
      const text = headers
        .filter(h => h.key.trim())
        .map(h => `${h.enabled ? '' : '//'}${h.key}:${h.value}`)
        .join('\n');
      setBulkHeadersText(text);
      setBulkEditHeaders(true);
    } else {
      const lines = bulkHeadersText.split('\n').filter(l => l.trim());
      const parsed: KeyValueRow[] = lines.map((l, i) => {
        const isCommented = l.trim().startsWith('//');
        const clean = isCommented ? l.replace(/^\/\/\s*/, '') : l;
        const [k, ...vParts] = clean.split(':');
        return {
          id: `header-bulk-${i}`,
          enabled: !isCommented,
          key: (k || '').trim(),
          value: vParts.join(':').trim(),
          valueType: 'manual',
          description: ''
        };
      });
      parsed.push({ id: 'h-empty', enabled: true, key: '', value: '', valueType: 'manual', description: '' });
      setHeaders(parsed);
      setBulkEditHeaders(false);
    }
  };

  // Beautify JSON Body
  const handleBeautifyJson = () => {
    try {
      const parsed = JSON.parse(rawBody);
      setRawBody(JSON.stringify(parsed, null, 2));
    } catch (e: any) {
      alert('Cannot format invalid JSON: ' + e.message);
    }
  };

  // Insert Variable placeholder into raw body
  const handleInsertVariable = (varKey: string) => {
    setRawBody(prev => {
      const placeholder = `{{${varKey}}}`;
      return prev + (prev.endsWith('\n') ? '' : '\n') + `  "param_${varKey}": "${placeholder}"`;
    });
  };

  // Build the complete schema object for tool registration & test execution
  const constructFullSchema = () => {
    const activeParams = queryParams.filter(p => p.key.trim());
    const activeHeaders = headers.filter(h => h.key.trim());

    // Generate parameter descriptions for LLM function calling
    const properties: Record<string, any> = {};
    const required: string[] = [];

    // Helper to extract strictly {{var}} placeholders
    const extractPlaceholders = (text: string, descriptionPrefix: string) => {
      if (!text || typeof text !== 'string') return;
      const matches = [...text.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)].map(m => m[1]?.trim()).filter(Boolean);
      for (const ph of matches) {
        if (!properties[ph]) {
          const varObj = localVariables.find(v => v.key.toLowerCase() === ph.toLowerCase()) ||
                         globalVariables.find(v => v.key.toLowerCase() === ph.toLowerCase());
          properties[ph] = { 
            type: varObj?.type || 'string', 
            description: varObj?.description || `${descriptionPrefix}: {{${ph}}}` 
          };
          required.push(ph);
        }
      }
    };

    // Extract dynamic variables from URL
    extractPlaceholders(url, 'URL path parameter');

    // Extract from params
    activeParams.forEach(p => {
      extractPlaceholders(p.key, 'Query parameter');
      extractPlaceholders(p.value, 'Query parameter');
      if (p.valueType === 'argument') {
        const paramVar = (p.value && p.value.includes('{{') ? p.value.replace(/^\{\{\s*|\s*\}\}$/g, '').trim() : '') || p.key;
        if (paramVar && !properties[paramVar]) {
          properties[paramVar] = { type: 'string', description: p.description || `Query parameter: {{${paramVar}}}` };
          if (p.enabled) required.push(paramVar);
        }
      }
    });

    // Extract from headers
    activeHeaders.forEach(h => {
      extractPlaceholders(h.key, 'Header');
      extractPlaceholders(h.value, 'Header');
      if (h.valueType === 'argument') {
        const headerVar = (h.value && h.value.includes('{{') ? h.value.replace(/^\{\{\s*|\s*\}\}$/g, '').trim() : '') || h.key;
        if (headerVar && !properties[headerVar]) {
          properties[headerVar] = { type: 'string', description: h.description || `Header: {{${headerVar}}}` };
        }
      }
    });

    // Extract from auth
    if (authType === 'bearer' && bearerToken) extractPlaceholders(bearerToken, 'Auth token');
    if (authType === 'api_key') {
      extractPlaceholders(apiKeyName, 'Auth key');
      extractPlaceholders(apiKeyValue, 'Auth value');
    }
    if (authType === 'basic') {
      extractPlaceholders(basicUsername, 'Auth username');
      extractPlaceholders(basicPassword, 'Auth password');
    }

    // Extract dynamic variables from body (ONLY strictly {{var}} placeholders)
    if (bodyType === 'raw' && rawBody) {
      extractPlaceholders(rawBody, 'Request body variable');
    } else if (bodyType === 'graphql') {
      extractPlaceholders(graphqlQuery, 'GraphQL variable');
      extractPlaceholders(graphqlVariables, 'GraphQL variable');
    } else if (bodyType === 'x-www-form-urlencoded') {
      urlencodedData.forEach(u => {
        extractPlaceholders(u.key, 'Form variable');
        extractPlaceholders(u.value, 'Form variable');
      });
    }

    const apiSchema: any = {
      url: url.trim(),
      method,
      content_type: bodyType === 'x-www-form-urlencoded' 
        ? 'application/x-www-form-urlencoded' 
        : bodyType === 'raw' && rawFormat === 'json' 
        ? 'application/json' 
        : 'application/json',
      body_type: bodyType,
      raw_body: bodyType === 'raw' ? rawBody : undefined,
      graphql_query: bodyType === 'graphql' ? graphqlQuery : undefined,
      graphql_variables: bodyType === 'graphql' ? graphqlVariables : undefined,
      urlencoded_data: bodyType === 'x-www-form-urlencoded' ? urlencodedData.filter(u => u.key.trim()) : undefined,
      form_data: bodyType === 'form-data' ? formData.filter(f => f.key.trim()) : undefined,
      query_params_schema: activeParams,
      request_headers: activeHeaders,
      auth: {
        type: authType,
        token: authType === 'bearer' ? bearerToken : undefined,
        prefix: authType === 'bearer' ? bearerPrefix : undefined,
        key: authType === 'api_key' ? apiKeyName : undefined,
        value: authType === 'api_key' ? apiKeyValue : undefined,
        addTo: authType === 'api_key' ? apiKeyAddTo : undefined,
        username: authType === 'basic' ? basicUsername : undefined,
        password: authType === 'basic' ? basicPassword : undefined,
        vaultSecretId: authType === 'vault' ? selectedVaultSecretId : undefined,
      },
      settings: {
        timeout: timeoutSeconds,
        followRedirects,
        verifySsl
      },
      test_scripts: testScript
    };

    const dynPlaceholders: Record<string, any> = {};
    for (const ph of Object.keys(properties)) {
      const varObj = localVariables.find(v => v.key.toLowerCase() === ph.toLowerCase()) || 
                     globalVariables.find(v => v.key.toLowerCase() === ph.toLowerCase());
      const varType = varObj?.type || 'string';
      const isEnum = varType === 'enum';
      const options = isEnum ? (varObj?.options || []) : undefined;

      properties[ph] = {
        type: isEnum ? 'string' : (varType === 'number' || varType === 'int') ? 'number' : varType === 'boolean' ? 'boolean' : 'string',
        ...(isEnum && options && options.length > 0 ? { enum: options } : {}),
        description: varObj?.description || properties[ph]?.description || `Dynamic variable '${ph}'`
      };

      dynPlaceholders[ph] = {
        type: varType,
        ...(isEnum && options && options.length > 0 ? { options } : {}),
        value: varObj?.value || '',
        description: varObj?.description || properties[ph]?.description || `Dynamic variable '${ph}'`
      };
    }

    return {
      type: 'object',
      properties,
      required: Array.from(new Set(required)),
      dynamic_variables: {
        dynamic_variable_placeholders: dynPlaceholders
      },
      api_schema: apiSchema
    };
  };

  // Execute the request (Send)
  const handleSendRequest = async () => {
    if (!url.trim()) {
      alert('Please enter a valid request URL.');
      return;
    }

    setIsSending(true);
    setTestResponse(null);
    const startTime = Date.now();

    try {
      const fullSchema = constructFullSchema();
      // Combine global variables with local variables (local variables taking precedence for testing)
      const dynamicVariablesObj: Record<string, string> = {};
      globalVariables.forEach(gv => {
        dynamicVariablesObj[gv.key] = gv.value;
      });
      localVariables.forEach(lv => {
        dynamicVariablesObj[lv.key] = lv.value;
      });

      const payload = {
        name: toolName,
        toolSchema: fullSchema,
        vaultSecretId: authType === 'vault' ? selectedVaultSecretId : undefined,
        testBody: bodyType === 'raw' ? (() => {
          try { return JSON.parse(rawBody); } catch { return rawBody; }
        })() : undefined,
        dynamicVariables: dynamicVariablesObj,
        config: {
          type: 'custom_webhook',
          vaultSecretId: authType === 'vault' ? selectedVaultSecretId : undefined,
        }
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
      const duration = Date.now() - startTime;

      const historyItem: RequestHistoryItem = {
        id: `req-${Date.now()}`,
        timestamp: new Date(),
        method,
        url,
        status: data?.response?.status || (res.ok ? 200 : res.status),
        statusText: data?.response?.statusText || res.statusText,
        timeMs: data?.response?.timeMs || duration,
        sizeBytes: data?.response?.sizeBytes || JSON.stringify(data).length,
        response: data
      };

      setTestResponse(data);
      setHistory(prev => [historyItem, ...prev.slice(0, 19)]);
    } catch (err: any) {
      const duration = Date.now() - startTime;
      const errorResponse = {
        error: err.message || 'Request failed to execute',
        response: {
          status: 0,
          statusText: 'Network Error',
          timeMs: duration,
          data: { error: err.message }
        }
      };
      setTestResponse(errorResponse);
    } finally {
      setIsSending(false);
    }
  };

  // Save Tool
  const handleSaveTool = async () => {
    setSaveStatus('saving');
    try {
      const fullSchema = constructFullSchema();
      // Sync local dynamic variables to global dynamic variables context ONLY upon explicit save
      if (fullSchema.dynamic_variables?.dynamic_variable_placeholders) {
        for (const [k, ph] of Object.entries<any>(fullSchema.dynamic_variables.dynamic_variable_placeholders)) {
          if (k.length > 1 && !k.startsWith('_')) {
            const phType = ph?.type === 'enum' ? 'enum' : (ph?.type === 'number' || ph?.type === 'int') ? 'number' : ph?.type === 'boolean' ? 'boolean' : 'string';
            upsertVariable(k, ph?.value || '', false, ph?.description || undefined, phType as any, ph?.options);
          }
        }
      }
      await onSave({
        name: toolName.trim() || 'custom_http_tool',
        description: toolDescription.trim(),
        schema: fullSchema,
        config: {
          type: 'custom_webhook',
          vaultSecretId: authType === 'vault' ? selectedVaultSecretId : undefined,
          pinnedResponse,
        }
      });
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2500);
    } catch (e: any) {
      setSaveStatus('idle');
      alert('Failed to save tool: ' + e.message);
    }
  };

  // Generate cURL command for sharing
  const generateCurlSnippet = () => {
    let curl = `curl -X ${method} "${url}" \\\n`;
    headers.filter(h => h.enabled && h.key.trim()).forEach(h => {
      curl += `  -H "${h.key}: ${h.value}" \\\n`;
    });
    if (authType === 'bearer' && bearerToken) {
      curl += `  -H "Authorization: ${bearerPrefix} ${bearerToken}" \\\n`;
    }
    if (bodyType === 'raw' && rawBody.trim()) {
      curl += `  -d '${rawBody.replace(/'/g, `'\\''`)}'`;
    }
    return curl.trim();
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#10121A] text-zinc-200 font-sans select-none overflow-hidden">
      {/* 1. TOP HEADER (Postman Style) */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#161822] border-b border-zinc-800/80 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-xs font-bold font-mono tracking-wider">
            <Globe className="w-3.5 h-3.5" />
            <span>CUSTOM HTTP</span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={toolName}
              onChange={(e) => setToolName(e.target.value)}
              placeholder="Request Name / Tool Identifier"
              className="bg-transparent hover:bg-zinc-800/60 focus:bg-[#10121A] focus:ring-1 focus:ring-indigo-500 text-zinc-100 font-semibold text-sm px-2 py-1 rounded-md border border-transparent hover:border-zinc-700/60 focus:border-indigo-500 transition-all outline-none w-56 sm:w-72 font-sans"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCurlModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-300 bg-zinc-800/70 hover:bg-zinc-700/80 hover:text-white border border-zinc-700/60 transition-colors"
            title="Export as cURL"
          >
            <Terminal className="w-3.5 h-3.5 text-zinc-400" />
            <span>cURL</span>
          </button>

          <button
            onClick={() => setShowSchemaModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-300 bg-zinc-800/70 hover:bg-zinc-700/80 hover:text-white border border-zinc-700/60 transition-colors"
            title="Inspect Agent Tool Schema"
          >
            <FileJson className="w-3.5 h-3.5 text-emerald-400" />
            <span>Schema</span>
          </button>

          <button
            onClick={() => setActiveTab('variables')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              activeTab === 'variables'
                ? 'bg-indigo-600/30 text-indigo-200 border-indigo-500/50'
                : 'text-zinc-300 hover:text-white bg-zinc-800/70 hover:bg-zinc-700/80 border-zinc-700/60'
            }`}
            title="Manage dynamic variables ({{var}})"
          >
            <span className="text-indigo-400 font-bold font-mono">{`{{x}}`}</span>
            <span>Variables</span>
            {detectedVariables.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-indigo-500 text-white font-mono">
                {detectedVariables.length}
              </span>
            )}
          </button>

          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            Cancel
          </button>

          <button
            onClick={handleSaveTool}
            disabled={saveStatus === 'saving'}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 transition-all shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {saveStatus === 'saving' ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : saveStatus === 'saved' ? (
              <Check className="w-3.5 h-3.5 text-emerald-300" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : 'Save Tool'}</span>
          </button>

          <div className="h-4 w-[1px] bg-zinc-800 mx-1" />

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Close Editor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. MAIN REQUEST URL BAR (The Iconic Postman Bar) */}
      <div className="p-4 bg-[#141620] border-b border-zinc-800/80">
        <div className="flex items-center gap-2">
          {/* Method Selector Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMethodDropdownOpen(!methodDropdownOpen)}
              className={`flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg border font-bold text-xs font-mono tracking-wider transition-all min-w-[100px] ${
                METHOD_COLORS[method]?.bg || 'bg-zinc-800'
              } ${METHOD_COLORS[method]?.text || 'text-zinc-200'} ${
                METHOD_COLORS[method]?.border || 'border-zinc-700'
              }`}
            >
              <span>{method}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>

            {methodDropdownOpen && (
              <div className="absolute top-full left-0 mt-1 w-32 bg-[#1c1e2b] border border-zinc-700/80 rounded-xl shadow-2xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                {Object.keys(METHOD_COLORS).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMethod(m);
                      setMethodDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 text-xs font-bold font-mono hover:bg-white/5 flex items-center justify-between transition-colors ${
                      METHOD_COLORS[m].text
                    }`}
                  >
                    <span>{m}</span>
                    {method === m && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* URL Input */}
          <div className="flex-1 relative">
            <input
              type="text"
              value={url}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder="Enter URL or paste text (supports dynamic variables e.g. {{query}})"
              className="w-full pl-3.5 pr-10 py-2 bg-[#0E1017] border border-zinc-700/70 hover:border-zinc-600 focus:border-indigo-500 rounded-lg text-sm text-zinc-100 font-mono placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all"
            />
            {url.includes('{{') && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono border border-indigo-500/30">
                {'{{vars}}'}
              </span>
            )}
          </div>

          {/* Send Button (Vibrant Postman Blue) */}
          <button
            type="button"
            onClick={handleSendRequest}
            disabled={isSending || !url.trim()}
            className="flex items-center gap-2 px-6 py-2 bg-[#006CFA] hover:bg-[#005cd4] active:bg-[#0051b8] disabled:opacity-50 text-white font-bold text-sm rounded-lg shadow-lg shadow-blue-500/20 transition-all shrink-0 cursor-pointer"
          >
            {isSending ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Sending...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Send</span>
              </>
            )}
          </button>
        </div>

        {/* Detected URL Dynamic Variables Pill Chips */}
        {urlVariables.length > 0 && (
          <div className="flex items-center flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-zinc-800/60 text-xs">
            <span className="text-[11px] font-medium text-zinc-400 flex items-center gap-1">
              <span className="text-indigo-400 font-bold font-mono">{`{{x}}`}</span>
              URL Variables:
            </span>
            {urlVariables.map(vKey => {
              const matchedVar = localVariables.find(v => v.key.toLowerCase() === vKey.toLowerCase()) || 
                                 globalVariables.find(v => v.key.toLowerCase() === vKey.toLowerCase());
              const val = matchedVar?.value;
              return (
                <button
                  key={vKey}
                  type="button"
                  onClick={() => setActiveTab('variables')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 font-mono text-[11px] hover:bg-indigo-500/25 transition-colors cursor-pointer"
                  title={`Click to view/edit variable {{${vKey}}}`}
                >
                  <span className="font-semibold">{`{{${vKey}}}`}</span>
                  <span className="text-zinc-400 text-[10px]">
                    {val !== undefined && val !== '' ? `= "${val}"` : '(not set)'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. REQUEST CONFIGURATION TABS ROW */}
      <div className="flex items-center justify-between px-4 bg-[#141620] border-b border-zinc-800/80 text-xs">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1">
          {[
            { id: 'params', label: 'Params', badge: activeParamCount > 0 ? activeParamCount : null },
            { id: 'authorization', label: 'Authorization', dot: isAuthActive },
            { id: 'headers', label: 'Headers', badge: activeHeaderCount },
            { id: 'body', label: 'Body', dot: isBodyActive },
            { id: 'variables', label: 'Variables', badge: detectedVariables.length > 0 ? detectedVariables.length : null },
            { id: 'scripts', label: 'Scripts / Tests' },
            { id: 'settings', label: 'Settings' },
            { id: 'docs', label: 'Docs' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-md font-medium transition-all ${
                activeTab === tab.id
                  ? 'text-white bg-zinc-800/80 font-semibold shadow-inner'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge !== null && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold font-mono ${
                  activeTab === tab.id ? 'bg-indigo-500 text-white' : 'bg-zinc-700/80 text-zinc-300'
                }`}>
                  {tab.badge}
                </span>
              )}
              {tab.dot && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* 4. TAB CONTENT PANELS */}
      <div className="flex-1 overflow-y-auto bg-[#0E1017]">
        {/* TAB 1: PARAMS */}
        {activeTab === 'params' && (
          <div className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-xs text-zinc-400 font-medium">Query Parameters</div>
              <button
                onClick={toggleBulkParams}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-mono hover:underline"
              >
                {bulkEditParams ? 'Key-Value Edit' : 'Bulk Edit'}
              </button>
            </div>

            {bulkEditParams ? (
              <textarea
                value={bulkParamsText}
                onChange={(e) => setBulkParamsText(e.target.value)}
                placeholder="key:value&#10;//commented_out_key:value"
                rows={8}
                className="w-full p-3 bg-[#141620] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
            ) : (
              <div className="border border-zinc-800 rounded-xl overflow-hidden bg-[#141620]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-[#191B26] text-zinc-400 font-semibold">
                      <th className="py-2 px-3 w-10 text-center"></th>
                      <th className="py-2 px-3 w-1/4">Key</th>
                      <th className="py-2 px-3 w-1/3">Value</th>
                      <th className="py-2 px-3">Description</th>
                      <th className="py-2 px-3 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 font-mono">
                    {queryParams.map((param, index) => (
                      <tr key={param.id} className="hover:bg-zinc-800/30 group">
                        <td className="py-1.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => updateQueryParam(index, 'enabled', !param.enabled)}
                            className="text-zinc-500 hover:text-indigo-400"
                          >
                            {param.enabled ? (
                              <CheckSquare className="w-4 h-4 text-indigo-400" />
                            ) : (
                              <Square className="w-4 h-4 text-zinc-600" />
                            )}
                          </button>
                        </td>
                        <td className="py-1.5 px-3">
                          <div className="relative flex items-center">
                            <input
                              type="text"
                              value={param.key}
                              onChange={(e) => updateQueryParam(index, 'key', e.target.value)}
                              placeholder="Key"
                              className="w-full bg-transparent text-zinc-100 focus:outline-none focus:text-white pr-5"
                            />
                            {param.key.includes('{{') && (
                              <span className="text-[10px] text-indigo-400 font-bold font-mono" title="Contains dynamic variable">
                                {`{{}}`}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <div className="relative flex-1 flex items-center">
                              <input
                                type="text"
                                value={param.value}
                                onChange={(e) => updateQueryParam(index, 'value', e.target.value)}
                                placeholder="Value"
                                className="w-full bg-transparent text-zinc-100 focus:outline-none focus:text-white pr-5"
                              />
                              {param.value.includes('{{') && (
                                <span className="text-[10px] text-indigo-400 font-bold font-mono" title="Contains dynamic variable">
                                  {`{{}}`}
                                </span>
                              )}
                            </div>
                            {allAvailableVariables.length > 0 && (
                              <select
                                value=""
                                onChange={(e) => {
                                  if (e.target.value) {
                                    updateQueryParam(index, 'value', (param.value ? `${param.value}` : '') + `{{${e.target.value}}}`);
                                  }
                                }}
                                className="bg-zinc-800 text-[10px] text-zinc-400 rounded px-1.5 py-0.5 border border-zinc-700 outline-none hover:text-indigo-400 cursor-pointer"
                                title="Insert dynamic variable"
                              >
                                <option value="">{'{{x}}'}</option>
                                {allAvailableVariables.map(v => (
                                  <option key={v.id} value={v.key}>{`{{${v.key}}}`}</option>
                                ))}
                              </select>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            value={param.description || ''}
                            onChange={(e) => updateQueryParam(index, 'description', e.target.value)}
                            placeholder="Description (used for LLM prompt)"
                            className="w-full bg-transparent text-zinc-400 focus:text-zinc-200 focus:outline-none font-sans text-xs"
                          />
                        </td>
                        <td className="py-1.5 px-3 text-center">
                          {index < queryParams.length - 1 && (
                            <button
                              onClick={() => removeQueryParam(index)}
                              className="text-zinc-600 hover:text-rose-400 p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: AUTHORIZATION */}
        {activeTab === 'authorization' && (
          <div className="p-6 max-w-2xl space-y-6">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300">Type</label>
              <select
                value={authType}
                onChange={(e) => setAuthType(e.target.value as any)}
                className="w-full sm:w-64 px-3 py-2 bg-[#141620] border border-zinc-700/80 rounded-lg text-xs font-medium text-zinc-100 focus:border-indigo-500 focus:outline-none"
              >
                <option value="none">No Auth</option>
                <option value="bearer">Bearer Token</option>
                <option value="api_key">API Key</option>
                <option value="basic">Basic Auth</option>
                <option value="vault">Vault Credential (Encrypted)</option>
              </select>
            </div>

            {authType === 'none' && (
              <div className="p-4 rounded-xl border border-zinc-800 bg-[#141620] text-xs text-zinc-400 space-y-1">
                <p className="font-medium text-zinc-300">This request does not use any authorization.</p>
                <p>If the API requires an API key or token, select one of the options above.</p>
              </div>
            )}

            {authType === 'bearer' && (
              <div className="p-4 rounded-xl border border-zinc-800 bg-[#141620] space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Token</label>
                  <input
                    type="text"
                    value={bearerToken}
                    onChange={(e) => setBearerToken(e.target.value)}
                    placeholder="e.g. eyJhbGci... or {{github_token}}"
                    className="w-full px-3 py-2 bg-[#0E1017] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Prefix</label>
                  <input
                    type="text"
                    value={bearerPrefix}
                    onChange={(e) => setBearerPrefix(e.target.value)}
                    placeholder="Bearer"
                    className="w-40 px-3 py-1.5 bg-[#0E1017] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {authType === 'api_key' && (
              <div className="p-4 rounded-xl border border-zinc-800 bg-[#141620] space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-300">Key</label>
                    <input
                      type="text"
                      value={apiKeyName}
                      onChange={(e) => setApiKeyName(e.target.value)}
                      placeholder="X-API-Key"
                      className="w-full px-3 py-2 bg-[#0E1017] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-100 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-300">Value</label>
                    <input
                      type="text"
                      value={apiKeyValue}
                      onChange={(e) => setApiKeyValue(e.target.value)}
                      placeholder="key_value or {{api_secret}}"
                      className="w-full px-3 py-2 bg-[#0E1017] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-100 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Add to</label>
                  <div className="flex items-center gap-4 text-xs text-zinc-300">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        checked={apiKeyAddTo === 'header'}
                        onChange={() => setApiKeyAddTo('header')}
                        className="text-indigo-500 focus:ring-indigo-500"
                      />
                      <span>Header</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        checked={apiKeyAddTo === 'query'}
                        onChange={() => setApiKeyAddTo('query')}
                        className="text-indigo-500 focus:ring-indigo-500"
                      />
                      <span>Query Params</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {authType === 'basic' && (
              <div className="p-4 rounded-xl border border-zinc-800 bg-[#141620] space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Username</label>
                  <input
                    type="text"
                    value={basicUsername}
                    onChange={(e) => setBasicUsername(e.target.value)}
                    placeholder="Username"
                    className="w-full px-3 py-2 bg-[#0E1017] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={basicPassword}
                      onChange={(e) => setBasicPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full pr-10 px-3 py-2 bg-[#0E1017] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-100 focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {authType === 'vault' && (
              <div className="p-4 rounded-xl border border-zinc-800 bg-[#141620] space-y-3">
                <div className="flex items-center gap-2 text-indigo-400">
                  <Lock className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">Vault Secret Credentials</span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Select a credential securely stored in your encrypted Vault. The secret value will be resolved server-side without ever exposing it to client browsers.
                </p>
                <select
                  value={selectedVaultSecretId}
                  onChange={(e) => setSelectedVaultSecretId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0E1017] border border-zinc-700 rounded-lg text-xs font-medium text-zinc-100 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Select Vault Secret...</option>
                  {vaultSecrets.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.service} ({sec.keyPrefix})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: HEADERS */}
        {activeTab === 'headers' && (
          <div className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-xs text-zinc-400 font-medium">Headers ({activeHeaderCount})</div>
              <button
                onClick={toggleBulkHeaders}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-mono hover:underline"
              >
                {bulkEditHeaders ? 'Key-Value Edit' : 'Bulk Edit'}
              </button>
            </div>

            {bulkEditHeaders ? (
              <textarea
                value={bulkHeadersText}
                onChange={(e) => setBulkHeadersText(e.target.value)}
                placeholder="Header-Name:value&#10;//Disabled-Header:value"
                rows={8}
                className="w-full p-3 bg-[#141620] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
            ) : (
              <div className="border border-zinc-800 rounded-xl overflow-hidden bg-[#141620]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-[#191B26] text-zinc-400 font-semibold">
                      <th className="py-2 px-3 w-10 text-center"></th>
                      <th className="py-2 px-3 w-1/3">Key</th>
                      <th className="py-2 px-3 w-1/3">Value</th>
                      <th className="py-2 px-3">Description</th>
                      <th className="py-2 px-3 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 font-mono">
                    {headers.map((h, index) => (
                      <tr key={h.id} className="hover:bg-zinc-800/30 group">
                        <td className="py-1.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => updateHeader(index, 'enabled', !h.enabled)}
                            className="text-zinc-500 hover:text-indigo-400"
                          >
                            {h.enabled ? (
                              <CheckSquare className="w-4 h-4 text-indigo-400" />
                            ) : (
                              <Square className="w-4 h-4 text-zinc-600" />
                            )}
                          </button>
                        </td>
                        <td className="py-1.5 px-3">
                          <div className="relative flex items-center">
                            <input
                              type="text"
                              value={h.key}
                              onChange={(e) => updateHeader(index, 'key', e.target.value)}
                              placeholder="Header"
                              list="common-headers-list"
                              className="w-full bg-transparent text-zinc-100 focus:outline-none focus:text-white pr-5"
                            />
                            {h.key.includes('{{') && (
                              <span className="text-[10px] text-indigo-400 font-bold font-mono" title="Contains dynamic variable">
                                {`{{}}`}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <div className="relative flex-1 flex items-center">
                              <input
                                type="text"
                                value={h.value}
                                onChange={(e) => updateHeader(index, 'value', e.target.value)}
                                placeholder="Value"
                                className="w-full bg-transparent text-zinc-100 focus:outline-none focus:text-white pr-5"
                              />
                              {h.value.includes('{{') && (
                                <span className="text-[10px] text-indigo-400 font-bold font-mono" title="Contains dynamic variable">
                                  {`{{}}`}
                                </span>
                              )}
                            </div>
                            {allAvailableVariables.length > 0 && (
                              <select
                                value=""
                                onChange={(e) => {
                                  if (e.target.value) {
                                    updateHeader(index, 'value', (h.value ? `${h.value}` : '') + `{{${e.target.value}}}`);
                                  }
                                }}
                                className="bg-zinc-800 text-[10px] text-zinc-400 rounded px-1.5 py-0.5 border border-zinc-700 outline-none hover:text-indigo-400 cursor-pointer"
                                title="Insert dynamic variable"
                              >
                                <option value="">{'{{x}}'}</option>
                                {allAvailableVariables.map(v => (
                                  <option key={v.id} value={v.key}>{`{{${v.key}}}`}</option>
                                ))}
                              </select>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            value={h.description || ''}
                            onChange={(e) => updateHeader(index, 'description', e.target.value)}
                            placeholder="Description"
                            className="w-full bg-transparent text-zinc-400 focus:text-zinc-200 focus:outline-none font-sans text-xs"
                          />
                        </td>
                        <td className="py-1.5 px-3 text-center">
                          {index < headers.length - 1 && (
                            <button
                              onClick={() => removeHeader(index)}
                              className="text-zinc-600 hover:text-rose-400 p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <datalist id="common-headers-list">
              {COMMON_HEADER_SUGGESTIONS.map(sh => (
                <option key={sh} value={sh} />
              ))}
            </datalist>
          </div>
        )}

        {/* TAB 4: BODY (Exact Postman Experience) */}
        {activeTab === 'body' && (
          <div className="flex flex-col h-full">
            {/* Body Type Radios */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 border-b border-zinc-800/80 bg-[#141620] text-xs">
              <div className="flex items-center gap-4 text-zinc-300">
                {[
                  { id: 'none', label: 'none' },
                  { id: 'form-data', label: 'form-data' },
                  { id: 'x-www-form-urlencoded', label: 'x-www-form-urlencoded' },
                  { id: 'raw', label: 'raw' },
                  { id: 'binary', label: 'binary' },
                  { id: 'graphql', label: 'GraphQL' },
                ].map((bt) => (
                  <label key={bt.id} className="flex items-center gap-1.5 cursor-pointer hover:text-white transition-colors">
                    <input
                      type="radio"
                      name="bodyType"
                      checked={bodyType === bt.id}
                      onChange={() => setBodyType(bt.id as any)}
                      className="text-indigo-500 focus:ring-indigo-500 bg-zinc-800 border-zinc-700"
                    />
                    <span className={bodyType === bt.id ? 'font-bold text-white' : ''}>{bt.label}</span>
                  </label>
                ))}
              </div>

              {bodyType === 'raw' && (
                <div className="flex items-center gap-2">
                  <select
                    value={rawFormat}
                    onChange={(e) => setRawFormat(e.target.value as any)}
                    className="bg-[#0E1017] border border-zinc-700 rounded-md px-2 py-1 text-xs font-mono text-zinc-200 outline-none"
                  >
                    <option value="json">JSON</option>
                    <option value="text">Text</option>
                    <option value="javascript">JavaScript</option>
                    <option value="html">HTML</option>
                    <option value="xml">XML</option>
                  </select>

                  <button
                    onClick={handleBeautifyJson}
                    className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-medium transition-colors"
                    title="Beautify JSON"
                  >
                    Beautify
                  </button>

                  {allAvailableVariables.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handleInsertVariable(e.target.value);
                      }}
                      className="bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs text-indigo-300 font-mono outline-none hover:text-indigo-200 cursor-pointer"
                      title="Insert dynamic variable"
                    >
                      <option value="">Insert Var...</option>
                      {allAvailableVariables.map(v => (
                        <option key={v.id} value={v.key}>{`{{${v.key}}}`}</option>
                      ))}
                    </select>
                  )}

                  <button
                    onClick={() => setRawBody('{}')}
                    className="px-2 py-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-rose-400 text-xs transition-colors"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {/* Detected Body Dynamic Variables Pill Chips */}
            {bodyVariables.length > 0 && (
              <div className="flex items-center flex-wrap gap-1.5 px-4 py-2 bg-[#11131c] border-b border-zinc-800/60 text-xs shrink-0">
                <span className="text-[11px] font-medium text-zinc-400 flex items-center gap-1">
                  <span className="text-indigo-400 font-bold font-mono">{`{{x}}`}</span>
                  Body Variables:
                </span>
                {bodyVariables.map(vKey => {
                  const matchedVar = localVariables.find(v => v.key.toLowerCase() === vKey.toLowerCase()) || 
                                     globalVariables.find(v => v.key.toLowerCase() === vKey.toLowerCase());
                  const val = matchedVar?.value;
                  return (
                    <button
                      key={vKey}
                      type="button"
                      onClick={() => setActiveTab('variables')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 font-mono text-[11px] hover:bg-indigo-500/25 transition-colors cursor-pointer"
                      title={`Click to view/edit variable {{${vKey}}}`}
                    >
                      <span className="font-semibold">{`{{${vKey}}}`}</span>
                      <span className="text-zinc-400 text-[10px]">
                        {val !== undefined && val !== '' ? `= "${val}"` : '(not set)'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Body Content Area */}
            <div className="flex-1 p-4 overflow-hidden">
              {bodyType === 'none' && (
                <div className="h-48 flex items-center justify-center text-xs text-zinc-500 italic">
                  This request does not have a body
                </div>
              )}

              {bodyType === 'raw' && (
                <div className="h-full flex border border-zinc-800 rounded-xl overflow-hidden bg-[#0A0C12]">
                  {/* Line Numbers Bar */}
                  <div className="py-4 px-3 bg-[#0E1017] border-r border-zinc-800/80 text-right select-none font-mono text-xs text-zinc-600 leading-relaxed min-w-[40px]">
                    {rawBody.split('\n').map((_, i) => (
                      <div key={i}>{i + 1}</div>
                    ))}
                  </div>
                  {/* Code Editor */}
                  <textarea
                    value={rawBody}
                    onChange={(e) => setRawBody(e.target.value)}
                    spellCheck={false}
                    className="flex-1 p-4 bg-transparent text-xs font-mono text-emerald-400 focus:outline-none resize-none leading-relaxed overflow-auto selection:bg-indigo-500/30"
                  />
                </div>
              )}

              {bodyType === 'x-www-form-urlencoded' && (
                <div className="border border-zinc-800 rounded-xl overflow-hidden bg-[#141620]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-[#191B26] text-zinc-400 font-semibold">
                        <th className="py-2 px-3 w-10 text-center"></th>
                        <th className="py-2 px-3 w-1/3">Key</th>
                        <th className="py-2 px-3 w-1/2">Value</th>
                        <th className="py-2 px-3 w-10 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60 font-mono">
                      {urlencodedData.map((row, i) => (
                        <tr key={row.id} className="hover:bg-zinc-800/30">
                          <td className="py-1.5 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={row.enabled}
                              onChange={(e) => {
                                const next = [...urlencodedData];
                                next[i].enabled = e.target.checked;
                                setUrlencodedData(next);
                              }}
                              className="text-indigo-500"
                            />
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="text"
                              value={row.key}
                              onChange={(e) => {
                                const next = [...urlencodedData];
                                next[i].key = e.target.value;
                                if (i === next.length - 1 && e.target.value) {
                                  next.push({ id: `urlenc-${Date.now()}`, enabled: true, key: '', value: '' });
                                }
                                setUrlencodedData(next);
                              }}
                              placeholder="Key"
                              className="w-full bg-transparent text-zinc-100 focus:outline-none"
                            />
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="text"
                              value={row.value}
                              onChange={(e) => {
                                const next = [...urlencodedData];
                                next[i].value = e.target.value;
                                setUrlencodedData(next);
                              }}
                              placeholder="Value"
                              className="w-full bg-transparent text-zinc-100 focus:outline-none"
                            />
                          </td>
                          <td className="py-1.5 px-3 text-center">
                            {i < urlencodedData.length - 1 && (
                              <button
                                onClick={() => setUrlencodedData(urlencodedData.filter((_, idx) => idx !== i))}
                                className="text-zinc-500 hover:text-rose-400"
                              >
                                &times;
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {bodyType === 'graphql' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-full">
                  <div className="flex flex-col border border-zinc-800 rounded-xl overflow-hidden bg-[#0A0C12]">
                    <div className="px-3 py-2 bg-[#141620] border-b border-zinc-800 text-xs font-semibold text-zinc-300">
                      QUERY
                    </div>
                    <textarea
                      value={graphqlQuery}
                      onChange={(e) => setGraphqlQuery(e.target.value)}
                      className="flex-1 p-3 bg-transparent text-xs font-mono text-cyan-300 focus:outline-none resize-none"
                    />
                  </div>
                  <div className="flex flex-col border border-zinc-800 rounded-xl overflow-hidden bg-[#0A0C12]">
                    <div className="px-3 py-2 bg-[#141620] border-b border-zinc-800 text-xs font-semibold text-zinc-300">
                      GRAPHQL VARIABLES (JSON)
                    </div>
                    <textarea
                      value={graphqlVariables}
                      onChange={(e) => setGraphqlVariables(e.target.value)}
                      className="flex-1 p-3 bg-transparent text-xs font-mono text-amber-300 focus:outline-none resize-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: VARIABLES */}
        {activeTab === 'variables' && (
          <div className="p-6 space-y-5 max-w-5xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-indigo-400 font-bold font-mono text-base">{`{{x}}`}</span>
                  <h3 className="text-sm font-bold text-zinc-100">Dynamic Request Variables</h3>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-mono font-medium border border-indigo-500/30">
                    {localVariables.length} configured
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-1">
                  Place <code className="px-1.5 py-0.5 rounded bg-zinc-800 text-indigo-300 font-mono text-[11px]">{`{{variable_name}}`}</code> anywhere inside the URL, Headers, Query Parameters, or Body.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDynamicVarsModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-300 bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 transition-all cursor-pointer self-start sm:self-auto"
              >
                <span>Open Variables Popup</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick Add Row */}
            <div className="bg-[#141620] border border-zinc-800 rounded-xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider">Add Dynamic Variable</span>
                <span className="text-[11px] text-zinc-500">Local variable settings (synced to globals when you click Save Tool)</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                {/* Type selector */}
                <div className="md:col-span-2">
                  <select
                    value={newVarType}
                    onChange={(e) => setNewVarType(e.target.value as any)}
                    className="w-full px-2.5 py-2 bg-[#0A0C12] border border-zinc-700/80 rounded-lg text-xs font-semibold text-indigo-300 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="string">Type: String</option>
                    <option value="enum">Type: Enum (Choices)</option>
                    <option value="number">Type: Number</option>
                    <option value="boolean">Type: Boolean</option>
                  </select>
                </div>

                {/* Key input */}
                <div className="relative md:col-span-3">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 font-mono text-xs">{`{{`}</span>
                  <input
                    type="text"
                    value={newVarKey}
                    onChange={(e) => setNewVarKey(e.target.value.replace(/[{}]/g, '').trim())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newVarKey.trim()) {
                        upsertLocalVariable(newVarKey.trim(), newVarVal, newVarDesc.trim(), newVarType as any, newVarType === 'enum' ? newVarOptions : undefined);
                        setNewVarKey('');
                        setNewVarVal('');
                        setNewVarDesc('');
                        setNewVarOptions([]);
                      }
                    }}
                    placeholder="variable_name"
                    className="w-full pl-8 pr-8 py-2 bg-[#0A0C12] border border-zinc-700/80 rounded-lg text-xs font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 font-mono text-xs">{`}}`}</span>
                </div>

                {/* Initial value */}
                <div className="md:col-span-3">
                  <input
                    type="text"
                    value={newVarVal}
                    onChange={(e) => setNewVarVal(e.target.value)}
                    placeholder="Initial test value (optional)"
                    className="w-full px-3 py-2 bg-[#0A0C12] border border-zinc-700/80 rounded-lg text-xs font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Description */}
                <div className="md:col-span-3">
                  <input
                    type="text"
                    value={newVarDesc}
                    onChange={(e) => setNewVarDesc(e.target.value)}
                    placeholder="LLM Description (e.g. Target region)..."
                    className="w-full px-3 py-2 bg-[#0A0C12] border border-zinc-700/80 rounded-lg text-xs font-sans text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Add button */}
                <div className="md:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={!newVarKey.trim()}
                    onClick={() => {
                      if (newVarKey.trim()) {
                        upsertLocalVariable(newVarKey.trim(), newVarVal, newVarDesc.trim(), newVarType as any, newVarType === 'enum' ? newVarOptions : undefined);
                        setNewVarKey('');
                        setNewVarVal('');
                        setNewVarDesc('');
                        setNewVarOptions([]);
                      }
                    }}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Add</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Unsaved Detected Variables Bar */}
            {unsavedDetectedVariables.length > 0 && (
              <div className="bg-indigo-950/30 border border-indigo-500/30 rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-indigo-300 font-medium">Detected in request:</span>
                  {unsavedDetectedVariables.map(k => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => upsertLocalVariable(k, '')}
                      className="px-2 py-0.5 rounded-md bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-500/30 font-mono text-xs flex items-center gap-1 transition-colors cursor-pointer"
                      title={`Click to add {{${k}}} to dynamic variables`}
                    >
                      <span>+ {`{{${k}}}`}</span>
                    </button>
                  ))}
                </div>
                {unsavedDetectedVariables.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      unsavedDetectedVariables.forEach(k => upsertLocalVariable(k, ''));
                    }}
                    className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-colors shrink-0 cursor-pointer"
                  >
                    Add All ({unsavedDetectedVariables.length})
                  </button>
                )}
              </div>
            )}

            {/* Variables List - 2-Row Card Layout */}
            {localVariables.length === 0 ? (
              <div className="text-center py-10 px-4 bg-[#141620]/60 border border-zinc-800/80 rounded-xl space-y-3">
                <div className="w-10 h-10 rounded-full bg-indigo-500/10 text-indigo-400 flex items-center justify-center mx-auto text-sm font-mono font-bold">
                  {`{{}}`}
                </div>
                <div className="text-xs font-medium text-zinc-300">No dynamic variables defined yet</div>
                <p className="text-xs text-zinc-500 max-w-md mx-auto">
                  Type <span className="font-mono text-indigo-300">{`{{var}}`}</span> directly anywhere in the URL, Header, Query Param, or Body, or create one above. It will be automatically captured here!
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  {['user_id', 'status', 'category', 'limit'].map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => upsertLocalVariable(example, '', '', example === 'status' ? 'enum' : 'string', example === 'status' ? ['active', 'pending', 'archived'] : undefined)}
                      className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white font-mono text-xs border border-zinc-700 transition-colors"
                    >
                      + {`{{${example}}}`} {example === 'status' && '(enum)'}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {localVariables.map((v) => {
                  const locations = detectedVariablesMap.get(v.key) || [];
                  const isEnum = v.type === 'enum';
                  const isBool = v.type === 'boolean';
                  const isNum = v.type === 'number';
                  const currentOptions = v.options || [];

                  return (
                    <div
                      key={v.id}
                      className="bg-[#141620] border border-zinc-800 hover:border-zinc-700 rounded-xl p-4 transition-all shadow-sm space-y-3.5"
                    >
                      {/* ROW 1: Type, Variable Identifier, Test Value & Actions */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                        {/* Data Type Selector */}
                        <div className="sm:col-span-3">
                          <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1 block">
                            Data Type
                          </label>
                          <select
                            value={v.type || 'string'}
                            onChange={(e) => {
                              const newT = e.target.value as any;
                              updateLocalVariable(v.id, {
                                type: newT,
                                ...(newT === 'enum' && (!v.options || v.options.length === 0) ? { options: ['option1', 'option2'] } : {})
                              });
                            }}
                            className={`w-full px-2.5 py-1.5 bg-[#0A0C12] border rounded-lg text-xs font-semibold focus:outline-none transition-colors cursor-pointer ${
                              isEnum
                                ? 'text-indigo-300 border-indigo-500/50 bg-indigo-950/20'
                                : isBool
                                ? 'text-emerald-300 border-emerald-500/50 bg-emerald-950/20'
                                : isNum
                                ? 'text-amber-300 border-amber-500/50 bg-amber-950/20'
                                : 'text-zinc-200 border-zinc-700/80'
                            }`}
                          >
                            <option value="string">String (Text)</option>
                            <option value="enum">Enum (Choices)</option>
                            <option value="number">Number (Numeric)</option>
                            <option value="boolean">Boolean (True/False)</option>
                          </select>
                        </div>

                        {/* Variable Key Tag & Copy */}
                        <div className="sm:col-span-4">
                          <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1 block">
                            Variable Name
                          </label>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-indigo-300 bg-indigo-500/10 px-2.5 py-1 rounded-lg border border-indigo-500/30 text-xs font-mono select-all">
                              {`{{${v.key}}}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => navigator.clipboard.writeText(`{{${v.key}}}`)}
                              title="Copy {{variable}}"
                              className="text-zinc-400 hover:text-zinc-200 p-1.5 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {locations.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {locations.map((loc, li) => (
                                  <span
                                    key={li}
                                    className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-sans"
                                    title={`Detected in ${loc}`}
                                  >
                                    {loc}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[10px] text-zinc-500 italic">Not in request</span>
                            )}
                          </div>
                        </div>

                        {/* Test Value Input / Select */}
                        <div className="sm:col-span-4">
                          <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1 block flex items-center justify-between">
                            <span>Test / Default Value</span>
                            {isEnum && <span className="text-[9px] text-indigo-400">Choice Selector</span>}
                          </label>
                          {isEnum ? (
                            <select
                              value={v.value || ''}
                              onChange={(e) => updateLocalVariable(v.id, { value: e.target.value })}
                              className="w-full bg-[#0A0C12] border border-indigo-500/40 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 font-mono focus:outline-none focus:border-indigo-500 cursor-pointer shadow-2xs"
                            >
                              <option value="">-- Choose test option --</option>
                              {currentOptions.map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : isBool ? (
                            <select
                              value={v.value || 'true'}
                              onChange={(e) => updateLocalVariable(v.id, { value: e.target.value })}
                              className="w-full bg-[#0A0C12] border border-emerald-500/40 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 font-mono focus:outline-none focus:border-emerald-500 cursor-pointer shadow-2xs"
                            >
                              <option value="true">true</option>
                              <option value="false">false</option>
                            </select>
                          ) : isNum ? (
                            <input
                              type="number"
                              value={v.value || ''}
                              onChange={(e) => updateLocalVariable(v.id, { value: e.target.value })}
                              placeholder="e.g. 100"
                              className="w-full bg-[#0A0C12] border border-amber-500/40 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 font-mono focus:outline-none focus:border-amber-500 shadow-2xs"
                            />
                          ) : (
                            <input
                              type="text"
                              value={v.value || ''}
                              onChange={(e) => updateLocalVariable(v.id, { value: e.target.value })}
                              placeholder="Test value..."
                              className="w-full bg-[#0A0C12] border border-zinc-700/80 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 font-mono focus:outline-none focus:border-indigo-500 shadow-2xs"
                            />
                          )}
                        </div>

                        {/* Delete Action */}
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => removeLocalVariable(v.id)}
                            title="Delete Variable"
                            className="text-zinc-500 hover:text-rose-400 p-2 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* ROW 2: Options Editor (if enum) & Description for LLM */}
                      {isEnum ? (
                        <div className="pt-2 border-t border-zinc-800/80 grid grid-cols-1 md:grid-cols-12 gap-3.5">
                          {/* Enum Choices Editor */}
                          <div className="md:col-span-7 bg-[#0A0C12] border border-zinc-800/80 rounded-xl p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-indigo-300 flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5" />
                                Allowed Enum Choices (Options)
                              </span>
                              <span className="text-[10px] text-zinc-500 font-mono">
                                {currentOptions.length} choices defined
                              </span>
                            </div>
                            <EnumOptionsEditor
                              options={currentOptions}
                              onChange={(newOpts) => {
                                updateLocalVariable(v.id, {
                                  options: newOpts,
                                  ...(v.value && !newOpts.includes(v.value) ? { value: newOpts[0] || '' } : {})
                                });
                              }}
                              theme="dark"
                              placeholder="Type choice and press Enter or comma..."
                            />
                          </div>

                          {/* Description for LLM */}
                          <div className="md:col-span-5 bg-[#0A0C12] border border-zinc-800/80 rounded-xl p-3 flex flex-col justify-between">
                            <div>
                              <label className="text-[11px] font-bold text-zinc-300 mb-1 block">
                                LLM Parameter Instructions
                              </label>
                              <textarea
                                rows={3}
                                value={v.description || ''}
                                onChange={(e) => updateLocalVariable(v.id, { description: e.target.value })}
                                placeholder="Explain each option so the AI knows when to select which choice..."
                                className="w-full bg-[#141620] border border-zinc-700/60 rounded-lg p-2 text-xs text-zinc-200 focus:outline-none focus:border-indigo-500 transition-colors resize-none placeholder:text-zinc-600 font-sans"
                              />
                            </div>
                            <span className="text-[10px] text-zinc-500 mt-1 block">
                              Passed directly to function-calling schema.
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-zinc-800/80">
                          <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1 block">
                            Description for LLM (Function Calling Instructions)
                          </label>
                          <input
                            type="text"
                            value={v.description || ''}
                            onChange={(e) => updateLocalVariable(v.id, { description: e.target.value })}
                            placeholder="Describe what the AI model should supply (e.g. Target user ID, search keyword)..."
                            className="w-full bg-[#0A0C12] border border-zinc-700/80 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-indigo-500 transition-colors font-sans placeholder:text-zinc-600 shadow-2xs"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: SCRIPTS & TESTS */}
        {activeTab === 'scripts' && (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-zinc-200">Post-Response Tests & Assertions</h3>
                <p className="text-xs text-zinc-400">Validate HTTP status codes, payload structures, and extract response data.</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setTestScript(prev => prev + '\npm.test("Status code is 200", function () {\n    pm.response.to.have.status(200);\n});')}
                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-mono"
                >
                  + Status 200
                </button>
                <button
                  onClick={() => setTestScript(prev => prev + '\nconst json = pm.response.json();\npm.expect(json).to.be.an("object");')}
                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-mono"
                >
                  + Valid JSON
                </button>
              </div>
            </div>

            <textarea
              value={testScript}
              onChange={(e) => setTestScript(e.target.value)}
              rows={12}
              className="w-full p-4 bg-[#0A0C12] border border-zinc-800 rounded-xl text-xs font-mono text-zinc-200 focus:border-indigo-500 focus:outline-none leading-relaxed"
            />
          </div>
        )}

        {/* TAB 6: SETTINGS */}
        {activeTab === 'settings' && (
          <div className="p-6 max-w-xl space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-xl bg-[#141620] border border-zinc-800">
                <div>
                  <div className="text-xs font-semibold text-zinc-200">Request Timeout</div>
                  <div className="text-xs text-zinc-400">Maximum time to wait before aborting request.</div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="300"
                    value={timeoutSeconds}
                    onChange={(e) => setTimeoutSeconds(parseInt(e.target.value, 10) || 30)}
                    className="w-20 px-2.5 py-1.5 bg-[#0E1017] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-100 text-center focus:border-indigo-500 focus:outline-none"
                  />
                  <span className="text-xs text-zinc-400">sec</span>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 rounded-xl bg-[#141620] border border-zinc-800">
                <div>
                  <div className="text-xs font-semibold text-zinc-200">Follow HTTP Redirects</div>
                  <div className="text-xs text-zinc-400">Automatically follow HTTP 3xx redirection responses.</div>
                </div>
                <input
                  type="checkbox"
                  checked={followRedirects}
                  onChange={(e) => setFollowRedirects(e.target.checked)}
                  className="w-4 h-4 text-indigo-500 rounded bg-zinc-800 border-zinc-700"
                />
              </div>

              <div className="flex items-center justify-between p-4 rounded-xl bg-[#141620] border border-zinc-800">
                <div>
                  <div className="text-xs font-semibold text-zinc-200">SSL Certificate Verification</div>
                  <div className="text-xs text-zinc-400">Verify validity of SSL/TLS certificates.</div>
                </div>
                <input
                  type="checkbox"
                  checked={verifySsl}
                  onChange={(e) => setVerifySsl(e.target.checked)}
                  className="w-4 h-4 text-indigo-500 rounded bg-zinc-800 border-zinc-700"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: DOCS */}
        {activeTab === 'docs' && (
          <div className="p-6 max-w-2xl space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-zinc-300">Tool Name (Identifier for AI Agents)</label>
              <input
                type="text"
                value={toolName}
                onChange={(e) => setToolName(e.target.value)}
                className="w-full px-3 py-2 bg-[#141620] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-zinc-300">Description for AI Model</label>
              <p className="text-[11px] text-zinc-400">Describe what this API endpoint does and when the agent should invoke it.</p>
              <textarea
                value={toolDescription}
                onChange={(e) => setToolDescription(e.target.value)}
                rows={4}
                className="w-full p-3 bg-[#141620] border border-zinc-700 rounded-lg text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* RESIZE HANDLE BAR FOR RESPONSE PANEL */}
      <div
        onMouseDown={handleStartResizeResponse}
        onDoubleClick={() => {
          if (isResponseMinimized) {
            setIsResponseMinimized(false);
          } else {
            setResponseHeight((prev) => (prev > 360 ? 220 : 460));
          }
        }}
        className={`h-2 hover:h-2.5 w-full cursor-row-resize select-none z-20 shrink-0 flex items-center justify-center transition-all group ${
          isResizingResponse
            ? 'bg-indigo-600 shadow-md ring-1 ring-indigo-400'
            : 'bg-[#12141D] hover:bg-indigo-600/60 border-t border-b border-zinc-800 hover:border-indigo-500/70'
        }`}
        title="Drag up or down to resize response panel (Double-click to toggle height)"
      >
        <div className="w-14 h-1 rounded-full bg-zinc-600 group-hover:bg-white transition-colors flex items-center justify-center">
          <div className="w-3.5 h-0.5 rounded-full bg-zinc-400 group-hover:bg-indigo-200" />
        </div>
      </div>

      {/* 5. RESPONSE PANE (Postman Style Bottom Half) */}
      <div 
        style={{ height: isResponseMinimized ? '38px' : `${responseHeight}px` }}
        className="bg-[#12141D] flex flex-col shrink-0 overflow-hidden transition-[height] duration-75"
      >
        {/* Response Top Bar */}
        <div 
          onDoubleClick={() => {
            if (isResponseMinimized) {
              setIsResponseMinimized(false);
            } else {
              setResponseHeight((prev) => (prev > 360 ? 220 : 460));
            }
          }}
          className="flex items-center justify-between px-4 py-2 bg-[#161822] border-b border-zinc-800/80 shrink-0 select-none"
        >
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-zinc-200">Response</span>

            {/* History Dropdown */}
            {history.length > 0 && (
              <div className="relative">
                <button
                  onClick={() => setHistoryDropdownOpen(!historyDropdownOpen)}
                  className="flex items-center gap-1.5 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-300 transition-colors"
                >
                  <Clock className="w-3 h-3 text-zinc-400" />
                  <span>History ({history.length})</span>
                  <ChevronDown className="w-3 h-3" />
                </button>

                {historyDropdownOpen && (
                  <div className="absolute bottom-full left-0 mb-1 w-64 bg-[#1e202d] border border-zinc-700 rounded-xl shadow-2xl py-1 z-50 max-h-48 overflow-y-auto">
                    {history.map((hItem) => (
                      <div
                        key={hItem.id}
                        onClick={() => {
                          setTestResponse(hItem.response);
                          setHistoryDropdownOpen(false);
                        }}
                        className="px-3 py-2 hover:bg-white/5 cursor-pointer flex items-center justify-between text-xs font-mono"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span className={`font-bold ${METHOD_COLORS[hItem.method]?.text || 'text-zinc-400'}`}>
                            {hItem.method}
                          </span>
                          <span className="text-zinc-400 truncate">{hItem.url}</span>
                        </div>
                        <span className={`text-[10px] font-bold ${
                          (hItem.status || 0) < 300 ? 'text-emerald-400' : 'text-rose-400'
                        }`}>
                          {hItem.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Sub-tabs when response exists */}
            {testResponse && (
              <div className="flex items-center gap-1 pl-2 border-l border-zinc-700">
                {(['body', 'headers', 'request'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setResponseSubTab(st)}
                    className={`px-2 py-0.5 rounded text-[11px] capitalize font-medium ${
                      responseSubTab === st
                        ? 'bg-zinc-700 text-white font-semibold'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Response Metrics & Status Badges */}
          {testResponse ? (
            <div className="flex items-center gap-3">
              {/* Status Code */}
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-zinc-500 font-semibold uppercase">Status:</span>
                <span className={`px-2 py-0.5 rounded text-xs font-bold font-mono ${
                  (testResponse.response?.status || 200) >= 200 && (testResponse.response?.status || 200) < 300
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                }`}>
                  {testResponse.response?.status || 200} {testResponse.response?.statusText || 'OK'}
                </span>
              </div>

              {/* Time */}
              {testResponse.response?.timeMs !== undefined && (
                <div className="flex items-center gap-1 text-xs text-zinc-400 font-mono">
                  <span className="text-[10px] text-zinc-500 font-semibold uppercase">Time:</span>
                  <span className="text-zinc-200 font-bold">{testResponse.response.timeMs} ms</span>
                </div>
              )}

              {/* Size */}
              {testResponse.response?.sizeBytes !== undefined && (
                <div className="flex items-center gap-1 text-xs text-zinc-400 font-mono">
                  <span className="text-[10px] text-zinc-500 font-semibold uppercase">Size:</span>
                  <span className="text-zinc-200 font-bold">
                    {(testResponse.response.sizeBytes / 1024).toFixed(2)} KB
                  </span>
                </div>
              )}

              {/* Pin response button */}
              <button
                onClick={() => {
                  if (pinnedResponse) {
                    setPinnedResponse(null);
                    if (onPinResponse) onPinResponse(null);
                  } else {
                    const dataToPin = testResponse?.response?.data || testResponse?.data || testResponse;
                    setPinnedResponse(dataToPin);
                    if (onPinResponse) onPinResponse(dataToPin);
                  }
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  pinnedResponse
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
                }`}
                title="Pin response keys to use as variables in automations"
              >
                <Pin className="w-3 h-3" />
                <span>{pinnedResponse ? 'Pinned' : 'Pin'}</span>
              </button>

              {/* Copy response */}
              <button
                onClick={() => {
                  const content = JSON.stringify(
                    testResponse?.response?.data || testResponse?.data || testResponse,
                    null,
                    2
                  );
                  navigator.clipboard.writeText(content);
                  setCopySuccess(true);
                  setTimeout(() => setCopySuccess(false), 2000);
                }}
                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
                title="Copy Response JSON"
              >
                {copySuccess ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>

              {/* Height Toggle Button */}
              <button
                type="button"
                onClick={() => {
                  if (isResponseMinimized) {
                    setIsResponseMinimized(false);
                  } else if (responseHeight >= 460) {
                    setResponseHeight(240);
                  } else {
                    setResponseHeight(520);
                  }
                }}
                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
                title={responseHeight >= 460 ? "Compact response height" : "Expand response height"}
              >
                {responseHeight >= 460 ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="text-[11px] text-zinc-500 italic">No response received yet</div>
              {/* Height Toggle Button */}
              <button
                type="button"
                onClick={() => {
                  if (isResponseMinimized) {
                    setIsResponseMinimized(false);
                  } else if (responseHeight >= 460) {
                    setResponseHeight(240);
                  } else {
                    setResponseHeight(520);
                  }
                }}
                className="p-1 rounded bg-zinc-800/80 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 transition-colors"
                title={responseHeight >= 460 ? "Compact response height" : "Expand response height"}
              >
                {responseHeight >= 460 ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
        </div>

        {/* Response Body / Empty State */}
        <div className="flex-1 overflow-auto p-4">
          {!testResponse ? (
            /* Postman Exact Empty State from User's Screenshot */
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-4">
              <div className="w-12 h-12 rounded-2xl bg-zinc-800/60 border border-zinc-700/60 flex items-center justify-center text-zinc-400 shadow-inner">
                <Globe className="w-6 h-6 text-indigo-400" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h4 className="text-sm font-bold text-zinc-200">Enter the URL and click Send to get a response</h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Send rich HTTP requests to any webhook endpoint, API service, or local gateway.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-zinc-400 pt-1">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-blue-400" />
                  <span>Send + Get a response</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Inspect headers &amp; size</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-amber-400" />
                  <span>Chain into automations</span>
                </div>
              </div>
            </div>
          ) : (
            /* Response Received View */
            <div className="h-full">
              {responseSubTab === 'body' && (
                <pre className="font-mono text-xs text-emerald-300 leading-relaxed overflow-auto whitespace-pre-wrap selection:bg-indigo-500/40">
                  {JSON.stringify(testResponse?.response?.data || testResponse?.data || testResponse, null, 2)}
                </pre>
              )}

              {responseSubTab === 'headers' && (
                <div className="space-y-1.5 font-mono text-xs">
                  {testResponse?.response?.headers && Object.keys(testResponse.response.headers).length > 0 ? (
                    Object.entries(testResponse.response.headers).map(([k, v]) => (
                      <div key={k} className="flex gap-2 py-1 border-b border-zinc-800/60">
                        <span className="text-zinc-400 font-semibold w-1/3">{k}:</span>
                        <span className="text-zinc-200">{String(v)}</span>
                      </div>
                    ))
                  ) : (
                    <div className="text-zinc-500 italic">No response headers recorded.</div>
                  )}
                </div>
              )}

              {responseSubTab === 'request' && (
                <div className="space-y-3 font-mono text-xs text-zinc-300">
                  <div>
                    <span className="text-zinc-500 uppercase font-bold text-[10px] block mb-1">Resolved URL</span>
                    <div className="p-2 bg-zinc-900 rounded border border-zinc-800 text-sky-400 break-all">
                      {testResponse?.request?.url || url}
                    </div>
                  </div>
                  {testResponse?.request?.headers && (
                    <div>
                      <span className="text-zinc-500 uppercase font-bold text-[10px] block mb-1">Sent Headers</span>
                      <pre className="p-2 bg-zinc-900 rounded border border-zinc-800 text-zinc-300 overflow-auto">
                        {JSON.stringify(testResponse.request.headers, null, 2)}
                      </pre>
                    </div>
                  )}
                  {testResponse?.request?.body && (
                    <div>
                      <span className="text-zinc-500 uppercase font-bold text-[10px] block mb-1">Sent Body</span>
                      <pre className="p-2 bg-zinc-900 rounded border border-zinc-800 text-zinc-300 overflow-auto">
                        {JSON.stringify(testResponse.request.body, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MODAL: cURL Snippet */}
      {showCurlModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-[#161822] rounded-2xl border border-zinc-700 shadow-2xl max-w-xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-zinc-400" />
                <h3 className="font-bold text-sm text-zinc-100">Export as cURL Command</h3>
              </div>
              <button onClick={() => setShowCurlModal(false)} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="p-4 bg-[#0A0C12] rounded-xl border border-zinc-800 text-xs font-mono text-zinc-200 overflow-auto max-h-64 whitespace-pre-wrap">
              {generateCurlSnippet()}
            </pre>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(generateCurlSnippet());
                  setShowCurlModal(false);
                }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg"
              >
                Copy to Clipboard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Schema Inspector */}
      {showSchemaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-[#161822] rounded-2xl border border-zinc-700 shadow-2xl max-w-2xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <FileJson className="w-4 h-4 text-emerald-400" />
                <h3 className="font-bold text-sm text-zinc-100">Generated Tool Schema (for LLM Agents)</h3>
              </div>
              <button onClick={() => setShowSchemaModal(false)} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="p-4 bg-[#0A0C12] rounded-xl border border-zinc-800 text-xs font-mono text-emerald-400 overflow-auto max-h-80 whitespace-pre-wrap">
              {JSON.stringify(constructFullSchema(), null, 2)}
            </pre>
            <div className="flex justify-end">
              <button
                onClick={() => setShowSchemaModal(false)}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Variables Modal */}
      <DynamicVariablesModal
        isOpen={showDynamicVarsModal}
        onClose={() => setShowDynamicVarsModal(false)}
      />
    </div>
  );
}
