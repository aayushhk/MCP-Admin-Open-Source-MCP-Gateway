import React, { useState, useEffect, useRef } from 'react';
import { TutorialModal } from '../ui/Modals/TutorialModal';
import { PlayCircle, Bell, Braces, ShieldAlert, Clock, Check, X, Sparkles, Settings, UserCheck, Link, LifeBuoy } from 'lucide-react';
import { DynamicVariablesModal } from '../ui/Modals/DynamicVariablesModal';
import { HumanAndAIInputModal } from '../automations/HumanAndAIInputModal';
import { ViewType } from './Sidebar';
import type { PendingHumanInput } from '../../types';
import { SupportModal } from '../ui/Modals/SupportModal';

const VIEW_METADATA: Record<ViewType, { category: string; title: string }> = {
  'agents': { category: 'Core Mesh', title: 'AI Agents Studio' },
  'overview': { category: 'Core Mesh', title: 'Tools & Integrations' },
  'mcp': { category: 'Core Mesh', title: 'MCP Servers' },
  'web-search': { category: 'Core Mesh', title: 'Deep Web Search' },
  'tools': { category: 'Core Mesh', title: 'Tools & Integrations' },
  'knowledge-bases': { category: 'Core Mesh', title: 'Knowledge Bases' },
  'automations': { category: 'Core Mesh', title: 'Automations' },
  'mcp-ai': { category: 'Agent Sandbox', title: 'MCP AI' },
  'vault': { category: 'Security & Governance', title: 'Security Vault' },
  'approvals': { category: 'Security & Governance', title: 'Pending Approvals' },
  'rules': { category: 'Security & Governance', title: 'Approval Rules' },
  'audit': { category: 'Security & Governance', title: 'Audit Logs' },
  'mcp-logs': { category: 'Security & Governance', title: 'MCP Execution Logs' },
  'api-docs': { category: 'Developer Gateway', title: 'API Documentation' },
  'admin': { category: 'System', title: 'System' },
  'analytics': { category: 'Metrics & Telemetry', title: 'Lifetime Analytics' },
  'settings': { category: 'System', title: 'Settings' },
  'api-keys': { category: 'System', title: 'API Keys & OAuth' },
  'privacy-settings': { category: 'System', title: 'Privacy & Retention' },
};

const HumanInputNotificationItem: React.FC<{
  inputReq: PendingHumanInput;
  onOpenModal: (req: PendingHumanInput) => void;
  onReject: (id: string) => void;
}> = ({ inputReq, onOpenModal, onReject }) => {
  const [timeLeft, setTimeLeft] = useState<number>(inputReq.remainingSeconds ?? inputReq.ttlSeconds ?? 60);

  useEffect(() => {
    const created = new Date(inputReq.timestamp || inputReq.createdAt || Date.now()).getTime();
    const ttl = inputReq.ttlSeconds || 60;
    const expires = created + ttl * 1000;

    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.floor((expires - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) clearInterval(interval);
    }, 1000);



  return () => clearInterval(interval);
  }, [inputReq]);

  const isExpired = timeLeft <= 0;

  return (
    <div className="p-4 border-b border-amber-100 last:border-0 bg-amber-50/50 hover:bg-amber-50/90 transition-colors">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <span className="p-1 rounded-md bg-amber-500 text-white">
            <UserCheck className="w-3.5 h-3.5" />
          </span>
          <span className="font-bold text-xs text-amber-950">Human Input Needed</span>
        </div>
        <div className={`flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
          isExpired ? 'bg-slate-200 text-slate-600' : 'bg-amber-200/80 text-amber-900'
        }`}>
          <Clock className="w-3 h-3" />
          {isExpired ? 'EXPIRED' : `${timeLeft}s`}
        </div>
      </div>
      <p className="text-xs text-slate-700 mb-1">
        <span className="font-bold text-slate-900">{inputReq.agentName || 'AI Agent'}</span> asks for inputs in <span className="font-semibold text-amber-800">{inputReq.automationName || 'Automation'}</span> ({inputReq.stepName})
      </p>
      <div className="text-[11px] text-slate-500 font-mono mb-3 bg-white/80 p-1.5 rounded-md border border-amber-200/60">
        Fields: {inputReq.fields.map(f => f.key || f.name).join(', ')}
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => onReject(inputReq.id)}
          disabled={isExpired}
          className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 rounded-lg text-xs font-medium transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" /> Dismiss
        </button>
        <button
          onClick={() => onOpenModal(inputReq)}
          disabled={isExpired}
          className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
        >
          <UserCheck className="w-3.5 h-3.5" /> Answer Now
        </button>
      </div>
    </div>
  );
};

