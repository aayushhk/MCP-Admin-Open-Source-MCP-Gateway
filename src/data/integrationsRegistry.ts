export interface IntegrationField {
  id: string;
  label: string;
  type: 'text' | 'password' | 'number' | 'boolean' | 'textarea' | 'select';
  placeholder?: string;
  help?: string;
  required?: boolean;
  options?: { label: string; value: string }[];
  defaultValue?: any;
  condition?: (data: any) => boolean;
}

export interface IntegrationDefinition {
  id: string;
  name: string;
  category: 'AI & Models' | 'Communication' | 'Productivity' | 'CRM & Payments' | 'Customer Support' | 'Developer & DevOps' | 'Marketing & Social' | 'Custom & Core';
  type: string;
  description: string;
  icon: string;
  credentialType: string;
  instructions: string;
  popularUseCases: string[];
  fields: IntegrationField[];
  defaultTools: string[];
  color?: string;
  bg?: string;
  border?: string;
}

export const INTEGRATIONS_REGISTRY: IntegrationDefinition[] = [
  // --- AI & Models ---
  {
    id: 'openai',
    name: 'OpenAI',
    category: 'AI & Models',
    type: 'openai',
    description: 'Multimodal GPT-4o, GPT-4 Turbo, ChatGPT completions, Text-to-Speech, Whisper transcription, DALL-E, and vector embeddings.',
    icon: 'https://cdn.activepieces.com/pieces/openai.png',
    credentialType: 'API Key',
    instructions: 'Provide your OpenAI API Key (sk-...). Obtain it from https://platform.openai.com/api-keys.',
    popularUseCases: ['AI agent reasoning', 'Semantic embeddings', 'Image generation', 'Speech-to-text'],
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    border: 'border-emerald-100',
    fields: [
      { id: 'apiKey', label: 'API Key', type: 'password', help: 'Your OpenAI API Key (sk-...)', required: true }
    ],
    defaultTools: ['Ask ChatGPT', 'Ask Assistant', 'Vision Prompt', 'Extract Structured Data', 'Classify Text', 'Create Embedding', 'Generate Image', 'Text to Speech', 'Transcribe Audio']
  },
  {
    id: 'google-gemini',
    name: 'Google Gemini',
    category: 'AI & Models',
    type: 'google-gemini',
    description: 'Next-generation Gemini 2.5/2.0 multimodal reasoning, grounding with Google Search, image analysis, and token-efficient reasoning.',
    icon: 'https://cdn.activepieces.com/pieces/google-gemini.png',
    credentialType: 'API Key',
    instructions: 'Provide your Google Gemini API Key. Obtain it from Google AI Studio (https://aistudio.google.com).',
    popularUseCases: ['Web-grounded QA', 'Document parsing', 'Multimodal analysis', 'Code generation'],
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
    fields: [
      { id: 'apiKey', label: 'API Key', type: 'password', help: 'Your Google Gemini API Key', required: true }
    ],
    defaultTools: ['Generate Content', 'Generate Content with File Search', 'Generate Content from Image', 'Chat Gemini', 'Text to Speech', 'Create Video']
  },
  {
    id: 'claude',
    name: 'Anthropic Claude',
    category: 'AI & Models',
    type: 'claude',
    description: 'Claude 3.5 Sonnet and Opus for deep reasoning, artifact generation, rigorous schema following, and deterministic tool use.',
    icon: 'https://cdn.activepieces.com/pieces/claude.png',
    credentialType: 'API Key',
    instructions: 'Provide your Anthropic Claude API Key (sk-ant-...). Obtain it from https://console.anthropic.com/settings/keys.',
    popularUseCases: ['Complex analysis', 'Code auditing', 'Structured JSON extraction'],
    color: 'text-amber-700',
    bg: 'bg-amber-50',
    border: 'border-amber-100',
    fields: [
      { id: 'apiKey', label: 'API Key', type: 'password', help: 'Your Anthropic API Key (sk-ant-...)', required: true }
    ],
    defaultTools: ['Ask Claude', 'Extract Structured Data']
  },

  // --- Communication ---
  {
    id: 'slack',
    name: 'Slack',
    category: 'Communication',
    type: 'slack',
    description: 'Send direct messages, post channel notifications, manage message threads, search history, and listen to team events.',
    icon: 'https://cdn.activepieces.com/pieces/slack.png',
    credentialType: 'Bot Token / OAuth',
    instructions: 'Provide your Slack Bot User OAuth Token (xoxb-...) with chat:write and channels:read scopes.',
    popularUseCases: ['Agent alert dispatches', 'Team approval notifications', 'Chatbot conversation responder'],
    color: 'text-purple-600',
    bg: 'bg-purple-50',
    border: 'border-purple-100',
    fields: [
      { id: 'token', label: 'Bot Token', type: 'password', help: 'xoxb-... or user token', required: true }
    ],
    defaultTools: ['Send Message to Channel', 'Send Direct Message', 'Search Messages', 'Add Reaction to Message', 'Create Channel']
  },
  {
    id: 'telegram-bot',
    name: 'Telegram Bot',
    category: 'Communication',
    type: 'telegram-bot',
    description: 'Interact directly via Telegram Bot API. Send messages, photos, documents, inline keyboards, pin messages, and process 1-click approvals.',
    icon: 'https://cdn.activepieces.com/pieces/telegram-bot.png',
    credentialType: 'Bot Token',
    instructions: 'Provide your Telegram Bot Token from @BotFather.',
    popularUseCases: ['1-Click mobile task approvals', 'Incident escalations', 'Interactive agent chats'],
    color: 'text-sky-600',
    bg: 'bg-sky-50',
    border: 'border-sky-100',
    fields: [
      { id: 'botToken', label: 'Bot Token', type: 'password', help: 'Token from @BotFather', required: true }
    ],
    defaultTools: ['Send Message', 'Send Media / Photo', 'Send Document', 'Pin Message']
  },
  {
    id: 'discord',
    name: 'Discord',
    category: 'Communication',
    type: 'discord',
    description: 'Send rich embeds, post to channels, manage thread responses, and automate developer community interactions.',
    icon: 'https://cdn.activepieces.com/pieces/discord.png',
    credentialType: 'Bot Token / Webhook',
    instructions: 'Provide your Discord Bot Token from the Discord Developer Portal.',
    popularUseCases: ['Build notifications', 'Community support bot', 'Channel alert webhooks'],
    color: 'text-indigo-600',
    bg: 'bg-indigo-50',
    border: 'border-indigo-100',
    fields: [
      { id: 'token', label: 'Bot Token', type: 'password', help: 'Discord Bot Token', required: true }
    ],
    defaultTools: ['Send Message with Bot', 'Send Channel Message', 'Add Role to Member']
  },
  {
    id: 'gmail',
    name: 'Gmail',
    category: 'Communication',
    type: 'gmail',
    description: 'Draft and send emails, search mail threads, label messages, parse attachments, and trigger flows on new incoming customer emails.',
    icon: 'https://cdn.activepieces.com/pieces/gmail.png',
    credentialType: 'OAuth2 Access Token',
    instructions: 'Connect your Gmail account or provide a valid Google OAuth Access Token.',
    popularUseCases: ['Automated customer replies', 'Invoice dispatch', 'Email triage and summarization'],
    color: 'text-red-600',
    bg: 'bg-red-50',
    border: 'border-red-100',
    fields: [
      { id: 'token', label: 'OAuth Access Token', type: 'password', help: 'Google OAuth Access Token with mail scope', required: true }
    ],
    defaultTools: ['Send Email', 'Draft Email', 'Search Emails', 'Get Thread', 'Add Label to Email']
  },
  {
    id: 'twilio',
    name: 'Twilio',
    category: 'Communication',
    type: 'twilio',
    description: 'Send worldwide SMS notifications, verify phone numbers, and manage two-way SMS messaging workflows.',
    icon: 'https://cdn.activepieces.com/pieces/twilio.png',
    credentialType: 'Account SID & Auth Token',
    instructions: 'Provide your Twilio Account SID and Auth Token from your Twilio Console.',
    popularUseCases: ['2FA alerts', 'Urgent SMS alerts', 'Customer verification'],
    color: 'text-red-500',
    bg: 'bg-red-50',
    border: 'border-red-100',
    fields: [
      { id: 'accountSid', label: 'Account SID', type: 'text', help: 'AC...', required: true },
      { id: 'authToken', label: 'Auth Token', type: 'password', help: 'Your Twilio Auth Token', required: true }
    ],
    defaultTools: ['Send SMS', 'Send WhatsApp Message', 'Get Message Details']
  },
  {
    id: 'smtp',
    name: 'SMTP',
    category: 'Communication',
    type: 'smtp',
    description: 'Send transactional emails via any standard SMTP mail server with SSL/TLS support.',
    icon: 'https://cdn.activepieces.com/pieces/smtp.png',
    credentialType: 'SMTP Host & Credentials',
    instructions: 'Provide your SMTP server host, port, username, and password.',
    popularUseCases: ['Transactional emails', 'Internal alerts', 'System digests'],
    color: 'text-amber-600',
    bg: 'bg-amber-50',
    border: 'border-amber-100',
    fields: [
      { id: 'host', label: 'Host', type: 'text', help: 'smtp.example.com', required: true },
      { id: 'port', label: 'Port', type: 'number', help: '587 or 465', required: true },
      { id: 'user', label: 'Username / Email', type: 'text', help: 'user@example.com', required: true },
      { id: 'password', label: 'Password', type: 'password', help: 'App password or SMTP password', required: true }
    ],
    defaultTools: ['Send Email']
  },

  // --- Developer & DevOps ---
  {
    id: 'github',
    name: 'GitHub',
    category: 'Developer & DevOps',
    type: 'github',
    description: 'List and search repositories, open issues, submit pull requests, create comments, trigger CI/CD workflows, and track commit histories.',
    icon: 'https://cdn.activepieces.com/pieces/github.png',
    credentialType: 'Personal Access Token',
    instructions: 'Provide a GitHub Personal Access Token (ghp_...) with repo and workflow scopes.',
    popularUseCases: ['Automated issue triaging', 'PR code review comments', 'Release changelog generation'],
    color: 'text-slate-800',
    bg: 'bg-slate-50',
    border: 'border-slate-200',
    fields: [
      { id: 'token', label: 'Personal Access Token', type: 'password', help: 'ghp_...', required: true }
    ],
    defaultTools: ['Create Issue', 'Create Issue Comment', 'Create Pull Request', 'Get Repository Details', 'Trigger Repository Dispatch']
  },
  {
    id: 'supabase',
    name: 'Supabase',
    category: 'Developer & DevOps',
    type: 'supabase',
    description: 'PostgreSQL database backend with instant REST/GraphQL APIs, row-level security, realtime subscriptions, and database triggers.',
    icon: 'https://cdn.activepieces.com/pieces/supabase.png',
    credentialType: 'API Key & Project URL',
    instructions: 'Provide your Supabase Project URL and Service/Anon Key from Project Settings > API.',
    popularUseCases: ['Direct database reads & updates', 'CRUD operations', 'Realtime webhooks'],
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    border: 'border-emerald-100',
    fields: [
      { id: 'url', label: 'Project URL', type: 'text', help: 'https://xyz.supabase.co', required: true },
      { id: 'apiKey', label: 'API Key', type: 'password', help: 'Service Role or Anon Key', required: true }
    ],
    defaultTools: ['Insert Row', 'Select Rows', 'Update Row', 'Delete Row', 'Upload File']
  },
  {
    id: 'exa',
    name: 'Exa (Search)',
    category: 'Developer & DevOps',
    type: 'exa',
    description: 'Neural web search engine designed specifically for AI agents to retrieve rich contents, answer queries, and find similar links.',
    icon: 'https://cdn.activepieces.com/pieces/exa.png',
    credentialType: 'API Key',
    instructions: 'Provide your Exa API Key. Obtain it from the Exa Dashboard (https://dashboard.exa.ai/api-keys).',
    popularUseCases: ['Live web research', 'Competitive intelligence', 'Grounding agent answers'],
    color: 'text-indigo-600',
    bg: 'bg-indigo-50',
    border: 'border-indigo-100',
    fields: [
      { id: 'apiKey', label: 'API Key', type: 'password', help: 'Your Exa API Key', required: true }
    ],
    defaultTools: ['Perform Search', 'Get Contents', 'Ask AI / Generate Answer', 'Find Similar Links']
  },
  {
    id: 'jira-cloud',
    name: 'Jira Cloud',
    category: 'Developer & DevOps',
    type: 'jira-cloud',
    description: 'Connect to Jira Cloud to manage issues, sprints, projects, and automated development roadmaps.',
    icon: 'https://cdn.activepieces.com/pieces/jira.png',
    credentialType: 'API Token & Domain',
    instructions: 'Provide your Atlassian Domain, Email, and API Token from Atlassian Account Settings.',
    popularUseCases: ['Agile issue creation', 'Bug tracking sync', 'Sprint status updates'],
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
    fields: [
      { id: 'instanceUrl', label: 'Domain / Instance URL', type: 'text', help: 'https://your-domain.atlassian.net', required: true },
      { id: 'email', label: 'Account Email', type: 'text', help: 'user@company.com', required: true },
      { id: 'apiToken', label: 'API Token', type: 'password', help: 'Atlassian API Token (from id.atlassian.com/manage-profile/security/api-tokens)', required: true }
    ],
    defaultTools: ['Create Issue', 'Update Issue', 'Search Issues by JQL', 'Add Attachment']
  },
  {
    id: 'http',
    name: 'HTTP & Webhooks',
    category: 'Developer & DevOps',
    type: 'http',
    description: 'Universal HTTP engine. Send GET, POST, PUT, PATCH, DELETE requests to any external API with custom headers and dynamic variables.',
    icon: 'https://cdn.activepieces.com/pieces/http.png',
    credentialType: 'None (or Custom Headers)',
    instructions: 'Configure custom HTTP endpoints, query parameters, auth headers, and body payloads.',
    popularUseCases: ['Custom API integration', 'Webhook dispatch', 'Legacy system bridging'],
    color: 'text-slate-600',
    bg: 'bg-slate-50',
    border: 'border-slate-100',
    fields: [],
    defaultTools: ['Send HTTP Request']
  },

  // --- CRM & Payments ---
  {
    id: 'stripe',
    name: 'Stripe',
    category: 'CRM & Payments',
    type: 'stripe',
    description: 'Create charges, fetch customer payment histories, create invoices, manage subscriptions, and listen for payment webhooks.',
    icon: 'https://cdn.activepieces.com/pieces/stripe.png',
    credentialType: 'Secret Key',
    instructions: 'Provide your Stripe Restricted/Secret Key (sk_live_... or sk_test_...).',
    popularUseCases: ['Payment status verification', 'Subscription lifecycle tracking', 'Invoice generation'],
    color: 'text-indigo-600',
    bg: 'bg-indigo-50',
    border: 'border-indigo-100',
    fields: [
      { id: 'apiKey', label: 'Secret Key', type: 'password', help: 'sk_test_... or sk_live_...', required: true }
    ],
    defaultTools: ['Create Customer', 'Create Payment Intent', 'Create Invoice', 'Retrieve Customer', 'Search Subscriptions']
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    category: 'CRM & Payments',
    type: 'hubspot',
    description: 'Full CRM access for contacts, companies, deals, tickets, custom properties, and automated pipeline updates.',
    icon: 'https://cdn.activepieces.com/pieces/hubspot.png',
    credentialType: 'Private App Access Token',
    instructions: 'Provide a HubSpot Private App Access Token (pat-...) with crm.objects permissions.',
    popularUseCases: ['Lead enrichment', 'Deal stage progression', 'Contact syncing'],
    color: 'text-amber-600',
    bg: 'bg-amber-50',
    border: 'border-amber-100',
    fields: [
      { id: 'token', label: 'Access Token', type: 'password', help: 'pat-na1-...', required: true }
    ],
    defaultTools: ['Create Contact', 'Update Contact', 'Create Deal', 'Search Contacts', 'Get Company']
  },
  {
    id: 'salesforce',
    name: 'Salesforce',
    category: 'CRM & Payments',
    type: 'salesforce',
    description: 'Query SOQL objects, manage Leads, Accounts, Opportunities, and update enterprise CRM records.',
    icon: 'https://cdn.activepieces.com/pieces/salesforce.png',
    credentialType: 'OAuth2 / Security Token',
    instructions: 'Provide your Salesforce instance URL and OAuth token or password + security token.',
    popularUseCases: ['Enterprise lead routing', 'Sales pipeline sync', 'Account data enrichment'],
    color: 'text-sky-600',
    bg: 'bg-sky-50',
    border: 'border-sky-100',
    fields: [
      { id: 'instanceUrl', label: 'Instance URL', type: 'text', help: 'https://your-domain.my.salesforce.com', required: true },
      { id: 'token', label: 'Access Token', type: 'password', help: 'Salesforce Bearer Token', required: true }
    ],
    defaultTools: ['Create Lead', 'Update Record', 'Run SOQL Query', 'Find Record by ID']
  },
  {
    id: 'apollo',
    name: 'Apollo',
    category: 'CRM & Payments',
    type: 'apollo',
    description: 'B2B sales intelligence and contact discovery. Search prospects, enrich email addresses, and manage sequences.',
    icon: 'https://cdn.activepieces.com/pieces/apollo.png',
    credentialType: 'API Key',
    instructions: 'Provide your Apollo API Key from Settings > Integrations > API Keys.',
    popularUseCases: ['Outreach enrichment', 'Lead scoring', 'B2B contact lookup'],
    color: 'text-amber-600',
    bg: 'bg-amber-50',
    border: 'border-amber-100',
    fields: [
      { id: 'apiKey', label: 'API Key', type: 'password', help: 'Apollo API Key', required: true }
    ],
    defaultTools: ['Search Contacts', 'Enrich Person', 'Search Organizations', 'Create Account']
  },
  {
    id: 'google-contacts',
    name: 'Google Contacts',
    category: 'CRM & Payments',
    type: 'google-contacts',
    description: 'Manage address books, search people, create and update Google contacts seamlessly.',
    icon: 'https://cdn.activepieces.com/pieces/google-contacts.png',
    credentialType: 'OAuth2 Access Token',
    instructions: 'Provide a Google OAuth Access Token with Contacts scopes.',
    popularUseCases: ['Contact syncing', 'Address book enrichment'],
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
    fields: [
      { id: 'token', label: 'Access Token', type: 'password', help: 'Google OAuth Token', required: true }
    ],
    defaultTools: ['Create Contact', 'Search Contacts', 'Get Contact Details']
  },

  // --- Productivity ---
  {
    id: 'google-sheets',
    name: 'Google Sheets',
    category: 'Productivity',
    type: 'google-sheets',
    description: 'Read rows, insert dynamic records, update spreadsheets, create new sheets, and treat Google Sheets as a fast structured database.',
    icon: 'https://cdn.activepieces.com/pieces/google-sheets.png',
    credentialType: 'OAuth2 Access Token',
    instructions: 'Provide a Google OAuth Access Token with spreadsheets scopes.',
    popularUseCases: ['Data logging', 'Lead aggregation', 'Live reporting dashboards'],
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    border: 'border-emerald-100',
    fields: [
      { id: 'token', label: 'Access Token', type: 'password', help: 'Google OAuth Token', required: true }
    ],
    defaultTools: ['Insert Row', 'Update Row', 'Get Rows', 'Find Row by Value', 'Create Spreadsheet']
  },
  {
    id: 'google-calendar',
    name: 'Google Calendar',
    category: 'Productivity',
    type: 'google-calendar',
    description: 'Schedule events, check availability, send invitations, list upcoming meetings, and trigger agent tasks before meetings start.',
    icon: 'https://cdn.activepieces.com/pieces/google-calendar.png',
    credentialType: 'OAuth2 Access Token',
    instructions: 'Provide a Google OAuth Access Token with calendar scopes.',
    popularUseCases: ['AI meeting scheduling', 'Calendar briefings', 'Daily agenda digests'],
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
    fields: [
      { id: 'token', label: 'Access Token', type: 'password', help: 'Google OAuth Token', required: true }
    ],
    defaultTools: ['Create Quick Event', 'Get Events', 'Delete Event', 'Find Busy Periods']
  },
  {
    id: 'google-docs',
    name: 'Google Docs',
    category: 'Productivity',
    type: 'google-docs',
    description: 'Read document content, append paragraphs, create new Google Docs, and compile meeting notes.',
    icon: 'https://cdn.activepieces.com/pieces/google-docs.png',
    credentialType: 'OAuth2 Access Token',
    instructions: 'Provide a Google OAuth Access Token with documents scopes.',
    popularUseCases: ['Automated report drafting', 'Meeting minutes export', 'Document templating'],
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
    fields: [
      { id: 'token', label: 'Access Token', type: 'password', help: 'Google OAuth Token', required: true }
    ],
    defaultTools: ['Create Document', 'Read Document', 'Append Text']
  },
  {
    id: 'google-drive',
    name: 'Google Drive',
    category: 'Productivity',
    type: 'google-drive',
    description: 'Search drive files, upload documents, manage permissions, create folders, and download files for AI analysis.',
    icon: 'https://cdn.activepieces.com/pieces/google-drive.png',
    credentialType: 'OAuth2 Access Token',
    instructions: 'Provide a Google OAuth Access Token with drive scopes.',
    popularUseCases: ['File storage & retrieval', 'Automated backup syncing', 'Document indexing'],
    color: 'text-amber-600',
    bg: 'bg-amber-50',
    border: 'border-amber-100',
    fields: [
      { id: 'token', label: 'Access Token', type: 'password', help: 'Google OAuth Token', required: true }
    ],
    defaultTools: ['Upload File', 'Search Files', 'Create Folder', 'Delete File']
  },
  {
    id: 'google-tasks',
    name: 'Google Tasks',
    category: 'Productivity',
    type: 'google-tasks',
    description: 'Create, update, and manage personal and team task lists directly with task due dates and descriptions.',
    icon: 'https://cdn.activepieces.com/pieces/google-tasks.png',
    credentialType: 'OAuth2 Access Token',
    instructions: 'Provide a Google OAuth Access Token with tasks scopes.',
    popularUseCases: ['To-do list automation', 'Follow-up task creation', 'Project item tracking'],
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
    fields: [
      { id: 'token', label: 'Access Token', type: 'password', help: 'Google OAuth Token', required: true }
    ],
    defaultTools: ['Create Task', 'Get Tasks', 'Complete Task', 'Delete Task']
  },
  {
    id: 'calendly',
    name: 'Calendly',
    category: 'Productivity',
    type: 'calendly',
    description: 'Manage scheduled meetings, get invitee responses, and automate appointment workflows.',
    icon: 'https://cdn.activepieces.com/pieces/calendly.png',
    credentialType: 'Personal Access Token',
    instructions: 'Provide a Calendly Personal Access Token from Integrations > API & Webhooks.',
    popularUseCases: ['Meeting synchronization', 'Invitee data capture'],
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
    fields: [
      { id: 'token', label: 'Personal Access Token', type: 'password', help: 'Calendly API Token', required: true }
    ],
    defaultTools: ['Get Event Details', 'List Scheduled Events', 'Get Invitee']
  },
  {
    id: 'wordpress',
    name: 'WordPress',
    category: 'Productivity',
    type: 'wordpress',
    description: 'Create blog posts, update pages, manage media attachments, retrieve post categories, and draft SEO articles.',
    icon: 'https://cdn.activepieces.com/pieces/wordpress.png',
    credentialType: 'Application Password',
    instructions: 'Provide your WordPress Site URL, Username, and Application Password from Users > Profile > Application Passwords.',
    popularUseCases: ['Automated blog publishing', 'Content drafting', 'CMS updates'],
    color: 'text-slate-700',
    bg: 'bg-slate-50',
    border: 'border-slate-200',
    fields: [
      { id: 'website_url', label: 'Website URL', type: 'text', help: 'https://your-wordpress-site.com', required: true },
      { id: 'username', label: 'Username', type: 'text', help: 'WordPress admin or editor username', required: true },
      { id: 'password', label: 'Application Password', type: 'password', help: 'Generated Application Password', required: true }
    ],
    defaultTools: ['Create Post', 'Update Post', 'Get Post Details', 'Upload Media']
  },
  {
    id: 'sendinblue',
    name: 'Brevo',
    category: 'Marketing & Social',
    type: 'sendinblue',
    description: 'Email, SMS and contact marketing platform, formerly Sendinblue.',
    icon: 'https://cdn.activepieces.com/pieces/brevo.png',
    credentialType: 'API Key / Token',
    instructions: 'Provide your Brevo API Key (xkeysib-...). Obtain it from Brevo > API Keys.',
    popularUseCases: ['Transactional emails', 'SMS marketing campaigns', 'Contact list sync'],
    color: 'text-emerald-700',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    fields: [
      { id: 'apiKey', label: 'API Key', type: 'password', help: 'Your Brevo API Key (xkeysib-...)', required: true }
    ],
    defaultTools: ['Send Transactional Email', 'Create or Update Contact', 'Send SMS', 'List Contacts']
  },

  // --- Customer Support ---
  {
    id: 'zendesk',
    name: 'Zendesk',
    category: 'Customer Support',
    type: 'zendesk',
    description: 'Create, search, update support tickets, add internal notes, and manage support user profiles.',
    icon: 'https://cdn.activepieces.com/pieces/zendesk.png',
    credentialType: 'API Token & Subdomain',
    instructions: 'Provide your Zendesk Subdomain, Agent Email, and API Token.',
    popularUseCases: ['AI first-response drafting', 'Ticket routing & escalation', 'Customer sentiment tracking'],
    color: 'text-teal-600',
    bg: 'bg-teal-50',
    border: 'border-teal-100',
    fields: [
      { id: 'subdomain', label: 'Subdomain', type: 'text', help: 'your-subdomain', required: true },
      { id: 'email', label: 'Agent Email', type: 'text', help: 'agent@company.com', required: true },
      { id: 'token', label: 'API Token', type: 'password', help: 'Zendesk API Token', required: true }
    ],
    defaultTools: ['Create Ticket', 'Update Ticket', 'Search Tickets', 'Add Internal Note']
  },
  {
    id: 'intercom',
    name: 'Intercom',
    category: 'Customer Support',
    type: 'intercom',
    description: 'Access conversation histories, reply to customer chats, search user profiles, and tag tickets.',
    icon: 'https://cdn.activepieces.com/pieces/intercom.png',
    credentialType: 'Access Token',
    instructions: 'Provide an Intercom Access Token from the Intercom Developer Hub.',
    popularUseCases: ['Live chat triage', 'User engagement tracking', 'Support bot integration'],
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
    fields: [
      { id: 'token', label: 'Access Token', type: 'password', help: 'dG9rZW46...', required: true }
    ],
    defaultTools: ['Send Message', 'Get Conversation', 'Create Contact', 'Add Tag']
  },
  {
    id: 'freshdesk',
    name: 'Freshdesk',
    category: 'Customer Support',
    type: 'freshdesk',
    description: 'Manage helpdesk tickets, customer contacts, agent assignments, and status transitions.',
    icon: 'https://cdn.activepieces.com/pieces/freshdesk.png',
    credentialType: 'Domain & API Key',
    instructions: 'Provide your Freshdesk Domain (e.g. yourcompany.freshdesk.com) and API Key from Profile Settings.',
    popularUseCases: ['Helpdesk automation', 'Priority escalation', 'SLA monitoring'],
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    border: 'border-emerald-100',
    fields: [
      { id: 'domain', label: 'Domain', type: 'text', help: 'your-company.freshdesk.com', required: true },
      { id: 'token', label: 'API Key', type: 'password', help: 'Your Freshdesk API Key', required: true }
    ],
    defaultTools: ['Get Tickets', 'Get Contact from ID', 'Get Ticket Status', 'Get Freshdesk Contacts', 'Get All Tickets By Status']
  },

  // --- Marketing & Social ---
  {
    id: 'mailchimp',
    name: 'Mailchimp',
    category: 'Marketing & Social',
    type: 'mailchimp',
    description: 'Add campaign subscribers, update audience tags, send campaigns, and track click metrics.',
    icon: 'https://cdn.activepieces.com/pieces/mailchimp.png',
    credentialType: 'API Key & Server Prefix',
    instructions: 'Provide your Mailchimp API Key (e.g. key-us12) and Server Prefix (us12).',
    popularUseCases: ['Newsletter subscription automation', 'Segment tagging', 'Campaign tracking'],
    color: 'text-amber-600',
    bg: 'bg-amber-50',
    border: 'border-amber-100',
    fields: [
      { id: 'apiKey', label: 'API Key', type: 'password', help: 'xxx-us12', required: true },
      { id: 'serverPrefix', label: 'Data Center Prefix', type: 'text', help: 'us12', required: true }
    ],
    defaultTools: ['Add Member to List', 'Update Member', 'Create Campaign', 'Send Campaign']
  },
  {
    id: 'instagram-business',
    name: 'Instagram for Business',
    category: 'Marketing & Social',
    type: 'instagram-business',
    description: 'Publish photos, read user comments, track post impressions, and engage with followers.',
    icon: 'https://cdn.simpleicons.org/instagram/E4405F',
    credentialType: 'Page Access Token',
    instructions: 'Provide a Meta Page Access Token with instagram_basic and instagram_content_publish scopes.',
    popularUseCases: ['Social publishing', 'Comment moderation', 'Engagement analytics'],
    color: 'text-pink-600',
    bg: 'bg-pink-50',
    border: 'border-pink-100',
    fields: [
      { id: 'token', label: 'Page Access Token', type: 'password', help: 'Meta Access Token', required: true }
    ],
    defaultTools: ['Publish Photo', 'Publish Video / Reel', 'Get User Insights']
  },
  {
    id: 'facebook-pages',
    name: 'Facebook Pages',
    category: 'Marketing & Social',
    type: 'facebook-pages',
    description: 'Post page updates, monitor page interactions, manage scheduled posts, and read reviews.',
    icon: 'https://cdn.simpleicons.org/facebook/1877F2',
    credentialType: 'Page Access Token',
    instructions: 'Provide a Facebook Page Access Token with pages_manage_posts scopes.',
    popularUseCases: ['Multi-platform broadcasting', 'Page post automation', 'Social sentiment'],
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
    fields: [
      { id: 'token', label: 'Page Access Token', type: 'password', help: 'EAAB...', required: true }
    ],
    defaultTools: ['Create Page Post', 'Upload Photo to Page', 'Get Page Insights']
  },

  // --- Custom & Core ---
  {
    id: 'custom-webhook',
    name: 'Custom Webhook Tool',
    category: 'Custom & Core',
    type: 'custom_webhook',
    description: 'Create a custom HTTP webhook tool with arbitrary headers, query parameters, and dynamic templates.',
    icon: 'https://cdn.activepieces.com/pieces/http.png',
    credentialType: 'Custom URL',
    instructions: 'Set up an HTTP webhook endpoint to invoke on behalf of the agent.',
    popularUseCases: ['Internal microservices', 'Custom webhooks', '3rd-party REST triggers'],
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
    fields: [
      { id: 'url', label: 'Endpoint URL', type: 'text', help: 'https://api.yourdomain.com/endpoint', required: true }
    ],
    defaultTools: ['Execute Webhook']
  },
  {
    id: 'custom-mcp',
    name: 'MCP Client Tool',
    category: 'Custom & Core',
    type: 'custom_mcp',
    description: 'Connect to any remote Model Context Protocol (MCP) server via SSE or HTTP Stream transport.',
    icon: 'https://img.icons8.com/color/48/000000/server.png',
    credentialType: 'Server Endpoint URL',
    instructions: 'Enter the remote MCP server URL (e.g. https://mcp.company.internal/sse).',
    popularUseCases: ['Remote MCP Server bridging', 'Gateway proxying', 'Cross-service tool execution'],
    color: 'text-purple-600',
    bg: 'bg-purple-50',
    border: 'border-purple-100',
    fields: [
      { id: 'url', label: 'MCP Server Endpoint URL', type: 'text', placeholder: 'https://.../mcp or https://.../sse', help: 'Enter the remote MCP server endpoint URL (Streamable HTTP or SSE)', required: true },
      { 
        id: 'transportType', 
        label: 'Transport Type', 
        type: 'select', 
        options: [
          { label: 'Streamable HTTP (Recommended)', value: 'http' },
          { label: 'Server-Sent Events (SSE)', value: 'sse' },
          { label: 'Stateless HTTP (JSON-RPC POST)', value: 'http' }
        ],
        defaultValue: 'http',
        help: 'Streamable HTTP is recommended for MCP servers with OAuth 2.1'
      },
      { id: 'bearerToken', label: 'Bearer Token (Optional)', type: 'password', help: 'Optional auth token' }
    ],
    defaultTools: ['Connect Remote Tools']
  },
  {
    id: 'import-server-json',
    name: 'Import server.json (MCP)',
    category: 'Custom & Core',
    type: 'import_server_json',
    description: 'Import a standard Model Context Protocol server.json configuration file.',
    icon: 'https://img.icons8.com/color/48/000000/json.png',
    credentialType: 'None',
    instructions: 'Upload or paste a standard Model Context Protocol server.json file.',
    popularUseCases: ['Standard MCP importing', 'Server replication'],
    color: 'text-orange-500',
    bg: 'bg-orange-50',
    border: 'border-orange-100',
    fields: [
      {
        id: 'serverJson',
        label: 'server.json Content',
        type: 'textarea',
        placeholder: '{\n  "mcpServers": {\n    "everything": {\n      "command": "npx",\n      "args": ["-y", "@modelcontextprotocol/server-everything"]\n    }\n  }\n}',
        help: 'Paste the contents of a Model Context Protocol server.json file or upload a file.',
        required: true
      }
    ],
    defaultTools: ['Import Configuration']
  }
];

