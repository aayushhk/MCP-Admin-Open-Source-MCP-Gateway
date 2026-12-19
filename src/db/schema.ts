import { pgTable, text, timestamp, boolean, jsonb, integer, customType } from 'drizzle-orm/pg-core';

export const pendingTasks = pgTable('pending_tasks', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  agentName: text('agent_name').notNull(),
  toolName: text('tool_name').notNull(),
  payload: jsonb('payload').notNull(),
  timestamp: timestamp('timestamp').notNull().defaultNow(),
  riskLevel: text('risk_level').notNull(),
  status: text('status').notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  taskId: text('task_id'),
  agentName: text('agent_name'),
  toolName: text('tool_name').notNull(),
  action: text('action'),
  actor: text('actor'),
  timestamp: timestamp('timestamp').notNull().defaultNow(),
  payload: jsonb('payload').notNull(),
  responsePayload: jsonb('response_payload'),
  serverId: text('server_id'),
  status: text('status'),
});

export const vaultSecrets = pgTable('vault_secrets', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  service: text('service').notNull(),
  keyPrefix: text('key_prefix').notNull(),
  secretValue: text('secret_value').notNull(),
  addedAt: timestamp('added_at').notNull().defaultNow(),
  status: text('status').notNull(),
  blockedApiKeys: jsonb('blocked_api_keys'),
});

export const approvalRules = pgTable('approval_rules', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  toolName: text('tool_name').notNull(),
  condition: text('condition').notNull(),
  action: text('action').notNull(),
  telegramPhone: text('telegram_phone'),
  isActive: boolean('is_active').notNull().default(true),
  responseMode: text('response_mode').notNull().default('ttd'),
  ttl: integer('ttl').notNull().default(30),
  securityLevel: text('security_level').notNull().default('HIGH'),
});

export const registeredTools = pgTable('registered_tools', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  toolSchema: jsonb('schema').notNull(),
  config: jsonb('config'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const apiKeys = pgTable('api_keys', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  keyHash: text('key_hash').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  lastUsedAt: timestamp('last_used_at'),
});

export const oauthClients = pgTable('oauth_clients', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  clientId: text('client_id').notNull().unique(),
  clientSecretHash: text('client_secret_hash').notNull(),
  redirectUris: jsonb('redirect_uris').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  lastUsedAt: timestamp('last_used_at'),
});

export const mcpServers = pgTable('mcp_servers', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  tools: jsonb('tools').notNull(),
  skillDescription: text('skill_description'),
  config: jsonb('config'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const integrations = pgTable('integrations', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull(),
  type: text('type').notNull(),
  mcpConfig: jsonb('mcp_config'),
  defaultSchema: jsonb('default_schema'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const dynamicVariables = pgTable('dynamic_variables', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  key: text('key').notNull(),
  value: text('value').notNull(),
  type: text('type').notNull(),
  description: text('description'),
  options: jsonb('options'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const knowledgeBases = pgTable('knowledge_bases', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

const vector = customType<{ data: number[]; driverData: string }>({
  dataType() {
    return 'vector(768)';
  },
  toDriver(value: number[]): string {
    return JSON.stringify(value);
  },
  fromDriver(value: string | number[]): number[] {
    if (typeof value === 'string') {
      return JSON.parse(value);
    }
    return value;
  },
});

export const knowledgeBaseDocs = pgTable('knowledge_base_docs', {
  id: text('id').primaryKey(),
  kbId: text('kb_id').notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  metadata: jsonb('metadata'),
  embedding: vector('embedding'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const telegramChatIds = pgTable('telegram_chat_ids', {
  username: text('username').primaryKey(),
  chatId: text('chat_id').notNull(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const automations = pgTable('automations', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  trigger: jsonb('trigger').notNull(),
  steps: jsonb('steps').notNull(),
  outputTemplate: jsonb('output_template'),
  status: text('status').notNull().default('active'),
  executionCount: integer('execution_count').notNull().default(0),
  lastRunAt: timestamp('last_run_at'),
  lastRunStatus: text('last_run_status'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const automationRuns = pgTable('automation_runs', {
  id: text('id').primaryKey(),
  automationId: text('automation_id').notNull(),
  userId: text('user_id').notNull(),
  status: text('status').notNull(),
  triggerType: text('trigger_type').notNull(),
  inputPayload: jsonb('input_payload'),
  outputPayload: jsonb('output_payload'),
  stepResults: jsonb('step_results'),
  durationMs: integer('duration_ms'),
  errorMessage: text('error_message'),
  startedAt: timestamp('started_at').notNull().defaultNow(),
  completedAt: timestamp('completed_at'),
});

export const userNotifications = pgTable('user_notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  type: text('type').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  link: text('link'),
  linkText: text('link_text'),
  metadata: jsonb('metadata'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const userPrivacySettings = pgTable('user_privacy_settings', {
  userId: text('user_id').primaryKey(),
  zeroDataRetention: boolean('zero_data_retention').default(false).notNull(),
  automationLogsRetentionDays: integer('automation_logs_retention_days'),
  mcpLogsRetentionDays: integer('mcp_logs_retention_days'),
  auditLogsRetentionDays: integer('audit_logs_retention_days'),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const lifetimeAnalytics = pgTable('lifetime_analytics', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  toolName: text('tool_name').notNull(),
  totalCalls: integer('total_calls').notNull().default(0),
  successCalls: integer('success_calls').notNull().default(0),
  failedCalls: integer('failed_calls').notNull().default(0),
  blockedCalls: integer('blocked_calls').notNull().default(0),
  totalDurationMs: integer('total_duration_ms').notNull().default(0),
  avgDurationMs: integer('avg_duration_ms').notNull().default(0),
  minDurationMs: integer('min_duration_ms').notNull().default(0),
  maxDurationMs: integer('max_duration_ms').notNull().default(0),
  lastStatus: text('last_status'),
  firstUsedAt: timestamp('first_used_at').notNull().defaultNow(),
  lastUsedAt: timestamp('last_used_at').notNull().defaultNow(),
  dailyMetrics: jsonb('daily_metrics'),
  hourlyDistribution: jsonb('hourly_distribution'),
});

export const aiAgents = pgTable('ai_agents', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  triggerType: text('trigger_type').notNull().default('chat'),
  chatTriggerConfig: jsonb('chat_trigger_config'),
  mcpTriggerConfig: jsonb('mcp_trigger_config'),
  systemPrompt: text('system_prompt'),
  customSkillsMd: text('custom_skills_md'),
  maxSteps: integer('max_steps').notNull().default(5),
  timeoutSeconds: integer('timeout_seconds').notNull().default(60),
  modelConfig: jsonb('model_config').notNull(),
  memoryConfig: jsonb('memory_config').notNull(),
  tools: jsonb('tools').notNull(),
  canvasLayout: jsonb('canvas_layout'),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const aiAgentSessions = pgTable('ai_agent_sessions', {
  id: text('id').primaryKey(),
  agentId: text('agent_id').notNull(),
  sessionId: text('session_id').notNull(),
  userId: text('user_id'),
  messages: jsonb('messages').notNull(),
  summary: text('summary'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});
