import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

const { Pool } = pg;

export const createPool = () => {
  if (!process.env.DATABASE_URL) {
    console.warn('[Database] DATABASE_URL is not set! Configure DATABASE_URL in your .env file to persist data in PostgreSQL.');
  }

  console.log('[Database] Initializing PostgreSQL connection pool');

  return new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 1000,
    max: 10,
    allowExitOnIdle: false,
    keepAlive: false,
    statement_timeout: 60000,
    query_timeout: 60000,
  });
};

const pool = createPool();

pool.on('error', (err) => {
  console.error('Unexpected error on idle SQL pool client:', err);
});

export { pool };
export const db = drizzle(pool, { schema });

export const CORE_PUBLIC_TABLES = [
  'system_settings',
  'telegram_chat_ids',
  'registered_tools',
  'pending_tasks',
  'audit_logs',
  'vault_secrets',
  'approval_rules',
  'api_keys',
  'oauth_clients',
  'oauth_auth_codes',
  'oauth_refresh_tokens',
  'mcp_servers',
  'integrations',
  'dynamic_variables',
  'knowledge_bases',
  'knowledge_base_docs',
  'automations',
  'automation_runs',
  'user_privacy_settings',
  'lifetime_analytics',
  'ai_agents',
  'ai_agent_sessions',
  'user_notifications',
] as const;

