import React, { useState, useEffect } from 'react';
import { 
  BookOpen, Copy, Terminal, Server, Send, Search, Check, Play, 
  Code, Key, ShieldCheck, Zap, RefreshCw, ChevronRight, Layers, 
  FileJson, Cpu, Lock, AlertTriangle, ExternalLink, CheckCircle2,
  SlidersHorizontal, Filter, Database, Workflow, Shield
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { SYSTEM_MCP_TOOLS, SYSTEM_MCP_CATEGORIES } from '../utils/systemMcpTools';
import { PageHeader } from '../components/layout/PageHeader';

interface Endpoint {
  id: string;
  name: string;
  category: 'Automations' | 'Tools' | 'MCP Gateway' | 'Governance & Tasks' | 'Dynamic Variables' | 'Knowledge Base' | 'Telegram';
  method: 'GET' | 'POST' | 'DELETE' | 'PUT';
  path: string;
  description: string;
  body?: string;
  params?: { name: string; type: string; required: boolean; description: string }[];
}

export function APIDocumentation() {
  const [apiKey, setApiKey] = useState('');
  const [customKeyInput, setCustomKeyInput] = useState('');
  const [apiKeysList, setApiKeysList] = useState<any[]>([]);
  
  // Endpoint & Tester State
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>('list-automations');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  
  const [pathIdInput, setPathIdInput] = useState('');
  const [endpointPath, setEndpointPath] = useState('/api/automations');
  const [method, setMethod] = useState<'GET' | 'POST' | 'DELETE' | 'PUT'>('GET');
  const [requestBody, setRequestBody] = useState('{}');
  const [codeLanguage, setCodeLanguage] = useState<'curl' | 'javascript' | 'python' | 'axios'>('curl');
  
  // Response state
  const [response, setResponse] = useState<string>('');
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [responseTime, setResponseTime] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState<{ [key: string]: boolean }>({});
  
  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const endpoints: Endpoint[] = [
    {
      id: 'list-automations',
      name: 'List All Automations',
      category: 'Automations',
      method: 'GET',
      path: '/api/automations',
      description: 'Fetch all deterministic zero-token automation workflows with steps, triggers, and execution counts.'
    },
    {
      id: 'create-automation',
      name: 'Create Automation Workflow',
      category: 'Automations',
      method: 'POST',
      path: '/api/automations',
      description: 'Create a new multi-step automation flow that executes tool pipelines deterministically without LLM tokens.',
      body: JSON.stringify({
        name: 'Auto Customer Onboarding',
        description: 'Enriches lead data and posts alert to Slack/Telegram',
        trigger: {
          type: 'manual',
          config: {}
        },
        steps: [
          {
            id: 'step_1',
            name: 'Fetch Lead Profile',
            toolName: 'query_knowledge_base',
            serverId: 'master',
            params: { query: '{{input.email}}' },
            type: 'tool'
          },
          {
            id: 'step_2',
            name: 'Format Summary',
            type: 'code',
            code: 'return { email: steps.step_1.output.email || input.email, status: "processed" };'
          }
        ],
        outputTemplate: {
          success: true,
          processedLead: '{{step_2.output}}'
        }
      }, null, 2),
      params: [
        { name: 'name', type: 'string', required: true, description: 'Automation pipeline name' },
        { name: 'steps', type: 'array', required: true, description: 'Array of pipeline steps' }
      ]
    },
    {
      id: 'get-automation',
      name: 'Get Automation Details',
      category: 'Automations',
      method: 'GET',
      path: '/api/automations/{id}',
      description: 'Retrieve full details, steps, parameter bindings, and trigger settings for an automation flow.',
      params: [{ name: 'id', type: 'string', required: true, description: 'Automation ID (e.g. auto_123)' }]
    },
    {
      id: 'edit-automation',
      name: 'Update Automation Workflow',
      category: 'Automations',
      method: 'PUT',
      path: '/api/automations/{id}',
      description: 'Update the name, description, steps, trigger, or output schema of an existing automation workflow.',
      params: [{ name: 'id', type: 'string', required: true, description: 'Automation ID' }],
      body: JSON.stringify({
        name: 'Updated Customer Onboarding Flow',
        description: 'Refined pipeline with additional verification steps'
      }, null, 2)
    },
    {
      id: 'delete-automation',
      name: 'Delete Automation',
      category: 'Automations',
      method: 'DELETE',
      path: '/api/automations/{id}',
      description: 'Permanently remove an automation flow and all its execution history records.',
      params: [{ name: 'id', type: 'string', required: true, description: 'Automation ID' }]
    },
    {
      id: 'execute-automation',
      name: 'Execute Automation (Zero Token)',
      category: 'Automations',
      method: 'POST',
      path: '/api/automations/{id}/execute',
      description: 'Deterministically execute an automation flow with input arguments. Evaluates step bindings, runs tools/code, and returns the final output.',
      params: [{ name: 'id', type: 'string', required: true, description: 'Automation ID' }],
      body: JSON.stringify({
        inputs: {
          email: 'alex@example.com',
          company: 'Acme Corp'
        }
      }, null, 2)
    },
    {
      id: 'get-automation-runs',
      name: 'Get Automation Execution Runs',
      category: 'Automations',
      method: 'GET',
      path: '/api/automations/{id}/runs',
      description: 'Fetch historical execution traces, step logs, latency, and status of past automation runs.',
      params: [{ name: 'id', type: 'string', required: true, description: 'Automation ID' }]
    },
    {
      id: 'list-dynamic-variables',
      name: 'List Dynamic Variables',
      category: 'Dynamic Variables',
      method: 'GET',
      path: '/api/variables',
      description: 'Fetch all persistent environment variables and dynamic placeholders for parameter bindings.'
    },
    {
      id: 'create-dynamic-variable',
      name: 'Set Dynamic Variable',
      category: 'Dynamic Variables',
      method: 'POST',
      path: '/api/variables',
      description: 'Create or update a dynamic variable key/value pair accessible in automation bindings and tool calls.',
      body: JSON.stringify({
        key: 'SLACK_WEBHOOK_URL',
        value: 'https://hooks.slack.com/services/T00/B00/X00',
        type: 'secret'
      }, null, 2)
    },
    {
      id: 'delete-dynamic-variable',
      name: 'Delete Dynamic Variable',
      category: 'Dynamic Variables',
      method: 'DELETE',
      path: '/api/variables/{id}',
      description: 'Remove a dynamic variable by its ID.',
      params: [{ name: 'id', type: 'string', required: true, description: 'Dynamic Variable ID' }]
    },
    {
      id: 'list-kb',
      name: 'List Knowledge Bases',
      category: 'Knowledge Base',
      method: 'GET',
      path: '/api/kb',
      description: 'Returns a list of all knowledge bases created by the authenticated user.'
    },
    {
      id: 'create-kb',
      name: 'Create Knowledge Base',
      category: 'Knowledge Base',
      method: 'POST',
      path: '/api/kb',
      description: 'Creates a new knowledge base container.',
      body: JSON.stringify({ name: 'Product Specs', description: 'Technical specifications' }, null, 2)
    },
    {
      id: 'delete-kb',
      name: 'Delete Knowledge Base',
      category: 'Knowledge Base',
      method: 'DELETE',
      path: '/api/kb/{id}',
      description: 'Permanently deletes a knowledge base and all its documents.',
      params: [{ name: 'id', type: 'string', required: true, description: 'Knowledge Base ID' }]
    },
    {
      id: 'list-kb-docs',
      name: 'List Documents in Knowledge Base',
      category: 'Knowledge Base',
      method: 'GET',
      path: '/api/kb/{id}/docs',
      description: 'Returns a list of all document metadata within a specific knowledge base (excluding content and embeddings).',
      params: [{ name: 'id', type: 'string', required: true, description: 'Knowledge Base ID' }]
    },
    {
      id: 'add-kb-doc',
      name: 'Add Document (Text)',
      category: 'Knowledge Base',
      method: 'POST',
      path: '/api/kb/{id}/docs',
      description: 'Adds a new text document to the knowledge base and generates embeddings for search.',
      params: [{ name: 'id', type: 'string', required: true, description: 'Knowledge Base ID' }],
      body: JSON.stringify({ title: 'Onboarding Guide', content: 'Welcome to the company! Here is what you need to know...' }, null, 2)
    },
    {
      id: 'add-kb-doc-upload',
      name: 'Upload Document (File)',
      category: 'Knowledge Base',
      method: 'POST',
      path: '/api/kb/{id}/docs/upload',
      description: 'Uploads a file (.txt, .md, .csv, .pdf) to extract text and add as a document to the knowledge base. Request must use multipart/form-data with a "file" field.',
      params: [{ name: 'id', type: 'string', required: true, description: 'Knowledge Base ID' }]
    },
    {
      id: 'delete-kb-doc',
      name: 'Delete Document',
      category: 'Knowledge Base',
      method: 'DELETE',
      path: '/api/kb/{id}/docs/{docId}',
      description: 'Removes a document from a knowledge base.',
      params: [
        { name: 'id', type: 'string', required: true, description: 'Knowledge Base ID' },
        { name: 'docId', type: 'string', required: true, description: 'Document ID' }
      ]
    },
    {
      id: 'list-tools',
      name: 'List All Tools',
      category: 'Tools',
      method: 'GET',
      path: '/api/tools',
      description: 'Fetch all registered custom tools, MCP inspector tools, and dynamic tools in the system.'
    },
    {
      id: 'create-tool',
      name: 'Create Custom Tool',
      category: 'Tools',
      method: 'POST',
      path: '/api/tools',
      description: 'Create a new webhook or custom tool schema for execution by agents. Use the `schema` parameter to define the tool shape, webhook mappings, and dynamic variables.',
      body: JSON.stringify({
        name: 'Pokemon Webhook Tool',
        description: 'Fetch Pokemon details from PokeAPI',
        schema: {
          type: 'object',
          required: ['pokemon_name'],
          api_schema: {
            url: 'https://pokeapi.co/api/v2/pokemon/{pokemon_name}',
            request_headers: [
              {
                name: 'c',
                value: 'sec_example123',
                valueType: 'vault'
              }
            ],
            query_params_schema: [
              {
                name: 'a',
                value: 'b',
                valueType: 'manual'
              }
            ],
            request_body_schema: [
              {
                name: 'e',
                value: 'pokemon_name',
                valueType: 'argument'
              }
            ]
          },
          properties: {
            pokemon_name: {
              type: 'string',
              description: 'The name of the Pokémon to fetch details for.'
            }
          },
          dynamic_variables: {
            dynamic_variable_placeholders: {
              pokemon_name: {
                type: 'string_literal',
                value: 'pikachu'
              }
            }
          }
        },
        config: {
          type: 'custom_webhook'
        }
      }, null, 2),
      params: [
        { name: 'name', type: 'string', required: true, description: 'Tool display name' },
        { name: 'description', type: 'string', required: false, description: 'Tool description' },
        { name: 'schema', type: 'object', required: true, description: 'JSON Schema definition including api_schema and dynamic_variables' }
      ]
    },
    {
      id: 'delete-tool',
      name: 'Delete Tool',
      category: 'Tools',
      method: 'DELETE',
      path: '/api/tools/{id}',
      description: 'Permanently remove a tool by its unique ID.',
      params: [
        { name: 'id', type: 'string', required: true, description: 'Unique identifier of the tool' }
      ]
    },
    {
      id: 'list-mcp-servers',
      name: 'List MCP Servers',
      category: 'MCP Gateway',
      method: 'GET',
      path: '/api/mcp',
      description: 'Get all configured Model Context Protocol (MCP) remote servers and SSE connections.'
    },
    {
      id: 'create-mcp-server',
      name: 'Connect MCP Server',
      category: 'MCP Gateway',
      method: 'POST',
      path: '/api/mcp',
      description: 'Register a new MCP server connection via SSE endpoint or HTTP stdio bridge.',
      body: JSON.stringify({
        name: 'Production MCP Server',
        tools: ['tool_weather_1', 'kb_docs_2'],
        config: {
          isMaster: true,
          enabledSystemTools: ['save_automation', 'run_automation', 'list_automations', 'read_audit_logs']
        }
      }, null, 2),
      params: [
        { name: 'name', type: 'string', required: true, description: 'Server name' },
        { name: 'tools', type: 'array', required: true, description: 'Array of tool / KB IDs' }
      ]
    },
    {
      id: 'delete-mcp-server',
      name: 'Disconnect MCP Server',
      category: 'MCP Gateway',
      method: 'DELETE',
      path: '/api/mcp/{id}',
      description: 'Remove an active MCP server connection from the gateway.',
      params: [
        { name: 'id', type: 'string', required: true, description: 'MCP server connection ID' }
      ]
    },
    {
      id: 'list-pending-tasks',
      name: 'List Pending Approval Tasks',
      category: 'Governance & Tasks',
      method: 'GET',
      path: '/api/tasks/pending',
      description: 'Retrieve all tasks currently awaiting human or Telegram approval.'
    },
    {
      id: 'approve-task',
      name: 'Approve Task',
      category: 'Governance & Tasks',
      method: 'POST',
      path: '/api/tasks/{id}/approve',
      description: 'Manually approve a pending tool execution task.',
      body: JSON.stringify({ notes: 'Approved via REST API' }, null, 2),
      params: [
        { name: 'id', type: 'string', required: true, description: 'Pending task ID' }
      ]
    },
    {
      id: 'reject-task',
      name: 'Reject Task',
      category: 'Governance & Tasks',
      method: 'POST',
      path: '/api/tasks/{id}/reject',
      description: 'Reject a pending tool execution task.',
      body: JSON.stringify({ reason: 'Rejected via REST API' }, null, 2),
      params: [
        { name: 'id', type: 'string', required: true, description: 'Pending task ID' }
      ]
    },
    {
      id: 'list-approval-rules',
      name: 'List Approval Rules',
      category: 'Governance & Tasks',
      method: 'GET',
      path: '/api/rules',
      description: 'Retrieve security policies, rule definitions, and action conditions.'
    },
    {
      id: 'create-approval-rule',
      name: 'Create Approval Rule',
      category: 'Governance & Tasks',
      method: 'POST',
      path: '/api/rules',
      description: 'Add a new approval rule (e.g. REQUIRE_APPROVAL, TELEGRAM_APPROVAL, BLOCK).',
      body: JSON.stringify({
        toolName: 'execute_sql',
        action: 'TELEGRAM_APPROVAL',
        telegramPhone: '@my_admin_username',
        isActive: true
      }, null, 2)
    },
    {
      id: 'audit-logs',
      name: 'Fetch Audit Logs',
      category: 'Governance & Tasks',
      method: 'GET',
      path: '/api/tasks/audit',
      description: 'Fetch security execution logs and status history.'
    },
    {
      id: 'telegram-status',
      name: 'Get Telegram Integration Status',
      category: 'Telegram',
      method: 'GET',
      path: '/api/telegram/status',
      description: 'Check active Telegram bot settings, Chat ID resolution, and unresolved rule alerts.'
    },
    {
      id: 'telegram-check-chat',
      name: 'Verify Telegram Chat ID',
      category: 'Telegram',
      method: 'POST',
      path: '/api/telegram/check-chat',
      description: 'Verify if a Telegram username or numeric Chat ID has an active conversation with the bot.',
      body: JSON.stringify({ target: '@username_or_chat_id' }, null, 2)
    }
  ];

  useEffect(() => {
    fetch('/api/keys', {
      headers: {
        
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
      }
    })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          const externalKeys = data.filter((k: any) => k.name !== 'Internal System Key');
          setApiKeysList(externalKeys);
          if (externalKeys.length > 0 && !apiKey) {
            setApiKey(externalKeys[0].keyHash);
          }
        }
      })
      .catch(err => console.error("Failed to fetch keys:", err));
  }, []);

  const selectEndpoint = (ep: Endpoint) => {
    setSelectedEndpointId(ep.id);
    setEndpointPath(ep.path);
    setMethod(ep.method);
    setRequestBody(ep.body || '{}');
    setResponse('');
    setResponseStatus(null);
    setResponseTime(null);
    if (ep.path.includes('{id}') && !pathIdInput) {
      setPathIdInput('task_123');
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied({ ...copied, [id]: true });
    setTimeout(() => setCopied({ ...copied, [id]: false }), 2000);
  };

  const currentEndpoint = endpoints.find(e => e.id === selectedEndpointId) || endpoints[0];
  const effectiveApiKey = apiKey || customKeyInput || 'YOUR_API_KEY';

  // Construct computed path with ID filled in
  const computedPath = endpointPath.includes('{id}') 
    ? endpointPath.replace('{id}', pathIdInput || '123') 
    : endpointPath;
  const computedUrl = `${appUrl}${computedPath}`;

  const testApi = async () => {
    setLoading(true);
    setResponse('');
    setResponseStatus(null);
    setResponseTime(null);
    const startTime = Date.now();

    try {
      const options: RequestInit = {
        method,
        headers: {
          'Authorization': `Bearer ${effectiveApiKey}`,
          'Content-Type': 'application/json',
          
        }
      };
      if (method !== 'GET' && requestBody) {
        options.body = requestBody;
      }

      const res = await fetch(computedUrl, options);
      const duration = Date.now() - startTime;
      setResponseTime(duration);
      setResponseStatus(res.status);

      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const data = await res.json();
        setResponse(JSON.stringify(data, null, 2));
      } else {
        const text = await res.text();
        setResponse(text);
      }
    } catch (err: any) {
      setResponseTime(Date.now() - startTime);
      setResponseStatus(500);
      setResponse(JSON.stringify({ error: err.message }, null, 2));
    } finally {
      setLoading(false);
    }
  };

  // Generate code snippet based on active language tab
  const getCodeSnippet = () => {
    const authHeader = `Authorization: Bearer ${effectiveApiKey}`;
    
    if (codeLanguage === 'curl') {
      return `curl -X ${method} "${computedUrl}" \\
  -H "${authHeader}" \\
  -H "Content-Type: application/json"${method !== 'GET' && requestBody !== '{}' ? ` \\\n  -d '${requestBody.replace(/'/g, "\\'")}'` : ''}`;
    }

    if (codeLanguage === 'javascript') {
      return `const response = await fetch('${computedUrl}', {
  method: '${method}',
  headers: {
    'Authorization': 'Bearer ${effectiveApiKey}',
    'Content-Type': 'application/json'
  }${method !== 'GET' && requestBody !== '{}' ? `,\n  body: JSON.stringify(${requestBody})` : ''}
});
const data = await response.json();
console.log(data);`;
    }

    if (codeLanguage === 'python') {
      return `import requests

headers = {
    'Authorization': 'Bearer ${effectiveApiKey}',
    'Content-Type': 'application/json'
}
${method !== 'GET' && requestBody !== '{}' ? `payload = ${requestBody}\nresponse = requests.${method.toLowerCase()}('${computedUrl}', headers=headers, json=payload)` : `response = requests.${method.toLowerCase()}('${computedUrl}', headers=headers)`}
print(response.json())`;
    }

    if (codeLanguage === 'axios') {
      return `const axios = require('axios');

const response = await axios({
  method: '${method.toLowerCase()}',
  url: '${computedUrl}',
  headers: {
    'Authorization': 'Bearer ${effectiveApiKey}',
    'Content-Type': 'application/json'
  }${method !== 'GET' && requestBody !== '{}' ? `,\n  data: ${requestBody}` : ''}
});
console.log(response.data);`;
    }

    return '';
  };

  // Filter endpoints
  const categories = ['All', 'Automations', 'Tools', 'MCP Gateway', 'Governance & Tasks', 'Dynamic Variables', 'Knowledge Base', 'Telegram'];
  const filteredEndpoints = endpoints.filter(ep => {
    const matchesCategory = activeCategory === 'All' || ep.category === activeCategory;
    const matchesSearch = ep.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          ep.path.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          ep.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const getMethodBadge = (m: string) => {
    switch (m) {
      case 'GET':
        return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'POST':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'DELETE':
        return 'bg-rose-100 text-rose-700 border-rose-200';
      case 'PUT':
        return 'bg-amber-100 text-amber-700 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="w-full space-y-6 pb-20">
      {/* Page Header */}
      <PageHeader
        title="API Documentation"
        description="Execute tools, automations, and manage configurations via REST endpoints and Model Context Protocol bridges."
        badge={`${endpoints.length} Endpoints`}
        actions={
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 p-1.5 rounded-lg shadow-2xs">
            <Key className="w-4 h-4 text-slate-400 shrink-0 ml-1.5" />
            <div className="flex items-center gap-2">
              {apiKeysList.length > 0 ? (
                <select 
                  value={apiKey} 
                  onChange={(e) => setApiKey(e.target.value)}
                  className="bg-transparent font-mono text-xs font-medium text-slate-700 focus:outline-none cursor-pointer pr-2"
                >
                  {apiKeysList.map(k => (
                    <option key={k.id} value={k.keyHash}>
                      {k.name || 'Key'} ({k.keyHash.substring(0, 12)}...)
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="password"
                  placeholder="Enter API Key..."
                  value={customKeyInput}
                  onChange={(e) => setCustomKeyInput(e.target.value)}
                  className="bg-transparent font-mono text-xs text-slate-700 focus:outline-none w-48"
                />
              )}
            </div>
          </div>
        }
      />

      {/* Two-Column Layout Container */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* LEFT COLUMN: Endpoints Navigation & Documentation (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Controls: Search & Category Filter */}
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search endpoints by name, path, or keyword..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all shadow-xs"
              />
            </div>

            {/* Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all ${
                    activeCategory === cat 
                      ? 'bg-slate-900 text-white shadow-xs' 
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Endpoints List */}
          <div className="space-y-4">
            {filteredEndpoints.length === 0 ? (
              <div className="p-8 text-center bg-white border border-slate-200 rounded-xl text-slate-500 text-sm">
                No matching endpoints found for "{searchQuery}".
              </div>
            ) : (
              filteredEndpoints.map(ep => {
                const isSelected = selectedEndpointId === ep.id;
                return (
                  <div 
                    key={ep.id}
                    onClick={() => selectEndpoint(ep)}
                    className={`bg-white border rounded-xl p-5 transition-all cursor-pointer shadow-xs hover:shadow-md ${
                      isSelected 
                        ? 'border-purple-500 ring-2 ring-purple-500/10' 
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded border uppercase tracking-wide ${getMethodBadge(ep.method)}`}>
                          {ep.method}
                        </span>
                        <code className="text-sm font-semibold font-mono text-slate-900">
                          {ep.path}
                        </code>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          selectEndpoint(ep);
                        }}
                        className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors ${
                          isSelected 
                            ? 'bg-purple-600 text-white shadow-xs' 
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Test in Console</span>
                      </button>
                    </div>

                    <h3 className="font-semibold text-slate-800 text-base mt-2.5">{ep.name}</h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{ep.description}</p>

                    {/* Path Parameters or Body Summary */}
                    {ep.params && ep.params.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-100">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">Parameters</span>
                        <div className="space-y-1">
                          {ep.params.map(p => (
                            <div key={p.name} className="text-xs flex items-center gap-2 font-mono">
                              <span className="font-semibold text-slate-700">{p.name}</span>
                              <span className="text-slate-400 text-[11px] font-sans">({p.type}{p.required ? ', required' : ''})</span>
                              <span className="text-slate-500 font-sans text-[11px]">— {p.description}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Interactive API Console & Code Playground (5 cols, STICKY) */}
        <div className="lg:col-span-5 sticky top-6 space-y-6">
          <Card className="border-slate-200 shadow-md bg-white overflow-hidden">
            <CardHeader className="bg-slate-900 text-white p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-purple-400" />
                  <CardTitle className="text-base font-bold text-white">API Test Console</CardTitle>
                </div>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getMethodBadge(method)}`}>
                  {method}
                </span>
              </div>
            </CardHeader>

            <CardContent className="p-4 space-y-4">
              
              {/* Selected Endpoint Info */}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Target Endpoint</span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={computedPath}
                    className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded p-2 text-slate-800 font-semibold"
                  />
                </div>
              </div>

              {/* Path ID Input if endpoint requires path variable */}
              {endpointPath.includes('{id}') && (
                <div className="bg-purple-50 border border-purple-200 p-3 rounded-lg space-y-1">
                  <label className="text-xs font-semibold text-purple-900 block">Path Variable: {"{id}"}</label>
                  <input
                    type="text"
                    value={pathIdInput}
                    onChange={(e) => setPathIdInput(e.target.value)}
                    placeholder="Enter resource ID..."
                    className="w-full p-1.5 text-xs bg-white border border-purple-200 rounded font-mono text-purple-950 focus:outline-none focus:ring-2 focus:ring-purple-400"
                  />
                </div>
              )}

              {/* Request Body (JSON) if method !== GET */}
              {method !== 'GET' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Request Body (JSON)</span>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const formatted = JSON.stringify(JSON.parse(requestBody), null, 2);
                          setRequestBody(formatted);
                        } catch (e) {}
                      }}
                      className="text-[11px] text-purple-600 hover:text-purple-800 font-medium"
                    >
                      Prettify JSON
                    </button>
                  </div>
                  <textarea
                    rows={5}
                    value={requestBody}
                    onChange={(e) => setRequestBody(e.target.value)}
                    className="w-full p-2.5 font-mono text-xs bg-slate-900 text-purple-200 rounded-lg border border-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                  />
                </div>
              )}

              {/* Action Button */}
              <Button
                onClick={testApi}
                disabled={loading}
                className="w-full bg-purple-600 hover:bg-purple-700 text-white font-semibold gap-2 py-2.5 shadow-sm transition-all"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Executing Request...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Send Live Request</span>
                  </>
                )}
              </Button>

              {/* Code Generator Snippets */}
              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Generated Code</span>
                  <div className="flex items-center gap-1">
                    {(['curl', 'javascript', 'python', 'axios'] as const).map(lang => (
                      <button
                        key={lang}
                        onClick={() => setCodeLanguage(lang)}
                        className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase transition-colors ${
                          codeLanguage === lang 
                            ? 'bg-slate-800 text-white' 
                            : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        {lang === 'javascript' ? 'fetch' : lang}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-900 text-slate-100 p-3 rounded-lg font-mono text-xs relative overflow-x-auto group">
                  <pre className="pr-8 whitespace-pre-wrap break-all leading-relaxed">{getCodeSnippet()}</pre>
                  <button
                    onClick={() => copyToClipboard(getCodeSnippet(), 'code-snippet')}
                    className="absolute top-2 right-2 p-1 text-slate-400 hover:text-white bg-slate-800 rounded transition-colors"
                    title="Copy code snippet"
                  >
                    {copied['code-snippet'] ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Live Response Viewer */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Response</span>
                  {responseStatus !== null && (
                    <div className="flex items-center gap-2 text-xs font-mono font-bold">
                      <span className={`px-2 py-0.5 rounded border ${
                        responseStatus >= 200 && responseStatus < 300 
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200' 
                          : 'bg-rose-100 text-rose-800 border-rose-200'
                      }`}>
                        {responseStatus} {responseStatus === 200 ? 'OK' : ''}
                      </span>
                      {responseTime !== null && (
                        <span className="text-slate-400 text-[11px]">{responseTime} ms</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="bg-slate-950 text-emerald-400 p-3.5 rounded-lg font-mono text-xs overflow-auto max-h-64 relative border border-slate-900">
                  {response ? (
                    <>
                      <pre className="whitespace-pre-wrap break-all">{response}</pre>
                      <button
                        onClick={() => copyToClipboard(response, 'api-response')}
                        className="absolute top-2 right-2 p-1 text-slate-400 hover:text-white bg-slate-900 rounded transition-colors"
                        title="Copy response JSON"
                      >
                        {copied['api-response'] ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </>
                  ) : (
                    <span className="text-slate-500 italic">Click 'Send Live Request' above to test endpoint execution.</span>
                  )}
                </div>
              </div>

            </CardContent>
          </Card>
        </div>

      </div>

      {/* SYSTEM MCP & MASTER GATEWAY TOOLS REFERENCE */}
      <div className="pt-8 border-t border-slate-200">
        <div className="bg-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-xl relative overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-500/20 rounded-xl text-indigo-400">
                  <Server className="w-5 h-5" />
                </div>
                <h2 className="text-xl font-bold text-white tracking-tight">System MCP Catalog</h2>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="bg-slate-800 px-3.5 py-2 rounded-xl text-xs font-mono text-slate-300">
                POST /api/mcp/master/http
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SYSTEM_MCP_CATEGORIES.map(category => {
              const catTools = SYSTEM_MCP_TOOLS.filter(t => t.category === category.id);
              if (catTools.length === 0) return null;

              return (
                <div key={category.id} className="bg-slate-800/60 border border-slate-700/70 rounded-2xl p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-700/50">
                      <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider">{category.label}</span>
                      <span className="text-[10px] font-mono font-bold bg-slate-900/60 text-slate-400 px-2 py-0.5 rounded-md">
                        {catTools.length} tools
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {catTools.map(tool => (
                        <div key={tool.name} className="p-2.5 bg-slate-900/70 rounded-xl border border-slate-800 hover:border-slate-700 transition-colors">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-xs text-white">{tool.name}</span>
                            <span className="text-[10px] font-mono text-indigo-400 bg-indigo-950/60 px-1.5 py-0.5 rounded border border-indigo-800/40">
                              MCP Tool
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-1 leading-relaxed line-clamp-2">
                            {tool.description}
                          </p>
                          {tool.inputSchema?.required && tool.inputSchema.required.length > 0 && (
                            <div className="mt-2 text-[10px] font-mono text-slate-400 flex items-center gap-1">
                              <span className="text-slate-500">Required:</span>
                              <span className="text-indigo-300">{tool.inputSchema.required.join(', ')}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