const NotificationItem: React.FC<{ task: any, onApprove: () => void, onReject: () => void }> = ({ task, onApprove, onReject }) => {
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  useEffect(() => {
    if (task.payload?.__responseMode === 'ttd' && task.payload?.__ttl) {
      const ttl = parseInt(task.payload.__ttl, 10);
      const createdTime = new Date(task.timestamp).getTime();
      const endTime = createdTime + (ttl * 1000);
      
      const updateTimer = () => {
        const now = Date.now();
        const remaining = Math.max(0, Math.floor((endTime - now) / 1000));
        setTimeLeft(remaining);
      };
      
      updateTimer();
      const int = setInterval(updateTimer, 1000);
      return () => clearInterval(int);
    }
  }, [task]);

  return (
    <div className="p-4 border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-500" />
          <span className="font-semibold text-xs text-slate-800">Approval Required</span>
          {task.riskLevel && (
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
              task.riskLevel === 'HIGH' ? 'bg-rose-100 text-rose-700' : task.riskLevel === 'MEDIUM' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
            }`}>
              {task.riskLevel}
            </span>
          )}
        </div>
        {timeLeft !== null && (
          <div className={`flex items-center gap-1.5 text-[10px] font-medium px-2 py-0.5 rounded-full ${timeLeft < 10 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
            <Clock className="w-3 h-3" />
            {timeLeft}s
          </div>
        )}
      </div>
      <p className="text-xs text-slate-600 mb-3">
        <span className="font-medium text-slate-900">{task.agentName}</span> wants to use <span className="font-mono bg-slate-100 px-1 py-0.5 rounded text-blue-600">{task.toolName}</span>
      </p>
      <div className="flex gap-2">
        <button onClick={onReject} className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100 rounded text-xs font-medium transition-colors cursor-pointer">
          <X className="w-3.5 h-3.5" /> Reject
        </button>
        <button onClick={onApprove} className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 bg-blue-600 text-white hover:bg-blue-700 rounded text-xs font-medium transition-colors cursor-pointer">
          <Check className="w-3.5 h-3.5" /> Approve
        </button>
      </div>
    </div>
  );
};

export interface HeaderProps {
  onViewChange?: (view: ViewType) => void;
  currentView?: ViewType;
  onToggleSystemBot?: () => void;
  onTogglePendingApprovals?: () => void;
}

