import React, { useState, useEffect } from 'react';
import { Send, AlertTriangle, ExternalLink, CheckCircle2, RefreshCw } from 'lucide-react';

export function TelegramStatusAlert() {
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const fetchStatus = async () => {
    try {
      const res = await fetch('/api/telegram/status', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
      }
    } catch (e) {
      // Suppress transient network errors during background polling
    }
  };

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 30000); // Poll every 3.5 seconds
    return () => clearInterval(interval);
  }, []);

  if (!status || !status.configured || !status.hasTelegramRules || status.unresolvedCount === 0) {
    return null;
  }

  const handleOpenTelegram = () => {
    const url = status.helloUrl || (status.botUsername ? `https://t.me/${status.botUsername}?start=hello` : null);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const inactiveRules = status.rulesStatus ? status.rulesStatus.filter((r: any) => !r.active) : [];

  return (
    <div className="bg-amber-500 text-slate-950 px-4 py-3 shadow-md transition-all duration-300">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-600/30 rounded-lg shrink-0">
            <AlertTriangle className="w-5 h-5 text-slate-950" />
          </div>
          <div className="text-sm font-medium">
            <span className="font-bold">Telegram Action Required:</span> Telegram approval rule is applied
            {inactiveRules.length > 0 && inactiveRules[0].telegramPhone ? (
              <span> for <code className="bg-amber-600/30 px-1.5 py-0.5 rounded font-mono font-bold text-xs">{inactiveRules[0].telegramPhone}</code></span>
            ) : null}, but no active Chat ID was found or it has expired.
            <span className="block sm:inline text-xs opacity-90 sm:ml-1">
              Initiate conversation with the bot so approvals can be sent to you.
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
          <button
            onClick={async () => {
              setLoading(true);
              await fetchStatus();
              setLoading(false);
            }}
            className="p-2 hover:bg-amber-600/30 rounded-lg text-slate-950 transition-colors"
            title="Refresh Chat ID status"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          
          <button
            onClick={handleOpenTelegram}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-950 text-white hover:bg-slate-900 rounded-lg text-xs font-semibold shadow-sm transition-all transform hover:scale-[1.02]"
          >
            <Send className="w-3.5 h-3.5 text-purple-400" />
            <span>Open Bot in Telegram (Hello)</span>
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </button>
        </div>
      </div>
    </div>
  );
}