export const ALL_INTEGRATION_CATEGORIES = [
  'All integrations',
  'AI & Models',
  'Communication',
  'Productivity',
  'CRM & Payments',
  'Customer Support',
  'Developer & DevOps',
  'Marketing & Social',
  'Custom & Core'
];

export function getIntegrationById(id: string): IntegrationDefinition | undefined {
  const normId = (id || '').toLowerCase().trim();
  return INTEGRATIONS_REGISTRY.find(i => 
    i.id.toLowerCase() === normId || 
    i.type.toLowerCase() === normId ||
    i.name.toLowerCase() === normId
  );
}

export function getIntegrationByName(name: string): IntegrationDefinition | undefined {
  const norm = (name || '').toLowerCase().trim();
  return INTEGRATIONS_REGISTRY.find(i => 
    i.name.toLowerCase() === norm || 
    i.id.toLowerCase() === norm ||
    i.type.toLowerCase() === norm
  );
}

export function getIntegrationConfig(nameOrId: string): any {
  const intg = getIntegrationById(nameOrId) || getIntegrationByName(nameOrId);
  if (!intg) return null;
  return {
    icon: intg.icon,
    color: intg.color || 'text-slate-700',
    bg: intg.bg || 'bg-slate-50',
    border: intg.border || 'border-slate-100',
    fields: intg.fields,
    credentialType: intg.credentialType,
    instructions: intg.instructions,
    tools: intg.defaultTools,
    popularUseCases: intg.popularUseCases
  };
}
