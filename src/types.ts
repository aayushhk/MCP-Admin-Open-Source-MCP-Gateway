export type TaskStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'EXECUTED' | 'FAILED';

export interface PendingTask {
  id: string;
  agentName: string;
  toolName: string;
  payload: any;
  timestamp: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  status: TaskStatus;
}

export interface AuditLogEntry {
  id: string;
  taskId: string;
  agentName: string;
  toolName: string;
  action: 'APPROVED' | 'REJECTED' | 'AUTO_APPROVED' | 'AUTO_REJECTED' | 'EXECUTED' | 'MCP_TOOL_CALL' | 'MCP_POST_CALL' | string;
  actor: string;
  timestamp: string;
  payload: any;
  status?: string;
  serverId?: string;
  responsePayload?: any;
}

export interface VaultSecret {
  id: string;
  service: string;
  keyPrefix: string;
  addedAt: string;
  status: 'ACTIVE' | 'REVOKED';
  blockedApiKeys?: string[];
  isExpired?: boolean;
  tokenStatus?: 'ACTIVE' | 'EXPIRED' | 'REVOKED' | string;
  secretValue?: string;
  hasRefreshToken?: boolean;
  autoRefreshes?: boolean;
  email?: string;
  expiresAt?: number;
  testStatus?: 'valid' | 'expired' | 'invalid' | 'refreshed' | 'testing';
  testMessage?: string;
  lastTestedAt?: string;
  isGoogle?: boolean;
  isOrgLinked?: boolean;
  orgName?: string;
  orgSecretId?: string;
}

export interface ApprovalRule {
  id: string;
  toolName: string;
  condition: string;
  action: 'REQUIRE_APPROVAL' | 'AUTO_APPROVE' | 'BLOCK' | 'TELEGRAM_APPROVAL' | string;
  telegramPhone?: string;
  isActive: boolean;
  responseMode?: 'ttd' | 'anytime' | string;
  ttl?: number;
  securityLevel?: string;
}

export interface Admin {
  id: string;
  username: string;
  createdAt: string;
}

export interface CustomIntegration {
  id: string;
  name: string;
  description: string;
  category: string;
  type: string;
  mcpConfig?: any;
  defaultSchema?: any;
  createdAt?: string;
}

export type AutomationTriggerType = 'manual' | 'webhook' | 'schedule' | 'app_event' | 'approval';

export interface AutomationTrigger {
  type: AutomationTriggerType;
  config?: {
    cron?: string;
    scheduleDescription?: string;
    webhookPath?: string;
    webhookSecret?: string;
    inputSchema?: Record<string, { type: string; description?: string; default?: any; required?: boolean }>;
    // App Trigger specific properties
    app?: string;
    appName?: string;
    appIcon?: string;
    triggerName?: string;
    triggerDisplayName?: string;
    triggerDescription?: string;
    triggerType?: 'WEBHOOK' | 'APP_WEBHOOK' | 'POLLING';
    pollingInterval?: string;
    props?: Record<string, any>;
    samplePayload?: Record<string, any>;
    // Approval Rule Trigger properties
    approvalRuleId?: string;
    approvalRuleName?: string;
    toolName?: string;
    securityLevel?: string;
    action?: string;
    condition?: string;
    ruleParams?: string[];
  };
}

export type ConditionOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'greater_than'
  | 'greater_than_or_equal'
  | 'less_than'
  | 'less_than_or_equal'
  | 'is_empty'
  | 'is_not_empty'
  | 'is_true'
  | 'is_false'
  | 'is_null'
  | 'is_not_null'
  | 'matches_regex'
  | 'array_contains'
  | 'array_is_empty'
  | 'array_length_equals'
  | 'array_length_greater_than';

export interface VisualConditionRule {
  id: string;
  field: string;
  operator: ConditionOperator;
  value?: any;
  valueType?: 'string' | 'number' | 'boolean' | 'variable';
}

export interface SwitchCase {
  id: string;
  label?: string;
  value: any;
  operator?: ConditionOperator;
  action?: 'continue' | 'skip' | 'stop' | 'jump';
  targetStepId?: string;
}