export async function ensureTablesExist() {
  if (!process.env.DATABASE_URL) {
    console.warn('[Database] Skipping table bootstrap because DATABASE_URL is not configured.');
    return;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS system_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS telegram_chat_ids (
        username TEXT PRIMARY KEY,
        chat_id TEXT NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS registered_tools (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        schema JSONB NOT NULL,
        config JSONB,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS pending_tasks (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        agent_name TEXT NOT NULL,
        tool_name TEXT NOT NULL,
        payload JSONB NOT NULL,
        timestamp TIMESTAMP NOT NULL DEFAULT NOW(),
        risk_level TEXT NOT NULL,
        status TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        task_id TEXT,
        agent_name TEXT,
        tool_name TEXT NOT NULL,
        action TEXT,
        actor TEXT,
        timestamp TIMESTAMP NOT NULL DEFAULT NOW(),
        payload JSONB NOT NULL,
        response_payload JSONB,
        server_id TEXT,
        status TEXT
      );

      CREATE TABLE IF NOT EXISTS vault_secrets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        service TEXT NOT NULL,
        key_prefix TEXT NOT NULL,
        secret_value TEXT NOT NULL,
        added_at TIMESTAMP NOT NULL DEFAULT NOW(),
        status TEXT NOT NULL,
        blocked_api_keys JSONB
      );

      CREATE TABLE IF NOT EXISTS approval_rules (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        tool_name TEXT NOT NULL,
        condition TEXT NOT NULL,
        action TEXT NOT NULL,
        telegram_phone TEXT,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        response_mode TEXT NOT NULL DEFAULT 'ttd',
        ttl INTEGER NOT NULL DEFAULT 30,
        security_level TEXT NOT NULL DEFAULT 'HIGH'
      );

      CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        key_hash TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        last_used_at TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS oauth_clients (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        client_id TEXT NOT NULL UNIQUE,
        client_secret_hash TEXT NOT NULL,
        redirect_uris JSONB NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        last_used_at TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS mcp_servers (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        tools JSONB NOT NULL,
        skill_description TEXT,
        config JSONB,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS integrations (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        category TEXT NOT NULL,
        type TEXT NOT NULL,
        mcp_config JSONB,
        default_schema JSONB,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS dynamic_variables (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        type TEXT NOT NULL,
        description TEXT,
        options JSONB,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      ALTER TABLE dynamic_variables ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE dynamic_variables ADD COLUMN IF NOT EXISTS options JSONB;

      CREATE TABLE IF NOT EXISTS knowledge_bases (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS automations (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        trigger JSONB NOT NULL,
        steps JSONB NOT NULL,
        output_template JSONB,
        status TEXT NOT NULL DEFAULT 'active',
        execution_count INTEGER NOT NULL DEFAULT 0,
        last_run_at TIMESTAMP,
        last_run_status TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS automation_runs (
        id TEXT PRIMARY KEY,
        automation_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        status TEXT NOT NULL,
        trigger_type TEXT NOT NULL,
        input_payload JSONB,
        output_payload JSONB,
        step_results JSONB,
        duration_ms INTEGER,
        error_message TEXT,
        started_at TIMESTAMP NOT NULL DEFAULT NOW(),
        completed_at TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS user_privacy_settings (
        user_id TEXT PRIMARY KEY,
        zero_data_retention BOOLEAN DEFAULT FALSE NOT NULL,
        automation_logs_retention_days INTEGER,
        mcp_logs_retention_days INTEGER,
        audit_logs_retention_days INTEGER,
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ai_agents (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        trigger_type TEXT NOT NULL DEFAULT 'chat',
        chat_trigger_config JSONB,
        mcp_trigger_config JSONB,
        system_prompt TEXT,
        custom_skills_md TEXT,
        max_steps INTEGER NOT NULL DEFAULT 5,
        timeout_seconds INTEGER NOT NULL DEFAULT 60,
        model_config JSONB NOT NULL,
        memory_config JSONB NOT NULL,
        tools JSONB NOT NULL,
        canvas_layout JSONB,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS custom_skills_md TEXT;

      CREATE TABLE IF NOT EXISTS ai_agent_sessions (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        user_id TEXT,
        messages JSONB NOT NULL,
        summary TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS user_notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        link TEXT,
        link_text TEXT,
        metadata JSONB,
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS metadata JSONB;
    `);

    try {
      await pool.query(`
        CREATE EXTENSION IF NOT EXISTS vector;
        CREATE TABLE IF NOT EXISTS knowledge_base_docs (
          id TEXT PRIMARY KEY,
          kb_id TEXT NOT NULL,
          title TEXT NOT NULL,
          content TEXT NOT NULL,
          metadata JSONB,
          embedding vector(768),
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
      `);
    } catch (vErr: any) {
      console.warn('[Database] Vector extension not available or table exists:', vErr.message);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS knowledge_base_docs (
          id TEXT PRIMARY KEY,
          kb_id TEXT NOT NULL,
          title TEXT NOT NULL,
          content TEXT NOT NULL,
          metadata JSONB,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
      `).catch(e => console.warn('[Database] Fallback knowledge_base_docs table creation:', e.message));
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS lifetime_analytics (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        tool_name TEXT NOT NULL,
        total_calls INTEGER DEFAULT 0 NOT NULL,
        success_calls INTEGER DEFAULT 0 NOT NULL,
        failed_calls INTEGER DEFAULT 0 NOT NULL,
        blocked_calls INTEGER DEFAULT 0 NOT NULL,
        total_duration_ms BIGINT DEFAULT 0 NOT NULL,
        avg_duration_ms INTEGER DEFAULT 0 NOT NULL,
        min_duration_ms INTEGER DEFAULT 0 NOT NULL,
        max_duration_ms INTEGER DEFAULT 0 NOT NULL,
        last_status TEXT,
        first_used_at TIMESTAMP NOT NULL DEFAULT NOW(),
        last_used_at TIMESTAMP NOT NULL DEFAULT NOW(),
        daily_metrics JSONB,
        hourly_distribution JSONB
      );
      CREATE INDEX IF NOT EXISTS idx_lifetime_analytics_user ON lifetime_analytics(user_id);
      CREATE INDEX IF NOT EXISTS idx_lifetime_analytics_tool ON lifetime_analytics(tool_name);

      CREATE TABLE IF NOT EXISTS oauth_auth_codes (
        code TEXT PRIMARY KEY,
        client_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        redirect_uri TEXT NOT NULL,
        code_challenge TEXT NOT NULL,
        code_challenge_method TEXT NOT NULL DEFAULT 'S256',
        scope TEXT NOT NULL DEFAULT 'mcp:tools',
        resource TEXT,
        server_id TEXT NOT NULL DEFAULT 'master',
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_oauth_auth_codes_expires ON oauth_auth_codes(expires_at);

      CREATE TABLE IF NOT EXISTS oauth_refresh_tokens (
        token_hash TEXT PRIMARY KEY,
        client_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        scope TEXT NOT NULL DEFAULT 'mcp:tools',
        resource TEXT,
        server_id TEXT NOT NULL DEFAULT 'master',
        revoked BOOLEAN NOT NULL DEFAULT FALSE,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_oauth_refresh_tokens_user ON oauth_refresh_tokens(user_id);
    `).catch(e => console.warn('[Database] Fallback lifetime_analytics / oauth tables creation:', e.message));

    for (const tableName of CORE_PUBLIC_TABLES) {
      try {
        await pool.query(`
          ALTER TABLE IF EXISTS public.${tableName} ENABLE ROW LEVEL SECURITY;
          DROP POLICY IF EXISTS "backend_and_tenant_isolation_${tableName}" ON public.${tableName};
          CREATE POLICY "backend_and_tenant_isolation_${tableName}" ON public.${tableName}
            FOR ALL
            USING (
              current_user IN ('postgres', 'service_role', 'supabase_admin')
              OR current_setting('request.jwt.claim.role', true) = 'service_role'
            )
            WITH CHECK (
              current_user IN ('postgres', 'service_role', 'supabase_admin')
              OR current_setting('request.jwt.claim.role', true) = 'service_role'
            );
        `);
      } catch (rlsErr: any) {
        console.warn(`[Database] Failed to enforce RLS on ${tableName}:`, rlsErr.message);
      }
    }

    console.log(`[Database] Ensured ${CORE_PUBLIC_TABLES.length} core tables exist`);
  } catch (err) {
    console.error('[Database] Failed to ensure tables exist:', err);
  }
}

export async function withRetry<T>(fn: () => Promise<T>, retries = 10, delay = 1000): Promise<T> {
  let lastError: any;

  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      let fullErrStr = `${err?.name || ''} ${err?.message || ''} ${err?.cause?.message || ''} ${err?.cause || ''} ${err}`.toLowerCase();

      if (err?.cause && err.cause.errors) {
        fullErrStr += ' ' + err.cause.errors.map((e: any) => `${e?.message || ''} ${e?.name || ''}`).join(' ').toLowerCase();
      }

      const isConnError =
        fullErrStr.includes('terminated unexpectedly') ||
        fullErrStr.includes('econnreset') ||
        fullErrStr.includes('connection') ||
        fullErrStr.includes('timeout') ||
        fullErrStr.includes('failed to connect') ||
        fullErrStr.includes('drizzlequeryerror') ||
        fullErrStr.includes('closed') ||
        fullErrStr.includes('socket') ||
        fullErrStr.includes('failed query');

      if (isConnError && i < retries - 1) {
        console.warn(`[Database] Query failed (attempt ${i + 1}/${retries}), retrying in ${delay * (i + 1)}ms... Error: ${err?.message || err}`);
        await new Promise(resolve => setTimeout(resolve, delay * (i + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

const originalQuery = pool.query.bind(pool);
pool.query = function (...args: any[]) {
  if (typeof args[args.length - 1] === 'function') {
    return originalQuery(...args);
  }
  return withRetry(() => originalQuery(...args));
} as any;

const originalConnect = pool.connect.bind(pool);
pool.connect = function (...args: any[]) {
  if (typeof args[args.length - 1] === 'function') {
    return originalConnect(...args);
  }
  return withRetry(() => originalConnect(...args));
} as any;
