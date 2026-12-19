export interface SystemMcpToolDef {
  name: string;
  label: string;
  category: 'governance' | 'audit' | 'variables' | 'knowledge_base' | 'tools_management' | 'web_search';
  categoryLabel: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, any>;
    required?: string[];
  };
  samplePayload?: Record<string, any>;
}

export interface SystemMcpCategory {
  id: 'governance' | 'audit' | 'variables' | 'knowledge_base' | 'tools_management' | 'web_search';
  label: string;
  description: string;
  color: string;
}

export const SYSTEM_MCP_CATEGORIES: SystemMcpCategory[] = [
  {
    id: 'web_search',
    label: 'Web Search & Browsing',
    description: 'Live internet search, website extraction, and real-time URL web scrapers',
    color: 'bg-sky-500/10 text-sky-700 border-sky-200'
  },
  {
    id: 'governance',
    label: 'Governance & Approvals',
    description: 'Task review, human-in-the-loop approvals, and security rules',
    color: 'bg-amber-500/10 text-amber-700 border-amber-200'
  },
  {
    id: 'audit',
    label: 'Audit & Execution Logs',
    description: 'Security audit trail, tool execution traces, and policy actions',
    color: 'bg-emerald-500/10 text-emerald-700 border-emerald-200'
  },
  {
    id: 'variables',
    label: 'Dynamic Variables',
    description: 'Global workspace dynamic variables for parameter interpolation',
    color: 'bg-purple-500/10 text-purple-700 border-purple-200'
  },
  {
    id: 'knowledge_base',
    label: 'Knowledge Bases (RAG)',
    description: 'Vector knowledge bases, semantic documents, and RAG search',
    color: 'bg-indigo-500/10 text-indigo-700 border-indigo-200'
  },
  {
    id: 'tools_management',
    label: 'Tools & MCP Management',
    description: 'Registration and lifecycle management of tools and MCP servers',
    color: 'bg-blue-500/10 text-blue-700 border-blue-200'
  }
];