export interface VisualConditionConfig {
  mode: 'if_else' | 'switch' | 'expression';
  combinator: 'and' | 'or';
  rules: VisualConditionRule[];
  thenAction?: 'continue' | 'skip' | 'stop' | 'jump';
  elseAction?: 'continue' | 'skip' | 'stop' | 'jump';
  thenTargetStepId?: string;
  elseTargetStepId?: string;
  switchField?: string;
  cases?: SwitchCase[];
  defaultAction?: 'continue' | 'skip' | 'stop' | 'jump';
  defaultTargetStepId?: string;
}

export type TransformCategory = 'text' | 'json' | 'array' | 'math' | 'date' | 'image' | 'code';

export interface VisualTransformConfig {
  mode: 'visual' | 'code';
  category: TransformCategory;
  operation: string;
  params: Record<string, any>;
}

export interface AutomationStep {
  id: string;
  name: string;
  type: 'tool' | 'code' | 'transform' | 'condition' | 'ai';
  serverId?: string;
  toolName?: string;
  params?: Record<string, any>;
  paramModes?: Record<string, 'predefined' | 'ai' | 'human' | 'dynamic'>;
  paramPrompts?: Record<string, string>;
  paramCredentials?: Record<string, string>;
  paramModels?: Record<string, string>;
  paramProviders?: Record<string, string>;
  code?: string;
  condition?: string;
  conditionConfig?: VisualConditionConfig;
  transformConfig?: VisualTransformConfig;
  onError?: 'stop' | 'continue' | 'fallback';
  notes?: string;
}

export interface PendingHumanInputField {
  name: string;
  key?: string;
  label: string;
  type: string;
  prompt?: string;
  description?: string;
  required: boolean;
  defaultValue?: any;
  placeholder?: string;
  enumOptions?: string[];
}

export interface PendingHumanInput {
  id: string;
  automationId?: string;
  automationName?: string;
  stepId: string;
  stepName: string;
  agentName?: string;
  toolName?: string;
  fields: PendingHumanInputField[];
  providedValues?: Record<string, any>;
  status: 'PENDING' | 'RESOLVED' | 'TIMED_OUT' | 'CANCELLED' | 'REJECTED' | 'EXPIRED';
  timestamp?: string;
  createdAt?: string;
  resolvedAt?: string;
  ttlSeconds?: number;
  remainingSeconds?: number;
  userId?: string;
}

