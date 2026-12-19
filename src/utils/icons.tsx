import React, { useState } from 'react';
import { Search, Server, Users, Network, Database, Globe, Wrench, Zap } from 'lucide-react';
import { getIntegrationById, getIntegrationByName, INTEGRATIONS_REGISTRY } from '../data/integrationsRegistry';

const FallbackIcon = ({ src, alt, fallback, className = "w-5 h-5 object-contain" }: { src: string, alt: string, fallback: React.ReactNode, className?: string }) => {
  const [error, setError] = useState(false);
  if (error) return <>{fallback}</>;
  return (
    <img 
      src={src} 
      className={className} 
      alt={alt} 
      referrerPolicy="no-referrer"
      onError={() => setError(true)} 
    />
  );
};

export const getIntegrationIcon = (name: string, type?: string, logoUrl?: string, className: string = "w-5 h-5 object-contain") => {
  const fallbackIcon = () => {
    if (type === 'webhook') return <Wrench className="w-5 h-5 text-blue-500" />;
    if (type === 'mcp') return <Network className="w-5 h-5 text-purple-500" />;
    if (type === 'integration' || type === 'activepieces_app' || type === 'activepieces') return <Zap className="w-5 h-5 text-amber-500" />;
    return <Server className="w-5 h-5 text-slate-700" />;
  };

  if (logoUrl) {
    return <FallbackIcon src={logoUrl} alt={name} fallback={fallbackIcon()} className={className} />;
  }

  const cleanName = (name || '').toLowerCase().trim();

  // Try direct or fuzzy match against registry
  const intg = getIntegrationByName(name) || getIntegrationById(name) || 
    INTEGRATIONS_REGISTRY.find(i => {
      const iName = i.name.toLowerCase();
      const iId = i.id.toLowerCase();
      return cleanName.includes(iName) || cleanName.includes(iId);
    });

  if (intg && intg.icon) {
    return <FallbackIcon src={intg.icon} alt={intg.name} fallback={fallbackIcon()} className={className} />;
  }

  // Brand pattern checks
  if (cleanName.includes('github')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/github.png" alt="GitHub" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('wordpress')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/wordpress.png" alt="WordPress" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('slack')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/slack.png" alt="Slack" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('hubspot')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/hubspot.png" alt="HubSpot" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('salesforce')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/salesforce.png" alt="Salesforce" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('twilio')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/twilio.png" alt="Twilio" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('google-calendar') || cleanName.includes('google calendar')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/google-calendar.png" alt="Google Calendar" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('zendesk')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/zendesk.png" alt="Zendesk" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('mailchimp')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/mailchimp.png" alt="Mailchimp" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('jira')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/jira.png" alt="Jira" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('stripe')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/stripe.png" alt="Stripe" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('calendly')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/calendly.png" alt="Calendly" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('intercom')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/intercom.png" alt="Intercom" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('google-sheet') || cleanName.includes('google sheet') || cleanName.includes('spreadsheet')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/google-sheets.png" alt="Google Sheets" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('google-drive') || cleanName.includes('google drive')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/google-drive.png" alt="Google Drive" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('google-doc') || cleanName.includes('google doc')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/google-docs.png" alt="Google Docs" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('google-task') || cleanName.includes('google task')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/google-tasks.png" alt="Google Tasks" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('google-contact') || cleanName.includes('google contact')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/google-contacts.png" alt="Google Contacts" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('gmail')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/gmail.png" alt="Gmail" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('google') || cleanName.includes('gemini')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/google-gemini.png" alt="Google" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('pinecone')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/pinecone.png" alt="Pinecone" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('qdrant')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/qdrant.png" alt="Qdrant" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('freshdesk')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/freshdesk.png" alt="Freshdesk" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('exa')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/exa.png" alt="Exa" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('openai') || cleanName.includes('chatgpt')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/openai.png" alt="OpenAI" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('claude') || cleanName.includes('anthropic')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/claude.png" alt="Anthropic Claude" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('notion')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/notion.png" alt="Notion" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('linear')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/linear.png" alt="Linear" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('airtable')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/airtable.png" alt="Airtable" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('trello')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/trello.png" alt="Trello" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('asana')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/asana.png" alt="Asana" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('instagram')) return <FallbackIcon src="https://cdn.simpleicons.org/instagram/E4405F" alt="Instagram" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('facebook')) return <FallbackIcon src="https://cdn.simpleicons.org/facebook/1877F2" alt="Facebook" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('supabase')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/supabase.png" alt="Supabase" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('discord')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/discord.png" alt="Discord" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('telegram')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/telegram-bot.png" alt="Telegram" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('apollo')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/apollo.png" alt="Apollo" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('brevo') || cleanName.includes('sendinblue')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/brevo.png" alt="Brevo" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('smtp')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/smtp.png" alt="SMTP" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('shopify')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/shopify.png" alt="Shopify" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('gitlab')) return <FallbackIcon src="https://cdn.activepieces.com/pieces/gitlab.png" alt="GitLab" fallback={fallbackIcon()} className={className} />;
  if (cleanName.includes('postman')) return <FallbackIcon src="https://cdn.simpleicons.org/postman/FF6C37" alt="Postman" fallback={fallbackIcon()} className={className} />;

  if (type === 'integration' || type === 'activepieces_app' || type === 'activepieces' || type?.startsWith('@activepieces/')) {
    const baseName = cleanName.split(/\s+[–—-]\s+/)[0].trim();
    const pieceClean = baseName.replace(/^@activepieces\/piece-/, '').replace(/^piece-/, '').replace(/^ap_/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
    const defaultLogoUrl = `https://cdn.activepieces.com/pieces/${pieceClean}.png`;
    return <FallbackIcon src={defaultLogoUrl} alt={name} fallback={fallbackIcon()} className={className} />;
  }

  return fallbackIcon();
};

export const getTypeIcon = (type: string, integrationName: string = '') => {
  if (type === 'integration' || type === 'activepieces_app' || type === 'activepieces' || type?.startsWith('@activepieces/')) {
    return getIntegrationIcon(integrationName, type);
  }
  if (type === 'webhook') return <Wrench className="w-5 h-5 text-blue-500" />;
  if (type === 'mcp') return <Network className="w-5 h-5 text-purple-500" />;
  if (type === 'kb' || type === 'knowledge-base') return <Database className="w-5 h-5 text-indigo-500" />;
  
  return <Server className="w-5 h-5 text-slate-700" />;
};
