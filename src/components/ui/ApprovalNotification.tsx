import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Check, 
  X, 
  Clock, 
  ShieldAlert, 
  UserCheck, 
  Bell, 
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';

export interface ToastItem {
  id: string;
  type: 'approval' | 'human_input' | 'notification' | 'custom';
  title: string;
  subtitle?: string;
  body?: string;
  riskLevel?: 'HIGH' | 'MEDIUM' | 'LOW';
  data?: any;
  link?: string;
  linkText?: string;
  createdAt: number;
}

export function ApprovalNotification() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initialSyncRef = useRef<boolean>(false);

  const getHeaders = useCallback(() => ({
    'Content-Type': 'application/json',
  }), []);

  const addToast = useCallback((toast: ToastItem) => {
    if (seenIdsRef.current.has(toast.id)) return;
    seenIdsRef.current.add(toast.id);
    setToasts(prev => [toast, ...prev.filter(t => t.id !== toast.id)].slice(0, 5));
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // Poll for approvals, human inputs, and system notifications
  useEffect(() => {
    let isMounted = true;

    const poll = async () => {
      try {
        const headers = getHeaders();
        const [tasksRes, humanRes, notifRes] = await Promise.allSettled([
          fetch('/api/tasks/pending', { headers }),
          fetch('/api/human-inputs/pending', { headers }),
          fetch('/api/notifications', { headers })
        ]);

        if (!isMounted) return;

        // 1. Pending Approvals
        if (tasksRes.status === 'fulfilled' && tasksRes.value.ok) {
          const tasksData = await tasksRes.value.json().catch(() => []);
          if (Array.isArray(tasksData)) {
            tasksData.forEach((task: any) => {
              const toastId = `approval_${task.id}`;
              if (!seenIdsRef.current.has(toastId)) {
                addToast({
                  id: toastId,
                  type: 'approval',
                  title: 'Approval Request',
                  subtitle: `${task.agentName || 'AI Agent'} wants to execute`,
                  body: task.toolName || 'Sensitive Action',
                  riskLevel: task.riskLevel || 'HIGH',
                  data: task,
                  createdAt: Date.now()
                });
              }
            });
          }
        }

        // 2. Pending Human Inputs
        if (humanRes.status === 'fulfilled' && humanRes.value.ok) {
          const humanData = await humanRes.value.json().catch(() => []);
          if (Array.isArray(humanData)) {
            humanData.forEach((inputReq: any) => {
              const toastId = `human_${inputReq.id}`;
              if (!seenIdsRef.current.has(toastId)) {
                addToast({
                  id: toastId,
                  type: 'human_input',
                  title: 'Human Input Required',
                  subtitle: `${inputReq.agentName || 'AI Agent'} in ${inputReq.automationName || 'Automation'}`,
                  body: inputReq.stepName ? `Step: "${inputReq.stepName}"` : undefined,
                  data: inputReq,
                  createdAt: Date.now()
                });
              }
            });
          }
        }

        // 3. User Notifications (e.g. Free Trial Active, announcements)
        if (notifRes.status === 'fulfilled' && notifRes.value.ok) {
          const notifData = await notifRes.value.json().catch(() => []);
          if (Array.isArray(notifData)) {
            // For the first sync, only toast notifications created within the last 2 hours so we don't spam ancient ones
            const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
            notifData.forEach((notif: any) => {
              const toastId = `notif_${notif.id}`;
              const notifTime = notif.createdAt ? new Date(notif.createdAt).getTime() : Date.now();
              if (!seenIdsRef.current.has(toastId)) {
                if (!initialSyncRef.current && notifTime < twoHoursAgo) {
                  // Mark as seen without toasting ancient entries on initial load
                  seenIdsRef.current.add(toastId);
                  return;
                }
                addToast({
                  id: toastId,
                  type: 'notification',
                  title: notif.title || 'System Notification',
                  body: notif.message || notif.description,
                  link: notif.link,
                  linkText: notif.linkText,
                  data: notif,
                  createdAt: Date.now()
                });
              }
            });
          }
        }

        initialSyncRef.current = true;
      } catch (err) {
        // Blip handled silently
      }
    };

    poll();
    const interval = setInterval(poll, 3000);

    // Custom programmatic toast listener
    const handleCustomToast = (e: any) => {
      if (e.detail) {
        const toastId = e.detail.id || `custom_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        addToast({
          id: toastId,
          type: e.detail.type || 'custom',
          title: e.detail.title || 'Notification',
          subtitle: e.detail.subtitle,
          body: e.detail.body || e.detail.message,
          riskLevel: e.detail.riskLevel,
          link: e.detail.link,
          linkText: e.detail.linkText,
          data: e.detail.data,
          createdAt: Date.now()
        });
      }
    };

    window.addEventListener('show-toast', handleCustomToast);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener('show-toast', handleCustomToast);
    };
  }, [addToast, getHeaders]);

  // Action handlers
  const handleApprove = async (toast: ToastItem) => {
    const taskId = toast.data?.id;
    if (!taskId) return removeToast(toast.id);
    try {
      await fetch(`/api/tasks/${taskId}/approve`, {
        method: 'POST',
        headers: getHeaders()
      });
      window.dispatchEvent(new CustomEvent('tasks-updated'));
    } catch (e) {
      console.error('Approve failed:', e);
    }
    removeToast(toast.id);
  };

  const handleReject = async (toast: ToastItem) => {
    const taskId = toast.data?.id;
    if (!taskId) return removeToast(toast.id);
    try {
      await fetch(`/api/tasks/${taskId}/reject`, {
        method: 'POST',
        headers: getHeaders()
      });
      window.dispatchEvent(new CustomEvent('tasks-updated'));
    } catch (e) {
      console.error('Reject failed:', e);
    }
    removeToast(toast.id);
  };

  const handleAnswerHumanInput = (toast: ToastItem) => {
    if (toast.data) {
      window.dispatchEvent(new CustomEvent('open-human-input', { detail: toast.data }));
    }
    removeToast(toast.id);
  };

  const handleDismissHumanInput = async (toast: ToastItem) => {
    const inputId = toast.data?.id;
    if (inputId) {
      try {
        await fetch(`/api/human-inputs/${inputId}/reject`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ reason: 'Dismissed from toast notification' })
        });
      } catch (e) {}
    }
    removeToast(toast.id);
  };

  const handleDismissNotification = async (toast: ToastItem) => {
    const notifId = toast.data?.id;
    if (notifId) {
      try {
        await fetch(`/api/notifications/${notifId}`, {
          method: 'DELETE',
          headers: getHeaders()
        });
      } catch (e) {}
    }
    removeToast(toast.id);
  };

  if (toasts.length === 0) return null;

  return (
    <div 
      className="fixed top-20 right-6 z-[99999] flex flex-col gap-3 max-w-sm sm:max-w-md w-full pointer-events-none"
      role="region"
      aria-live="polite"
      aria-label="Action Notifications"
    >
      {toasts.map(toast => (
        <ToastCard
          key={toast.id}
          toast={toast}
          onClose={() => removeToast(toast.id)}
          onApprove={() => handleApprove(toast)}
          onReject={() => handleReject(toast)}
          onAnswerInput={() => handleAnswerHumanInput(toast)}
          onDismissInput={() => handleDismissHumanInput(toast)}
          onDismissNotification={() => handleDismissNotification(toast)}
        />
      ))}
    </div>
  );
}

interface ToastCardProps {
  toast: ToastItem;
  onClose: () => void;
  onApprove: () => void;
  onReject: () => void;
  onAnswerInput: () => void;
  onDismissInput: () => void;
  onDismissNotification: () => void;
}

const TOTAL_DURATION_MS = 10000;

function ToastCard({
  toast,
  onClose,
  onApprove,
  onReject,
  onAnswerInput,
  onDismissInput,
  onDismissNotification,
}: ToastCardProps) {
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const startTimeRef = useRef<number>(Date.now());
  const pausedAtElapsedRef = useRef<number>(0);

  useEffect(() => {
    if (isHovered) {
      pausedAtElapsedRef.current = elapsedMs;
      return;
    }

    startTimeRef.current = Date.now() - pausedAtElapsedRef.current;

    const interval = setInterval(() => {
      const current = Date.now() - startTimeRef.current;
      if (current >= TOTAL_DURATION_MS) {
        clearInterval(interval);
        onClose();
      } else {
        setElapsedMs(current);
      }
    }, 50);

    return () => clearInterval(interval);
  }, [isHovered, onClose]);

  const remainingSeconds = Math.max(0, Math.ceil((TOTAL_DURATION_MS - elapsedMs) / 1000));
  const progressPercent = Math.max(0, Math.min(100, 100 - (elapsedMs / TOTAL_DURATION_MS) * 100));

  const getHeaderIcon = () => {
    if (toast.type === 'approval') {
      return <ShieldAlert className={`w-4 h-4 ${toast.riskLevel === 'HIGH' ? 'text-rose-500' : toast.riskLevel === 'MEDIUM' ? 'text-amber-500' : 'text-indigo-500'}`} />;
    }
    if (toast.type === 'human_input') {
      return <UserCheck className="w-4 h-4 text-amber-500" />;
    }
    return <Bell className="w-4 h-4 text-indigo-500" />;
  };

  const getRiskBadge = () => {
    if (!toast.riskLevel) return null;
    if (toast.riskLevel === 'HIGH') {
      return <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200">High Risk</span>;
    }
    if (toast.riskLevel === 'MEDIUM') {
      return <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-200">Med Risk</span>;
    }
    return <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">Low Risk</span>;
  };

  const getProgressBarColor = () => {
    if (toast.type === 'approval') {
      return toast.riskLevel === 'HIGH' ? 'bg-rose-500' : 'bg-indigo-600';
    }
    if (toast.type === 'human_input') return 'bg-amber-500';
    return 'bg-indigo-600';
  };

  return (
    <div 
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="pointer-events-auto bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden transition-all duration-200 flex flex-col relative animate-in slide-in-from-right-8 fade-in hover:shadow-indigo-500/10"
    >
      {/* Toast Header */}
      <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1 rounded-lg bg-white border border-slate-200/60 shadow-2xs shrink-0">
            {getHeaderIcon()}
          </div>
          <span className="font-bold text-xs sm:text-sm text-slate-900 truncate">
            {toast.title}
          </span>
          {getRiskBadge()}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div 
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold transition-colors ${
              remainingSeconds <= 3 ? 'bg-rose-100 text-rose-700 font-extrabold animate-pulse' : 'bg-slate-200/80 text-slate-700'
            }`}
            title="Auto-closing in seconds"
          >
            <Clock className="w-3 h-3" />
            <span>{remainingSeconds}s</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            title="Close (X)"
            aria-label="Close notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Toast Body */}
      <div className="p-4 flex flex-col gap-2">
        {toast.subtitle && (
          <p className="text-xs text-slate-500 font-medium leading-relaxed">
            {toast.subtitle}
          </p>
        )}

        {toast.body && (
          <div className="text-xs text-slate-800 leading-relaxed font-semibold">
            {toast.type === 'approval' ? (
              <span className="font-mono text-xs bg-slate-100 text-indigo-700 px-2 py-1 rounded-md border border-slate-200/60 break-all inline-block">
                {toast.body}
              </span>
            ) : (
              <span>{toast.body}</span>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-2">
          {toast.type === 'approval' ? (
            <>
              <button
                type="button"
                onClick={onReject}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
              >
                <X className="w-3.5 h-3.5" /> Reject
              </button>
              <button
                type="button"
                onClick={onApprove}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md shadow-indigo-600/20"
              >
                <Check className="w-3.5 h-3.5" /> Approve
              </button>
            </>
          ) : toast.type === 'human_input' ? (
            <>
              <button
                type="button"
                onClick={onDismissInput}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
              >
                <X className="w-3.5 h-3.5" /> Dismiss
              </button>
              <button
                type="button"
                onClick={onAnswerInput}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md shadow-amber-600/20"
              >
                <UserCheck className="w-3.5 h-3.5" /> Answer Now
              </button>
            </>
          ) : toast.type === 'notification' ? (
            <>
              {toast.link ? (
                <a
                  href={toast.link}
                  target="_blank"
                  rel="noreferrer"
                  onClick={onClose}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md shadow-indigo-600/20"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> {toast.linkText || 'Open Details'}
                </a>
              ) : null}
              <button
                type="button"
                onClick={onDismissNotification}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Mark Read
              </button>
            </>
          ) : toast.type === 'custom' ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md shadow-indigo-600/20"
            >
              <Check className="w-3.5 h-3.5" /> Got It
            </button>
          ) : null}
        </div>
      </div>

      {/* 10-Second Visual Cue Progress Bar along the bottom */}
      <div className="w-full bg-slate-100 h-1 relative overflow-hidden">
        <div 
          className={`h-full ${getProgressBarColor()} transition-all duration-75 ease-linear`}
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    </div>
  );
}