export const SYSTEM_MCP_TOOLS: SystemMcpToolDef[] = [
  // Web Search & Real-Time Browsing
  {
    name: 'search_web',
    label: 'Search Web',
    category: 'web_search',
    categoryLabel: 'Web Search & Browsing',
    description: 'Perform real-time web search for latest news, websites, documentation, and live internet queries.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The search query or keywords to look up on the web.'
        },
        num_results: {
          type: 'number',
          description: 'Number of search results to return (default: 5, max: 20).'
        }
      },
      required: ['query']
    },
    samplePayload: { query: 'latest AI models benchmarks 2026', num_results: 5 }
  },
  {
    name: 'fetch_url',
    label: 'Fetch URL Content',
    category: 'web_search',
    categoryLabel: 'Web Search & Browsing',
    description: 'Scrape and extract clean markdown/text content from any public webpage or URL endpoint.',
    inputSchema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'The full HTTP/HTTPS URL of the webpage to fetch and parse.'
        },
        raw_html: {
          type: 'boolean',
          description: 'Set to true if full HTML should be returned instead of clean parsed markdown.'
        }
      },
      required: ['url']
    },
    samplePayload: { url: 'https://news.ycombinator.com', raw_html: false }
  },
  // Governance & Security Approval Rules (Human-in-the-Loop)
  {
    name: 'list_pending_approvals',
    label: 'List Pending Approvals',
    category: 'governance',
    categoryLabel: 'Governance & Approvals',
    description: 'List all tool execution requests currently suspended in the pending queue awaiting human approval or Telegram review, with target tool names, arguments, risk level, and remaining TTL.',
    inputSchema: {
      type: 'object',
      properties: {}
    },
    samplePayload: {}
  },
  {
    name: 'approve_task',
    label: 'Approve Task',
    category: 'governance',
    categoryLabel: 'Governance & Approvals',
    description: 'Approve a suspended tool execution request by task ID. Immediately resumes the tool execution with original arguments and writes an immutable entry to the security audit trail.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { 
          type: 'string', 
          description: 'The unique pending task ID to approve (e.g. "task_a9f1b2c3").' 
        }
      },
      required: ['id']
    },
    samplePayload: { id: 'task_a9f1b2c3' }
  },
  {
    name: 'reject_task',
    label: 'Reject Task',
    category: 'governance',
    categoryLabel: 'Governance & Approvals',
    description: 'Reject a suspended tool execution request by task ID. Permanently cancels tool invocation, returning a security rejection message to the caller and logging the rejection to the audit log.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { 
          type: 'string', 
          description: 'The unique pending task ID to reject (e.g. "task_a9f1b2c3").' 
        },
        reason: { 
          type: 'string', 
          description: 'Optional human explanation explaining why this tool execution was denied.' 
        }
      },
      required: ['id']
    },
    samplePayload: {
      id: 'task_a9f1b2c3',
      reason: 'Unauthorized database drop query detected'
    }
  },
  {
    name: 'list_approval_rules',
    label: 'List Approval Rules',
    category: 'governance',
    categoryLabel: 'Governance & Approvals',
    description: 'Retrieve all security governance policies and approval rules configured in the workspace, including guarded tool patterns, condition expressions, security actions, and timeout policies.',
    inputSchema: {
      type: 'object',
      properties: {}
    },
    samplePayload: {}
  },
  {
    name: 'create_approval_rule',
    label: 'Create Approval Rule',
    category: 'governance',
    categoryLabel: 'Governance & Approvals',
    description: 'Establish a new human-in-the-loop security approval rule for agent tool invocations. Intercepts matching tool calls and enforces required approval, Telegram alerts, or blocking based on condition expressions.',
    inputSchema: {
      type: 'object',
      properties: {
        toolName: { 
          type: 'string', 
          description: 'Exact tool name pattern to guard (e.g. "sql_executor", "gmail__send_email", "github__delete_branch", "delete_tool", or "all" to guard all tools in the workspace).' 
        },
        action: { 
          type: 'string', 
          enum: ['REQUIRE_APPROVAL', 'AUTO_APPROVE', 'BLOCK', 'TELEGRAM_APPROVAL', 'CONNECT_AUTOMATION'], 
          description: 'Security policy action to execute when rule triggers: "REQUIRE_APPROVAL" suspends tool execution waiting for UI approval; "BLOCK" immediately denies execution; "AUTO_APPROVE" logs and permits execution; "TELEGRAM_APPROVAL" sends real-time interactive buttons to Telegram; "CONNECT_AUTOMATION" delegates request to an automation flow.' 
        },
        condition: { 
          type: 'string', 
          description: 'Trigger condition expression evaluated against tool arguments. Use "always" to trigger on every invocation. Examples: "always", "amount > 1000", "contains(input.query, \'DROP\')", "params.role == \'admin\'", "input.recipient.includes(\'external\')". Default: "always".' 
        },
        securityLevel: {
          type: 'string',
          enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
          description: 'Risk classification severity displayed on task alerts and audit logs (default: "HIGH").'
        },
        responseMode: {
          type: 'string',
          enum: ['ttd', 'anytime'],
          description: 'Decision wait mode: "ttd" (Time-to-Decide synchronous hold up to TTL seconds, default); "anytime" (asynchronous hold in task queue).'
        },
        ttl: {
          type: 'integer',
          description: 'Timeout in seconds to wait for a human approval decision before auto-expiring (default: 30, range: 5-3600).'
        },
        telegramPhone: { 
          type: 'string', 
          description: 'Optional Telegram username (e.g. "@devops_lead") or Telegram chat ID to receive instant mobile approval prompts with Approve/Reject buttons.' 
        },
        isActive: {
          type: 'boolean',
          description: 'Whether this security rule is immediately active and enforcing policies (default: true).'
        }
      },
      required: ['toolName', 'action']
    },
    samplePayload: {
      toolName: 'sql_executor',
      action: 'REQUIRE_APPROVAL',
      condition: 'contains(input.query, "DROP") || contains(input.query, "DELETE")',
      securityLevel: 'CRITICAL',
      ttl: 60,
      responseMode: 'ttd'
    }
  },
  {
    name: 'edit_approval_rule',
    label: 'Edit Approval Rule',
    category: 'governance',
    categoryLabel: 'Governance & Approvals',
    description: 'Update the configuration of an existing security approval rule, including guarded tool, action, condition expression, risk level, response mode, TTL timeout, Telegram recipient, or active status.',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'The unique ID of the approval rule to update (e.g. "rule_123456").'
        },
        toolName: {
          type: 'string',
          description: 'Updated tool name pattern to guard (e.g. "sql_executor", "gmail__send_email", "all").'
        },
        action: {
          type: 'string',
          enum: ['REQUIRE_APPROVAL', 'AUTO_APPROVE', 'BLOCK', 'TELEGRAM_APPROVAL', 'CONNECT_AUTOMATION'],
          description: 'Updated security action policy.'
        },
        condition: {
          type: 'string',
          description: 'Updated condition expression (e.g. "always", "amount > 5000", "contains(input.query, \'DROP\')").'
        },
        securityLevel: {
          type: 'string',
          enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
          description: 'Updated risk level classification.'
        },
        responseMode: {
          type: 'string',
          enum: ['ttd', 'anytime'],
          description: 'Updated decision wait mode ("ttd" or "anytime").'
        },
        ttl: {
          type: 'integer',
          description: 'Updated timeout seconds to wait for approval.'
        },
        telegramPhone: {
          type: 'string',
          description: 'Updated Telegram username or Chat ID.'
        },
        isActive: {
          type: 'boolean',
          description: 'Whether the rule is enabled or disabled.'
        }
      },
      required: ['id']
    },
    samplePayload: {
      id: 'rule_123456',
      action: 'REQUIRE_APPROVAL',
      securityLevel: 'CRITICAL',
      ttl: 90
    }
  },
  {
    name: 'delete_approval_rule',
    label: 'Delete Approval Rule',
    category: 'governance',
    categoryLabel: 'Governance & Approvals',
    description: 'Permanently remove a security approval rule by its unique rule ID (e.g. "rule_123456").',
    inputSchema: {
      type: 'object',
      properties: {
        id: { 
          type: 'string', 
          description: 'The unique approval rule ID to delete (e.g. "rule_123456").' 
        }
      },
      required: ['id']
    },
    samplePayload: { id: 'rule_123456' }
  },

  // Audit & Execution Logs
  {
    name: 'read_audit_logs',
    label: 'Read Audit Logs',
    category: 'audit',
    categoryLabel: 'Audit & Execution Logs',
    description: 'Query the workspace security audit trail, reviewing all agent tool invocations, user approval decisions, blocked requests, actor timestamps, and payload snapshots.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { 
          type: 'integer', 
          description: 'Maximum number of recent audit log entries to return (default: 50, max: 200).' 
        }
      }
    },
    samplePayload: { limit: 50 }
  },

  // Dynamic Variables (Global Workspace Context)
  {
    name: 'list_dynamic_variables',
    label: 'List Dynamic Variables',
    category: 'variables',
    categoryLabel: 'Dynamic Variables',
    description: 'List all global dynamic variables configured in the workspace available for runtime interpolation across tools and automations via {{vars.KEY}} bindings.',
    inputSchema: {
      type: 'object',
      properties: {}
    },
    samplePayload: {}
  },
  {
    name: 'get_dynamic_variable',
    label: 'Get Dynamic Variable',
    category: 'variables',
    categoryLabel: 'Dynamic Variables',
    description: 'Fetch the value, type, and configuration of a specific dynamic variable by its key name (e.g. "API_BASE_URL").',
    inputSchema: {
      type: 'object',
      properties: {
        key: { 
          type: 'string', 
          description: 'The dynamic variable key name (e.g. "API_BASE_URL", "DEFAULT_ORG_ID").' 
        }
      },
      required: ['key']
    },
    samplePayload: { key: 'API_BASE_URL' }
  },
  {
    name: 'set_dynamic_variable',
    label: 'Set Dynamic Variable',
    category: 'variables',
    categoryLabel: 'Dynamic Variables',
    description: 'Create or update a global dynamic variable in the workspace for parameter interpolation in automation workflows and tool payloads.',
    inputSchema: {
      type: 'object',
      properties: {
        key: { 
          type: 'string', 
          description: 'Variable identifier key name (e.g. "PROD_API_KEY", "SLACK_ALERT_CHANNEL", "CUSTOMER_REGION"). Alphanumeric with underscores recommended.' 
        },
        value: { 
          type: 'string', 
          description: 'Stringified value to store for the variable.' 
        },
        type: { 
          type: 'string', 
          enum: ['string', 'number', 'boolean', 'enum', 'json', 'secret'], 
          description: 'Data type classification of the variable value (default: "string"). Choose "enum" to restrict possible values to an explicit list of options.' 
        },
        options: {
          type: 'array',
          items: { type: 'string' },
          description: 'Allowed choice values when type is "enum" (e.g. ["urgent", "high", "normal", "low"]).'
        },
        description: {
          type: 'string',
          description: 'Semantic description explaining what this dynamic variable represents and what values or format the LLM should generate/provide.'
        }
      },
      required: ['key', 'value']
    },
    samplePayload: {
      key: 'DEFAULT_SUPPORT_TIER',
      value: 'tier_enterprise',
      type: 'enum',
      options: ['tier_starter', 'tier_pro', 'tier_enterprise'],
      description: 'The default SLA support tier assigned to new customer accounts.'
    }
  },

  // Knowledge Base (RAG Semantic Search & Vector Embeddings)
  {
    name: 'list_knowledge_bases',
    label: 'List Knowledge Bases',
    category: 'knowledge_base',
    categoryLabel: 'Knowledge Bases (RAG)',
    description: 'List all vector knowledge base collections in the workspace with their collection IDs, names, descriptions, and indexed document counts.',
    inputSchema: {
      type: 'object',
      properties: {}
    },
    samplePayload: {}
  },
  {
    name: 'create_knowledge_base',
    label: 'Create Knowledge Base',
    category: 'knowledge_base',
    categoryLabel: 'Knowledge Bases (RAG)',
    description: 'Create a new vector knowledge base collection for storing text documents and performing semantic RAG search.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { 
          type: 'string', 
          description: 'Display name of the knowledge base collection (e.g. "Customer FAQ & Policies", "Engineering Runbooks").' 
        },
        description: { 
          type: 'string', 
          description: 'Scope and description of documents stored in this knowledge base collection.' 
        }
      },
      required: ['name']
    },
    samplePayload: {
      name: 'Engineering Runbooks',
      description: 'Production infrastructure SOPs, incident recovery guides, and architecture specs'
    }
  },
  {
    name: 'delete_knowledge_base',
    label: 'Delete Knowledge Base',
    category: 'knowledge_base',
    categoryLabel: 'Knowledge Bases (RAG)',
    description: 'Permanently remove a vector knowledge base collection and all indexed documents / embeddings stored within it by ID or name.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { 
          type: 'string', 
          description: 'The unique knowledge base ID (e.g. "kb_123456") or exact collection name to delete.' 
        }
      },
      required: ['id']
    },
    samplePayload: { id: 'kb_123456' }
  },
  {
    name: 'list_kb_documents',
    label: 'List KB Documents',
    category: 'knowledge_base',
    categoryLabel: 'Knowledge Bases (RAG)',
    description: 'List document metadata and titles stored within a specific knowledge base collection by knowledge base ID or name.',
    inputSchema: {
      type: 'object',
      properties: {
        kbId: { 
          type: 'string', 
          description: 'Knowledge Base collection ID (e.g. "kb_123456") or collection name.' 
        }
      },
      required: ['kbId']
    },
    samplePayload: { kbId: 'kb_123456' }
  },
  {
    name: 'create_kb_document',
    label: 'Create KB Document',
    category: 'knowledge_base',
    categoryLabel: 'Knowledge Bases (RAG)',
    description: 'Upload and index a text document into a vector knowledge base collection. Automatically calculates 768-dimensional semantic embeddings for cosine similarity vector search.',
    inputSchema: {
      type: 'object',
      properties: {
        kbId: { 
          type: 'string', 
          description: 'Target knowledge base collection ID (e.g. "kb_123456") or collection name.' 
        },
        title: { 
          type: 'string', 
          description: 'Document title or headline (e.g. "PostgreSQL Disaster Recovery SOP").' 
        },
        content: { 
          type: 'string', 
          description: 'Full text or Markdown body of the document to index for vector similarity search.' 
        }
      },
      required: ['kbId', 'title', 'content']
    },
    samplePayload: {
      kbId: 'kb_123456',
      title: 'Database Failover Runbook',
      content: 'In the event of primary database failover, verify the read replica status and initiate promotion command...'
    }
  },
  {
    name: 'delete_kb_document',
    label: 'Delete KB Document',
    category: 'knowledge_base',
    categoryLabel: 'Knowledge Bases (RAG)',
    description: 'Permanently remove a document and its vector embedding from a knowledge base collection by document ID.',
    inputSchema: {
      type: 'object',
      properties: {
        docId: { 
          type: 'string', 
          description: 'The unique document ID to delete (e.g. "doc_123456").' 
        }
      },
      required: ['docId']
    },
    samplePayload: { docId: 'doc_123456' }
  },

  // Tools & MCP Server Management
  {
    name: 'list_tools',
    label: 'List Registered Tools',
    category: 'tools_management',
    categoryLabel: 'Tools & MCP Management',
    description: 'List all registered custom tools, HTTP endpoints, OAuth integrations (Gmail, GitHub, Slack, etc.), active actions, and their exact callable names in the workspace.',
    inputSchema: {
      type: 'object',
      properties: {}
    },
    samplePayload: {}
  },
  {
    name: 'run_tool',
    label: 'Run Registered Tool',
    category: 'tools_management',
    categoryLabel: 'Tools & MCP Management',
    description: 'Execute any registered custom tool, integration action (e.g. "gmail__send_email", "slack__send_message"), or webhook by name with arguments.',
    inputSchema: {
      type: 'object',
      properties: {
        toolName: {
          type: 'string',
          description: 'The exact registered tool name or callable action name (e.g. "gmail__send_email", "custom_webhook_tool", "query_kb_123").'
        },
        arguments: {
          type: 'object',
          description: 'Key-value input arguments required by the target tool.'
        }
      },
      required: ['toolName']
    },
    samplePayload: {
      toolName: 'gmail__send_email',
      arguments: {
        to: ['user@example.com'],
        subject: 'Weekly Status Report',
        body: 'Here is the weekly update.'
      }
    }
  },
  {
    name: 'create_tool',
    label: 'Create Custom Tool',
    category: 'tools_management',
    categoryLabel: 'Tools & MCP Management',
    description: 'Register a new custom HTTP webhook or API tool definition with JSON Schema parameters for agent invocation. Ensure you provide api_schema (url, request_headers, query_params_schema, request_body_schema) and dynamic_variables if you are creating a webhook.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { 
          type: 'string', 
          description: 'Unique tool identifier name (e.g. "custom_crm_lookup", "send_slack_alert").' 
        },
        description: { 
          type: 'string', 
          description: 'Clear description of what the tool does and when an AI agent should call it.' 
        },
        schema: { 
          type: 'object', 
          description: 'JSON Schema definition of expected input arguments (properties, types, required fields), plus optional api_schema (url, headers, query, body mapping) and dynamic_variables.' 
        },
        config: { 
          type: 'object', 
          description: 'HTTP request configuration (legacy compatibility, prefer schema.api_schema instead).',
          properties: {
            type: { 
              type: 'string', 
              enum: ['webhook', 'custom_webhook', 'mcp', 'activepieces_app'],
              description: 'Tool architecture type (default: "webhook").' 
            }
          }
        }
      },
      required: ['name']
    },
    samplePayload: {
      name: 'pokemon_webhook',
      description: 'Fetch Pokemon details from PokeAPI',
      schema: {
        type: 'object',
        required: ['pokemon_name'],
        api_schema: {
          url: 'https://pokeapi.co/api/v2/pokemon/{pokemon_name}',
          request_headers: [
            { name: 'c', value: 'sec_example123', valueType: 'vault' }
          ],
          query_params_schema: [
            { name: 'a', value: 'b', valueType: 'manual' }
          ],
          request_body_schema: [
            { name: 'e', value: 'pokemon_name', valueType: 'argument' }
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
            pokemon_name: { type: 'string_literal', value: 'pikachu' }
          }
        }
      },
      config: {
        type: 'custom_webhook'
      }
    }
  },
  {
    name: 'delete_tool',
    label: 'Delete Tool',
    category: 'tools_management',
    categoryLabel: 'Tools & MCP Management',
    description: 'Permanently remove a registered custom tool or webhook from the workspace by tool ID or name.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { 
          type: 'string', 
          description: 'The unique tool ID (e.g. "tool_123456") or tool name to delete.' 
        }
      },
      required: ['id']
    },
    samplePayload: { id: 'tool_123456' }
  },
  {
    name: 'list_mcp_servers',
    label: 'List MCP Servers',
    category: 'tools_management',
    categoryLabel: 'Tools & MCP Management',
    description: 'List all active Model Context Protocol (MCP) server endpoints in the workspace, attached tools, connection URLs (SSE & HTTP POST), deployment statuses, and agent guidance.',
    inputSchema: {
      type: 'object',
      properties: {}
    },
    samplePayload: {}
  },
  {
    name: 'create_mcp_server',
    label: 'Create MCP Server Bundle',
    category: 'tools_management',
    categoryLabel: 'Tools & MCP Management',
    description: 'Create and deploy a dedicated MCP server endpoint bundling selected tools, knowledge bases, and custom SKILL.md documentation for AI agent clients.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { 
          type: 'string', 
          description: 'MCP Server display name (e.g. "Customer Support MCP", "DevOps Production Gateway").' 
        },
        tools: { 
          type: 'array', 
          items: { type: 'string' }, 
          description: 'Array of attached tool IDs or Knowledge Base IDs (e.g. ["tool_abc123", "kb_def456"]).' 
        },
        skillDescription: { 
          type: 'string', 
          description: 'Custom Markdown documentation (SKILL.md) providing system instructions, usage rules, and step-by-step examples for AI agents connecting to this MCP server.' 
        },
        config: { 
          type: 'object',
          description: 'Server deployment configuration.',
          properties: {
            isDeployed: { type: 'boolean', description: 'Whether the server is deployed and accepting requests (default: true)' },
            systemMcpEnabled: { type: 'boolean', description: 'Whether to expose System MCP tools on this server (default: true)' },
            enabledSystemTools: { 
              type: 'array', 
              items: { type: 'string' }, 
              description: 'Specific list of System MCP tool names to expose. If empty, all system tools are enabled.' 
            }
          }
        }
      },
      required: ['name', 'tools']
    },
    samplePayload: {
      name: 'DevOps Operations MCP',
      tools: ['tool_71d102f0'],
      skillDescription: '# DevOps Operations MCP\nUse this MCP server for cloud infrastructure actions and monitoring.'
    }
  },
  {
    name: 'delete_mcp_server',
    label: 'Delete MCP Server',
    category: 'tools_management',
    categoryLabel: 'Tools & MCP Management',
    description: 'Permanently remove an MCP server endpoint from the gateway by server ID or name.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { 
          type: 'string', 
          description: 'The unique MCP Server ID (e.g. "mcp_123456") or server name to delete.' 
        }
      },
      required: ['id']
    },
    samplePayload: { id: 'mcp_123456' }
  },

  // Server Guidance & Skills (SKILL.md)
  {
    name: 'get_skill_md',
    label: 'Get Server SKILL.md Guidance',
    category: 'tools_management',
    categoryLabel: 'Tools & MCP Management',
    description: 'Returns the authoritative SKILL.md specification and user manual for this MCP server. Provides AI agents with precise schemas, enum options, variable binding syntax {{input.x}}, available tools, and workflow rules.',
    inputSchema: {
      type: 'object',
      properties: {}
    },
    samplePayload: {}
  }
];

export const SYSTEM_MCP_TOOL_NAMES = SYSTEM_MCP_TOOLS.map(t => t.name);

export const ADMIN_ONLY_SYSTEM_TOOLS = new Set([
  'approve_task',
  'reject_task',
  'create_approval_rule',
  'delete_approval_rule',
  'update_approval_rule',
  'delete_tool',
  'register_tool',
  'kill_switch',
  'toggle_kill_switch'
]);

export function getSystemToolByName(name: string): SystemMcpToolDef | undefined {
  return SYSTEM_MCP_TOOLS.find(t => t.name === name);
}

export function getSystemToolsByCategory(cat: string): SystemMcpToolDef[] {
  if (cat === 'all') return SYSTEM_MCP_TOOLS;
  return SYSTEM_MCP_TOOLS.filter(t => t.category === cat);
}
