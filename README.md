<div align="center">

<img src="public/app-icon.png" alt="MCP Admin Gateway" width="84" height="84" />

# MCP Admin Gateway

**The Open-Source AI Tool Control Plane, MCP Server Composer, Agent Studio & Human-in-the-Loop Governance Engine.**

Connect AI models like **ChatGPT, Claude, and Cursor** to your APIs, databases, and SaaS tools—with encrypted credentials, live approval rules, autonomous agents, and deterministic automations.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15%2B%20%2B%20pgvector-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![MCP](https://img.shields.io/badge/Protocol-MCP%20%2B%20OAuth%202.1-7C3AED?style=for-the-badge)](https://modelcontextprotocol.io/)
[![MCP Admin Cloud](https://img.shields.io/badge/Managed%20Cloud-mcpadmin.cloud-0F172A?style=for-the-badge)](https://mcpadmin.cloud)

[Explore Cloud Edition](https://mcpadmin.cloud) · [Features](#-complete-feature-list) · [Cloud vs Open Source](#-open-source-vs-mcp-admin-cloud) · [Quick Start](#-quick-start) · [Connect Clients](#-connecting-mcp-clients)

</div>

---

## Why MCP Admin Gateway?

Giving AI assistants direct access to production APIs, raw credentials, and third-party SaaS apps is risky and messy. **MCP Admin Gateway** puts a unified, inspectable control plane in front of every tool your AI touches:

- **Zero Credential Leakage** — API keys and OAuth tokens live encrypted at rest (`AES-256-GCM`) inside the Security Vault and are injected server-side, completely isolated from LLM prompts and context windows.
- **Human-in-the-Loop Approvals** — Pause sensitive tool calls in real time and approve or reject them from the dashboard or **Telegram** before execution.
- **One Gateway, Every Client** — Compose custom webhooks, 35+ bundled Activepieces connectors, remote MCP servers, Knowledge Bases, and Agents into clean MCP endpoints over **Streamable HTTP** or **SSE** with **API Keys** or **OAuth 2.1 (PKCE `S256`)**.
- **Open Directly, Zero Friction** — The open-source edition opens straight into the full unlocked workspace with no paywalls, no user signup walls, and full control over your own PostgreSQL database.

---

## Architecture Overview

```mermaid
flowchart LR
    subgraph Clients["AI Clients & External Consumers"]
        C1["ChatGPT / Claude Connectors\n(OAuth 2.1 + PKCE)"]
        C2["Claude Desktop / Cursor\n(API Key / Streamable HTTP / SSE)"]
        C3["Webhooks / Cron / Embed Widgets"]
    end

    subgraph Gateway["MCP Admin Gateway (Self-Hosted Control Plane)"]
        AUTH["Auth Layer\nSHA-256 API Keys & OAuth 2.1"]
        GOV["Governance Engine\nApproval Rules • Pause & Play • Telegram Alerts"]
        VAULT["AES-256-GCM Security Vault\nIsolated Secrets & OAuth Token Refresh"]
        CORE["Core Runtimes\nMCP Composer • AI Agents • Automations • RAG"]
        AUDIT["Observability\nAudit Logs • MCP Logs • Analytics • RLS Security Audit"]
    end

    subgraph Targets["Connected Ecosystem"]
        T1["Custom REST / HTTP Webhooks"]
        T2["35+ Bundled Activepieces Connectors"]
        T3["Remote MCP Servers"]
        T4["PostgreSQL + pgvector"]
    end

    Clients --> AUTH --> GOV --> CORE
    VAULT -.-> CORE
    CORE --> Targets
    GOV --> AUDIT
    CORE --> AUDIT
```

---

## ☁️ Open Source vs. MCP Admin Cloud

Want the same powerful engine **without managing servers, PostgreSQL, SSL certificates, OAuth developer apps, or team security**?

**[MCP Admin Cloud (`https://mcpadmin.cloud`)](https://mcpadmin.cloud)** is the fully managed, enterprise-ready edition built for individuals, startups, and teams who want to ship in 60 seconds.

| Capability | Open Source (Self-Hosted) | [MCP Admin Cloud (`mcpadmin.cloud`)](https://mcpadmin.cloud) |
| :--- | :---: | :---: |
| **Deployment & Hosting** | Self-managed Node.js + PostgreSQL | **Zero-ops managed cloud**, auto-scaling & zero-downtime updates |
| **Instant Public HTTPS for ChatGPT & Claude** | Requires your own domain, TLS & reverse proxy | **Built-in HTTPS endpoints** ready for ChatGPT & Claude OAuth Connectors |
| **Authentication & Multi-User Access** | Single local workspace (no login screen) | **Full user accounts, secure auth, sessions & password management** |
| **Teams, Organizations & RBAC** | Single workspace only | **Multi-tenant Organizations, team invites, roles & shared team vaults** |
| **One-Click OAuth Integrations** | Bring your own Google/SaaS OAuth client apps | **Pre-verified managed OAuth apps** — connect Google Workspace & SaaS in 1 click |
| **Managed Database & `pgvector`** | Provision & back up your own PostgreSQL | **Managed PostgreSQL + `pgvector`** with automated backups & high availability |
| **Managed AI Credits & Routing** | BYOK (`OPENAI_API_KEY` / `ANTHROPIC_API_KEY`) | **Managed AI credits & instant access** alongside optional BYOK |
| **Email Alerts & Transactional Notifications** | Telegram bot & in-app notifications | **Managed SMTP, email alerts, team invites & status notices** |
| **All Core Features** *(Tools, MCP, Agents, Automations, Vault, Approvals, RAG)* | Included & unlocked | Included & managed |
| **SLA, Priority Support & Compliance** | Community (MIT) | **Dedicated support, uptime SLA & hosted security posture** |

> **TL;DR:** Self-host this repository when you want complete local/private-network control or want to customize the source code. Choose **[https://mcpadmin.cloud](https://mcpadmin.cloud)** when you want instant HTTPS MCP endpoints for ChatGPT & Claude, team collaboration, shared vaults, pre-verified OAuth integrations, and zero infrastructure maintenance.

---

## ✨ Complete Feature List

### 1. Tools & Integrations Studio
- **Custom REST / HTTP Webhook Builder**: Postman-style editor supporting methods, headers, query params, JSON bodies, typed input schemas, enum options, and live test & deploy sidebar.
- **35+ Pre-Bundled Activepieces Connectors**: Ready out of the box—including **Slack, GitHub, Gmail, Google Calendar, Google Drive, Google Sheets, Google Docs, Google Contacts, Google Tasks, Stripe, HubSpot, Salesforce, Jira Cloud, Intercom, Zendesk, Freshdesk, Calendly, Discord, Telegram, Twilio, WordPress, Supabase, Pinecone, Qdrant, Exa Search, Mailchimp, Apollo, OpenAI, Claude, SMTP, CSV, Crypto**, and more.
- **Built-In Activepieces Store Manager**: Browse, install, and manage additional Activepieces connector packages directly from the **System** tab.
- **Remote MCP Server Connector**: Attach upstream remote MCP servers over **SSE**, **Streamable HTTP**, or `server.json` specifications and govern them under one roof.
- **Dynamic Variables**: Define reusable workspace variables and inject them across tool definitions and automation steps.

### 2. Visual MCP Server Composer
- **Drag-and-Compose Server Bundles**: Package any combination of custom webhooks, Activepieces actions, remote MCP tools, AI Agents, Knowledge Bases, and Web Search into dedicated MCP servers.
- **Dual Transport Support**: Serve every deployed bundle over modern **Streamable HTTP** (`/api/mcp/:serverId/http`) and **SSE** (`/api/mcp/:serverId/sse`).
- **Live MCP Test Drawer**: Inspect tool schemas and execute live JSON-RPC tool calls right inside the browser before connecting external clients.
- **One-Click Config Export**: Generate ready-to-paste client configs for Claude Desktop, Cursor, ChatGPT, and custom SDK clients.

### 3. AI Agents Studio
- **Autonomous Multi-Step Agents**: Build goal-driven agents powered by your **OpenAI** or **Anthropic** API keys with full tool-calling loops.
- **Custom Skills & Instructions**: Attach modular skill prompts, system instructions, and safety boundaries to each agent.
- **RAG & Web Grounding**: Connect agents to PostgreSQL `pgvector` Knowledge Bases and built-in Web Search.
- **Multiple Deployment Channels**:
  - **Standalone Chat UI** for direct interaction
  - **Embeddable Website Widget** with copy-paste `<script>` snippet
  - **MCP Trigger Exposure** so other AI clients can invoke your agent as an MCP tool
- **Interactive Test Drawer**: Debug tool calls, inspect structured JSON payloads, and iterate live.

### 4. Automations & Workflow Pipelines
- **Visual Pipeline Canvas**: Build deterministic multi-step workflows with draggable data pills between steps.
- **Flexible Triggers**: Schedule runs with **Cron expressions**, trigger via **Webhooks** (with auto-generated curl/code snippets), or run on demand.
- **Logic & AI Nodes**:
  - **Visual Transform Step** for mapping and shaping payloads
  - **Visual Condition Step** for branching logic
  - **AI Logic / Synthesizer Step** for LLM-powered extraction, summarization, or classification
  - **Human-in-the-Loop Input Step** that pauses execution to collect human approval or structured input mid-workflow
- **Execution History & Runner**: Inspect step-by-step inputs, outputs, latency, and error traces for every automation run.

### 5. Security Vault & Human-in-the-Loop Governance
- **AES-256-GCM Encrypted Vault**: Store API keys, bearer tokens, basic auth, and OAuth credentials encrypted at rest—referenced by name and automatically refreshed behind the scenes.
- **Granular Approval Rules**: Define rules per tool or parameter pattern to automatically require human sign-off before execution.
- **Live Pause & Play Queue**: Review pending tool calls and human-input requests in real time from the header queue or dedicated views.
- **Telegram Bot Notifications**: Receive instant Telegram alerts for pending approvals and respond on the go.
- **Audit Logs & MCP Logs**: Full execution trails capturing caller identity, arguments, approval decisions, response status, and timing.

### 6. Knowledge Bases & Web Search
- **Semantic Knowledge Bases**: Upload PDFs, Word docs, spreadsheets, text, and Markdown files (parsed via `officeparser`), automatically chunked and indexed in PostgreSQL (`pgvector`) for fast semantic retrieval.
- **Built-In Web Search & Fetch**: Powered by `@zhafron/mcp-web-search` and Cheerio HTML extraction—usable directly by Agents, Automations, and MCP servers.

### 7. Client Authentication (API Keys & OAuth 2.1)
- **Scoped API Keys**: Generate and revoke `SHA-256` hashed API keys for programmatic and MCP client access.
- **Full OAuth 2.1 with PKCE (`S256`)**: Built-in authorization screen (`/oauth/authorize`), dynamic client registration, and standard discovery endpoints (`/.well-known/oauth-protected-resource` & `/.well-known/oauth-authorization-server`).

### 8. System Controls, Security Audit & Analytics
- **Live Security Audit Panel**: Scans workspace isolation, JWT signing, AES-256-GCM Vault encryption, SSRF protections, and **PostgreSQL Row-Level Security (RLS)** across all 23 public tables—with one-click posture enforcement and `.MD` / `.JSON` audit report exports.
- **Privacy & Log Retention**: Configure automatic log retention windows and trigger manual log purges.
- **Lifetime Analytics & Interactive API Docs**: Track tool usage, run volumes, and browse built-in REST & MCP endpoint documentation.

---

## 🛠️ Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite 6, Lucide Icons, Motion, Recharts
- **Backend**: Express, TypeScript (`tsx` / `esbuild`), `@modelcontextprotocol/sdk`, `node-cron`
- **Database**: PostgreSQL 15+ with Drizzle ORM & `pgvector`
- **Integrations**: Activepieces Pieces Framework (35+ bundled pieces) + Remote MCP Proxy

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** `20+`
- **PostgreSQL** `15+` (with the `pgvector` extension enabled for Knowledge Base embeddings)

### 1. Clone the Repository

```bash
git clone <your-repo-url> mcp-admin
cd mcp-admin
```

### 2. Start PostgreSQL with `pgvector` (Optional Docker One-Liner)

If you don't already have PostgreSQL running locally:

```bash
docker run -d \
  --name mcp-admin-postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=mcp_admin \
  -p 5432:5432 \
  pgvector/pgvector:pg16
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

```bash
cp .env.example .env
```

Generate strong secrets for `JWT_SECRET` and `VAULT_ENCRYPTION_KEY`:

```bash
openssl rand -hex 32
openssl rand -hex 32
```

Open `.env` and set your `DATABASE_URL` along with the generated keys:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/mcp_admin"
PORT=3000
APP_URL="http://localhost:3000"
WORKSPACE_ID="local"
JWT_SECRET="your-64-char-hex-secret"
VAULT_ENCRYPTION_KEY="your-64-char-hex-encryption-key"
```

### 5. Launch in Development Mode

```bash
npm run dev
```

Visit **`http://localhost:3000`** — the schema bootstraps automatically on startup and opens directly into the dashboard with no login screen.

### 6. Build & Run for Production

```bash
npm run build
npm start
```

---

## ⚙️ Environment Variables Reference

All variables are documented in [`.env.example`](.env.example):

| Variable | Required | Description |
| :--- | :---: | :--- |
| `DATABASE_URL` | **Yes** | PostgreSQL connection string (`postgresql://user:pass@host:5432/mcp_admin`) |
| `PORT` | No | HTTP server port (defaults to `3000`) |
| `APP_URL` | Recommended | Public base URL of your instance (used for OAuth 2.1 metadata, callbacks & webhooks) |
| `WORKSPACE_ID` | No | Single-workspace owner identifier (defaults to `local`) |
| `JWT_SECRET` | Recommended | Signing secret for OAuth 2.1 & internal tokens (ephemeral secret used if unset) |
| `VAULT_ENCRYPTION_KEY` | Recommended | Secret used for `AES-256-GCM` encryption of Vault credentials at rest |
| `OPENAI_API_KEY` | Optional | Default OpenAI key for AI Agents, AI Automation steps, and Knowledge Base embeddings |
| `ANTHROPIC_API_KEY` | Optional | Default Anthropic key for AI Agents and AI Automation steps |
| `TELEGRAM_BOT_TOKEN` | Optional | Telegram Bot API token for real-time human-in-the-loop approval alerts |
| `GOOGLE_CLIENT_ID` | Optional | Direct Google OAuth 2.0 Client ID for Gmail/Drive/Sheets/Calendar/Docs tools |
| `GOOGLE_CLIENT_SECRET` | Optional | Direct Google OAuth 2.0 Client Secret |
| `GOOGLE_REDIRECT_URI` | Optional | Google OAuth callback URL (defaults to `<APP_URL>/api/auth/google/callback`) |

> **Tip:** AI provider keys (`OpenAI`, `Anthropic`) and third-party integration credentials can also be added directly through the encrypted **Security Vault** UI at runtime.

---

## 🔌 Connecting MCP Clients

### Option A: API Key (Claude Desktop, Cursor, Custom Clients)

1. Open **Settings → API Keys & OAuth** and generate a new API key.
2. Deploy an MCP Server bundle in **MCP Servers** and copy its **Streamable HTTP** or **SSE** endpoint URL.
3. Add it to your client configuration (for example, Cursor or MCP-compatible JSON config):

```json
{
  "mcpServers": {
    "mcp-admin-gateway": {
      "url": "http://localhost:3000/api/mcp/<SERVER_ID>/http",
      "headers": {
        "Authorization": "Bearer <YOUR_MCP_ADMIN_API_KEY>"
      }
    }
  }
}
```

### Option B: OAuth 2.1 with PKCE (ChatGPT & Claude Connectors)

1. Expose your instance over HTTPS and set `APP_URL="https://your-domain.com"`.
2. Point your OAuth-capable MCP client to:
   ```text
   https://your-domain.com/api/mcp/<SERVER_ID>/http
   ```
3. The gateway automatically serves RFC-compliant discovery metadata at:
   - `/.well-known/oauth-protected-resource`
   - `/.well-known/oauth-authorization-server`
4. Authorize the connection via the built-in `/oauth/authorize` consent screen.

*(Prefer not to set up TLS, public domains, and reverse proxies? Use **[https://mcpadmin.cloud](https://mcpadmin.cloud)** for instant public HTTPS MCP endpoints out of the box.)*

---

## 🔒 Self-Hosting Security Notice

Because this open-source edition opens directly into the dashboard with **no built-in user login**, **never expose port `3000` directly to the public internet without an access control layer**.

Recommended deployment patterns for remote servers:
- Bind to `localhost` and access over an **SSH tunnel**
- Place inside a private mesh VPN (**Tailscale**, **WireGuard**, or **ZeroTier**)
- Put the UI routes behind an authenticating reverse proxy (**Cloudflare Access**, **Authelia**, **Authentik**, **Caddy**, or **Nginx Basic Auth**) while allowing external clients to reach `/api/mcp/*`, `/api/gateway/*`, `/oauth/*`, and `/.well-known/*`

External MCP endpoints (`/api/mcp/*` and `/api/gateway/*`) always enforce API key or OAuth 2.1 bearer token authentication.

---

## 📜 Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Run the full-stack Vite + Express server in development mode |
| `npm run build` | Build the React frontend (`dist/`) and bundle the production server (`dist/server.js`) |
| `npm start` | Start the compiled production server |
| `npm run lint` | Run TypeScript typechecking (`tsc --noEmit`) |
| `npm run clean` | Remove build artifacts (`dist/` and `server.js`) |

---

## 🤝 Contributing & License

Contributions, bug reports, and pull requests are welcome!

- **Open Source License**: Released under the [MIT License](LICENSE).
- **Managed Cloud Platform**: Need multi-user teams, shared vaults, pre-verified OAuth apps, and zero-ops hosting? Get started at **[https://mcpadmin.cloud](https://mcpadmin.cloud)**.