export interface Automation {
  id: string;
  userId: string;
  name: string;
  description?: string;
  trigger: AutomationTrigger;
  steps: AutomationStep[];
  outputTemplate?: any;
  status: 'active' | 'draft' | 'paused';
  executionCount: number;
  lastRunAt?: string | Date;
  lastRunStatus?: 'SUCCESS' | 'FAILED' | 'SKIPPED' | 'success' | 'failed' | 'skipped' | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface StepRunResult {
  stepId: string;
  stepName: string;
  toolName?: string;
  type: string;
  inputs?: any;
  output?: any;
  status: 'SUCCESS' | 'FAILED' | 'SKIPPED';
  durationMs: number;
  error?: string;
}

export interface AutomationRun {
  id: string;
  automationId: string;
  userId: string;
  status: 'RUNNING' | 'SUCCESS' | 'FAILED';
  triggerType: 'manual' | 'webhook' | 'mcp_tool' | 'schedule' | 'test' | 'api';
  inputPayload?: any;
  outputPayload?: any;
  stepResults?: StepRunResult[];
  durationMs?: number;
  errorMessage?: string;
  startedAt: string;
  completedAt?: string;
}

export interface UserAnalyticsRecord {
  userId: string;
  email: string;
  githubUsername: string | null;
  isEmailVerified: boolean;
  tier: 'FREE' | 'PAID' | 'ADMIN';
  isAdmin: boolean;
  joiningDate: string;
  toolsCount: number;
  serversCount: number;
  totalExecutions: number;
  successfulExecutions: number;
  failedExecutions: number;
  successRate: number;
  kbDocsCount: number;
  kbStorageBytes: number;
  connectorsCount: number;
  automationsCount: number;
  firstExecutionAt: string | null;
  lastActiveAt: string;
  connectedWithin24h: boolean;
  timeToConnectHours: number | null;
  detectedClients: string[];
  hasProFeatureEngagement: boolean;
}

export interface AnalyticsKPIs {
  signupToConnect: {
    rate: number;
    connectedCount: number;
    totalSignups: number;
    avgHoursToFirstConnect: number;
    clientBreakdown: Record<string, number>;
  };
  proFeatureEngagement: {
    rate: number;
    engagedCount: number;
    totalTrialUsers: number;
    connectorEngagedCount: number;
    kbEngagedCount: number;
    automationEngagedCount: number;
    connectorRate: number;
    kbRate: number;
    automationRate: number;
  };
  trialToPaidConversion: {
    rate: number;
    paidCount: number;
    totalTrialUsers: number;
    targetMin: number;
    targetMax: number;
    benchmarkStatus: 'BELOW_TARGET' | 'ON_TARGET' | 'ABOVE_TARGET' | string;
    benchmarkDescription: string;
  };
}

export interface AdminAnalyticsData {
  overview: {
    totalUsers: number;
    totalTrialUsers: number;
    freeUsers: number;
    paidUsers: number;
    adminUsers: number;
    totalTools: number;
    totalServers: number;
    totalExecutions: number;
    totalSuccessfulExecutions: number;
    totalFailedExecutions: number;
    globalSuccessRate: number;
    totalKbDocs: number;
    totalKbStorageBytes: number;
    totalAutomations: number;
    totalAutomationRuns: number;
    totalVaultSecrets: number;
  };
  kpis: AnalyticsKPIs;
  users: UserAnalyticsRecord[];
  charts: {
    dailyTimeline: Array<{
      date: string;
      fullDate: string;
      signups: number;
      connectedIn24h: number;
      executions: number;
      successRate: number;
    }>;
    featureAdoption: {
      toolsUsers: number;
      serversUsers: number;
      kbDocsUsers: number;
      vaultUsers: number;
      automationsUsers: number;
    };
    clientDistribution: Array<{
      name: string;
      count: number;
      percentage: number;
    }>;
  };
}

export interface LifetimeToolRecord {
  toolName: string;
  totalCalls: number;
  successCalls: number;
  failedCalls: number;
  blockedCalls: number;
  successRate: number;
  avgDurationMs: number;
  minDurationMs: number;
  maxDurationMs: number;
  firstUsedAt: string;
  lastUsedAt: string;
  lastStatus?: string;
  dailyMetrics?: Record<string, { calls: number; success: number; failed: number; durationMs: number }>;
  hourlyDistribution?: Record<string, number>;
}

export interface LifetimeAnalyticsSummary {
  lifetimeCalls: number;
  lifetimeSuccess: number;
  lifetimeFailed: number;
  lifetimeBlocked: number;
  successRate: number;
  errorRate: number;
  avgDurationMs: number;
  totalRegisteredTools: number;
  uniqueToolsUsed: number;
  firstActivityAt: string | null;
  lastActivityAt: string | null;
}

export interface LifetimeAnalyticsData {
  scope: 'user' | 'all';
  isAdmin: boolean;
  summary: LifetimeAnalyticsSummary;
  tools: LifetimeToolRecord[];
  timeline: Array<{
    date: string;
    calls: number;
    success: number;
    failed: number;
    avgDuration: number;
  }>;
  hourlyDistribution: Array<{
    hour: string;
    calls: number;
  }>;
  storageInfo: {
    source: string;
    persistent: boolean;
    notice: string;
  };
}

export type AgentTriggerType = 'chat' | 'mcp_server';

export interface AgentChatWidgetConfig {
  widgetTitle?: string;
  widgetSubtitle?: string;
  primaryColor?: string;
  accentColor?: string;
  avatarUrl?: string;
  placeholderText?: string;
  starterMessages?: string[];
  allowedOrigins?: string[];
  showToolBadges?: boolean;
  greetingMessage?: string;
  position?: 'bottom-right' | 'bottom-left' | 'inline';
  theme?: 'light' | 'dark' | 'auto';
  feedbackEnabled?: boolean;
  isPublic?: boolean;
}

export interface AgentMcpTriggerConfig {
  targetMcpServerId?: string;
  targetMcpServerName?: string;
  toolName?: string;
  toolDescription?: string;
  autoExpose?: boolean;
}

export interface AgentModelConfig {
  provider: 'gemini' | 'openai' | 'anthropic' | 'groq' | 'ollama';
  modelName: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  vaultSecretId?: string;
}

export interface AgentMemoryConfig {
  type: 'window_buffer' | 'conversation_summary' | 'in_memory' | 'none';
  maxTurns?: number;
}

export interface AgentToolSubOperation {
  id: string;
  name: string;
  displayName: string;
  description: string;
  category?: string;
  method?: string;
  parameters?: {
    type: string;
    properties: Record<string, { type: string; description: string; enum?: string[]; default?: any }>;
    required?: string[];
  };
  samplePayload?: Record<string, any>;
}

export interface AgentToolItem {
  id: string;
  type: 'custom_tool' | 'kb' | 'mcp_tool' | 'prebuilt' | 'integration' | 'integration_action' | 'default_system' | 'system_tool' | 'automation' | 'web_search' | 'mcp_server' | 'mcp_client' | 'mcp_gateway' | 'webhook' | 'custom_api' | 'activepieces_app' | 'activepieces_subtool' | 'activepieces' | 'oauth';
  name: string;
  displayName: string;
  description?: string;
  config?: any;
  kbId?: string;
  mcpServerId?: string;
  serverId?: string;
  parentToolId?: string;
  automationId?: string;
  allowedActions?: string[];
  enabledOperations?: string[]; // Array of enabled sub-operation IDs. If undefined/empty, all sub-operations are enabled by default.
  subOperations?: AgentToolSubOperation[];
}

export interface AgentCanvasLayout {
  triggerPosition?: { x: number; y: number };
  agentPosition?: { x: number; y: number };
  triggerNode?: { x: number; y: number };
  agentNode?: { x: number; y: number };
  modelNode?: { x: number; y: number };
  memoryNode?: { x: number; y: number };
  toolNodes?: Record<string, { x: number; y: number }>;
}

export interface AiAgent {
  id: string;
  userId: string;
  name: string;
  description?: string;
  triggerType: AgentTriggerType;
  chatTriggerConfig?: AgentChatWidgetConfig;
  mcpTriggerConfig?: AgentMcpTriggerConfig;
  systemPrompt?: string;
  maxSteps: number;
  timeoutSeconds: number;
  modelConfig: AgentModelConfig;
  memoryConfig: AgentMemoryConfig;
  tools: AgentToolItem[];
  canvasLayout?: AgentCanvasLayout;
  status: 'active' | 'draft' | 'paused';
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  toolCalls?: Array<{
    name: string;
    toolType?: string;
    input: any;
    output?: any;
    status: 'calling' | 'completed' | 'failed';
    durationMs?: number;
  }>;
}

export interface McpCanvasLayout {
  gatewayPosition?: { x: number; y: number };
  serverPosition?: { x: number; y: number };
  toolsPosition?: { x: number; y: number };
  systemToolsPosition?: { x: number; y: number };
  toolNodes?: Record<string, { x: number; y: number }>;
}

export interface McpServerBundle {
  id: string;
  name: string;
  tools: string[];
  skillDescription?: string;
  config?: {
    isMasterServer?: boolean;
    selectedSystemTools?: string[];
    selectedApiKeyHash?: string;
    canvasLayout?: McpCanvasLayout;
    preferredTransport?: 'sse' | 'http';
    [key: string]: any;
  };
  createdAt?: string;
  updatedAt?: string;
  isDeployed?: boolean;
}

export interface Organization {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  googleClientId?: string;
  googleClientSecret?: string;
  hasGoogleOAuth?: boolean;
  maskedGoogleClientId?: string;
  createdAt: string;
  updatedAt: string;
  memberCount?: number;
  vaultSecretCount?: number;
  userRole?: 'owner' | 'admin' | 'member';
  membershipStatus?: 'active' | 'invited' | 'rejected';
}

export interface OrganizationMember {
  id: string;
  organizationId: string;
  userId: string;
  email: string;
  role: 'owner' | 'admin' | 'member';
  status: 'active' | 'invited' | 'rejected';
  invitedBy: string;
  invitedAt: string;
  joinedAt?: string;
  username?: string;
}

export interface OrganizationVaultSecret {
  id: string;
  organizationId: string;
  name: string;
  service: string;
  keyPrefix: string;
  secretValue?: string;
  sharedBy: string;
  status: 'ACTIVE' | 'REVOKED';
  createdAt: string;
  updatedAt: string;
  isLinkedToUser?: boolean;
}