function DbNotificationItem({
  notification,
  onDelete,
}: {
  notification: any;
  onDelete: () => void;
}) {
  return (
    <div className="p-3 bg-white border border-slate-200 hover:bg-slate-50/50 rounded-lg shadow-sm relative transition-all">
      <button
        onClick={onDelete}
        className="absolute top-2 right-2 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
        title="Delete"
        aria-label="Delete notification"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-2 mb-1.5">
        <span className="p-1 rounded-md bg-slate-100 text-slate-600">
          <Bell className="w-3.5 h-3.5" />
        </span>
        <h4 className="text-sm font-bold text-slate-900 pr-4">{notification.title}</h4>
      </div>

      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{notification.description || notification.message}</p>

      {notification.link && (
        <a href={notification.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 mt-2 hover:underline">
          <Link className="w-3 h-3" /> {notification.linkText || 'Learn More'}
        </a>
      )}

      <div className="text-[10px] text-slate-400 mt-2">{new Date(notification.createdAt).toLocaleString()}</div>
    </div>
  );
}

export function Header({ onViewChange, currentView = 'tools', onToggleSystemBot, onTogglePendingApprovals }: HeaderProps) {
  const [isDynamicVarsOpen, setIsDynamicVarsOpen] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  const [tasks, setTasks] = useState<any[]>([]);
  const [pendingHumanInputs, setPendingHumanInputs] = useState<PendingHumanInput[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const prevNotifCountRef = useRef(0);
  const [activeHumanInputModal, setActiveHumanInputModal] = useState<PendingHumanInput | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const viewMeta = VIEW_METADATA[currentView] || { category: 'Control Plane', title: 'Dashboard' };

  const getHeaders = () => ({
    'Content-Type': 'application/json',
  });

  const handleDeleteDbNotification = async (id: string) => {
    try {
      const res = await fetch(`/api/notifications/${id}`, {
        method: 'DELETE',
        headers: getHeaders()
      });
      if (res.ok) {
        setNotifications(notifications.filter(n => n.id !== id));
      }
    } catch {}
  };

  useEffect(() => {
    const handleOpenTutorialEvent = () => setIsTutorialOpen(true);
    const handleOpenSupportEvent = () => setIsSupportOpen(true);

    window.addEventListener('open-tutorial-modal', handleOpenTutorialEvent);
    window.addEventListener('open-support-modal', handleOpenSupportEvent);

    return () => {
      window.removeEventListener('open-tutorial-modal', handleOpenTutorialEvent);
      window.removeEventListener('open-support-modal', handleOpenSupportEvent);
    };
  }, []);

  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const [tasksRes, humanRes, notifRes] = await Promise.all([
          fetch('/api/tasks/pending', { headers: getHeaders() }),
          fetch('/api/human-inputs/pending', { headers: getHeaders() }),
          fetch('/api/notifications', { headers: getHeaders() })
        ]);

        if (tasksRes.ok) {
          const tData = await tasksRes.json();
          if (Array.isArray(tData)) setTasks(tData);
        }

        if (humanRes.ok) {
          const hData = await humanRes.json();
          if (Array.isArray(hData)) setPendingHumanInputs(hData);
        }
        
        if (notifRes.ok) {
          const nData = await notifRes.json();
          if (Array.isArray(nData)) {
            setNotifications(nData);
            const total = nData.length + (Array.isArray(humanRes) ? humanRes.length : 0);
            if (total > prevNotifCountRef.current && prevNotifCountRef.current !== 0) {
              const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
              audio.volume = 0.5;
              audio.play().catch(e => console.log('Audio play failed:', e));
            }
            prevNotifCountRef.current = total;
          }
        }
      } catch (e) {}
    };

    fetchNotifications();
    const interval = setInterval(fetchNotifications, 3000);

    const handleOpenHumanInput = (e: any) => {
      if (e.detail) {
        setActiveHumanInputModal(e.detail);
      }
    };

    window.addEventListener('open-human-input', handleOpenHumanInput);
    window.addEventListener('tasks-updated', fetchNotifications);

    return () => {
      clearInterval(interval);
      window.removeEventListener('open-human-input', handleOpenHumanInput);
      window.removeEventListener('tasks-updated', fetchNotifications);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleApprove = async (id: string) => {
    try {
      await fetch(`/api/tasks/${id}/approve`, { 
        method: 'POST',
        headers: getHeaders()
      });
      setTasks(prev => prev.filter(t => t.id !== id));
    } catch (e) {}
  };

  const handleReject = async (id: string) => {
    try {
      await fetch(`/api/tasks/${id}/reject`, { 
        method: 'POST',
        headers: getHeaders()
      });
      setTasks(prev => prev.filter(t => t.id !== id));
    } catch (e) {}
  };

  const handleRejectHumanInput = async (id: string) => {
    try {
      await fetch(`/api/human-inputs/${id}/reject`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ reason: 'User dismissed notification' })
      });
      setPendingHumanInputs(prev => prev.filter(h => h.id !== id));
    } catch (e) {}
  };

  const handleSubmitHumanInput = async (values: Record<string, any>) => {
    if (!activeHumanInputModal) return;
    try {
      await fetch(`/api/human-inputs/${activeHumanInputModal.id}/submit`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ values })
      });
      setPendingHumanInputs(prev => prev.filter(h => h.id !== activeHumanInputModal.id));
      setActiveHumanInputModal(null);
    } catch (e) {
      console.error('Failed to submit human input:', e);
    }
  };

  const totalNotifications = notifications.length + pendingHumanInputs.length;
  const unreadCount = notifications.length + pendingHumanInputs.length;

  return (
    <>
      <header className="h-16 bg-white border-b border-slate-200/80 px-6 flex items-center justify-between sticky top-0 z-30 shadow-xs">
        {/* Dynamic Breadcrumbs & Page Heading */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-sm font-bold text-slate-900 truncate">
              {viewMeta.title}
            </h1>
            <span className="hidden xl:inline-flex items-center gap-1.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200/60 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Online
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          {/* Live Human Input Alert Badge if pending asks exist */}
          {pendingHumanInputs.length > 0 && (
            <button
              onClick={() => setActiveHumanInputModal(pendingHumanInputs[0])}
              className="p-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-xs animate-bounce transition-all cursor-pointer relative"
              title={`${pendingHumanInputs.length} Human Input${pendingHumanInputs.length > 1 ? 's' : ''} Needed`}
            >
              <UserCheck className="w-5 h-5" />
              <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full border border-white">
                {pendingHumanInputs.length}
              </span>
            </button>
          )}

          <button 
            onClick={onToggleSystemBot}
            className="p-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs transition-all cursor-pointer"
            title="System Bot"
          >
            <Sparkles className="w-5 h-5" />
          </button>

          {onTogglePendingApprovals && (
            <button 
              onClick={onTogglePendingApprovals}
              className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl border border-rose-200 transition-all cursor-pointer relative"
              title="Pending Approvals"
            >
              <ShieldAlert className="w-5 h-5" />
              {tasks.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full border border-white">
                  {tasks.length}
                </span>
              )}
            </button>
          )}
          
          <button 
            onClick={() => setIsDynamicVarsOpen(true)}
            className="p-2 bg-slate-100 hover:bg-purple-50 text-purple-600 hover:text-purple-700 rounded-xl border border-slate-200/80 hover:border-purple-200 transition-all cursor-pointer"
            title="Dynamic Variables"
          >
            <Braces className="w-5 h-5" />
          </button>
          
          <div className="relative" ref={dropdownRef}>
            <button 
              onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
              aria-label="Notifications"
              title="Notifications"
              className={`p-2 transition-colors rounded-lg relative ${isNotificationsOpen ? 'bg-slate-100 text-slate-800' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50'}`}
            >
              <Bell className="w-5 h-5" />
              {totalNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-rose-500 rounded-full border-2 border-white animate-pulse"></span>
              )}
            </button>
            
            {isNotificationsOpen && (
              <>
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-[99998]" onClick={() => setIsNotificationsOpen(false)}></div>
                <div className="fixed top-0 right-0 h-full w-96 bg-white border-l border-slate-200 shadow-2xl z-[99999] flex flex-col transform transition-transform">
                  <div className="px-4 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                    <h3 className="text-lg font-bold text-slate-800">Notifications</h3>
                    <button onClick={() => setIsNotificationsOpen(false)} className="p-1 hover:bg-slate-200 rounded-full cursor-pointer text-slate-500">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {totalNotifications === 0 ? (
                      <div className="text-center py-12 text-slate-500">
                        <Bell className="w-8 h-8 mx-auto text-slate-300 mb-3" />
                        <p>No new notifications</p>
                      </div>
                    ) : (
                      <>
                        {pendingHumanInputs.map(inputReq => (
                          <HumanInputNotificationItem key={inputReq.id} inputReq={inputReq} onOpenModal={(req) => { setIsNotificationsOpen(false); setActiveHumanInputModal(req); }} onReject={handleRejectHumanInput} />
                        ))}
                        {tasks.map(task => (
                          <NotificationItem key={task.id} task={task} onApprove={() => handleApprove(task.id)} onReject={() => handleReject(task.id)} />
                        ))}
                        {notifications.map(notif => (
                          <DbNotificationItem
                            key={notif.id}
                            notification={notif}
                            onDelete={() => handleDeleteDbNotification(notif.id)}
                          />
                        ))}
                      </>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="h-8 w-px bg-slate-200 mx-1"></div>

          <button
            onClick={() => setIsTutorialOpen(true)}
            className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl border border-transparent hover:border-indigo-200 transition-all cursor-pointer"
            title="Tutorial"
            aria-label="Tutorial"
          >
            <PlayCircle className="w-5 h-5" />
          </button>

          <button
            onClick={() => setIsSupportOpen(true)}
            className="p-2 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl border border-transparent hover:border-emerald-200 transition-all cursor-pointer"
            title="Help & Resources"
            aria-label="Help & Resources"
          >
            <LifeBuoy className="w-5 h-5" />
          </button>

          <button
            onClick={() => onViewChange?.('settings')}
            className={`p-2 rounded-xl border transition-all cursor-pointer ${
              currentView === 'settings' || currentView === 'api-keys' || currentView === 'privacy-settings'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
            }`}
            title="Settings"
            aria-label="Settings"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Real-time Human Input Modal */}
      {activeHumanInputModal && (
        <HumanAndAIInputModal
          isOpen={true}
          onClose={() => setActiveHumanInputModal(null)}
          title={`Human Input Request: ${activeHumanInputModal.automationName || 'Live Automation'}`}
          subtitle={`AI Agent (${activeHumanInputModal.agentName || 'Agent'}) is waiting for your response to execute step "${activeHumanInputModal.stepName}".`}
          pendingHumanInput={activeHumanInputModal}
          mode="live"
          onSubmit={handleSubmitHumanInput}
        />
      )}

      <DynamicVariablesModal isOpen={isDynamicVarsOpen} onClose={() => setIsDynamicVarsOpen(false)} />
      <TutorialModal isOpen={isTutorialOpen} onClose={() => setIsTutorialOpen(false)} />
      <SupportModal isOpen={isSupportOpen} onClose={() => setIsSupportOpen(false)} />
    </>
  );
}
