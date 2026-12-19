import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Check, X, AlertTriangle, Clock, ShieldAlert, Cpu, RefreshCw, Terminal, CheckCircle2, AlertOctagon } from 'lucide-react';
import type { PendingTask } from '../types';
import { PageHeader } from '../components/layout/PageHeader';

const TaskCard: React.FC<{ task: PendingTask, onApprove: (id: string) => void, onReject: (id: string) => void }> = ({ task, onApprove, onReject }) => {
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [maxTtl, setMaxTtl] = useState<number>(30);

  useEffect(() => {
    let ttl = 30;
    if (task.payload && typeof task.payload === 'object' && '__ttl' in task.payload) {
      ttl = Number((task.payload as any).__ttl);
    }
    setMaxTtl(ttl);

    const createdAt = new Date(task.timestamp).getTime();
    const expiresAt = createdAt + ttl * 1000;

    const interval = setInterval(() => {
      const now = Date.now();
      const remaining = Math.max(0, Math.floor((expiresAt - now) / 1000));
      setTimeLeft(remaining);
      if (remaining === 0) {
        clearInterval(interval);
      }
    }, 1000);

    const now = Date.now();
    setTimeLeft(Math.max(0, Math.floor((expiresAt - now) / 1000)));

    return () => clearInterval(interval);
  }, [task]);

  const isExpired = timeLeft === 0;

  // Create a clean payload to display without internal meta fields
  const displayPayload = { ...task.payload } as any;
  delete displayPayload.__ttl;
  delete displayPayload.__responseMode;

  const timerPercent = timeLeft !== null && maxTtl > 0 ? (timeLeft / maxTtl) * 100 : 0;

  return (
    <Card className={`border-slate-200/80 shadow-md rounded-2xl overflow-hidden transition-all ${
      isExpired ? 'bg-slate-50/80 opacity-70' : 'bg-white'
    }`}>
      {/* Top Countdown Accent Bar */}
      {!isExpired && timeLeft !== null && (
        <div className="w-full bg-slate-100 h-1.5 overflow-hidden">
          <div 
            className={`h-full transition-all duration-1000 ${
              timerPercent < 25 ? 'bg-rose-500' : timerPercent < 60 ? 'bg-amber-500' : 'bg-indigo-600'
            }`} 
            style={{ width: `${timerPercent}%` }}
          />
        </div>
      )}

      <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
            isExpired ? 'bg-slate-200 text-slate-700' : 'bg-amber-100 text-amber-800'
          }`}>
            {isExpired ? 'Timed Out' : 'Pending Verification'}
          </span>
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-indigo-600" />
            {task.agentName}
          </span>
          <span className="text-slate-300">•</span>
          <span className="text-xs font-mono text-slate-500">{new Date(task.timestamp).toLocaleTimeString()}</span>
        </div>

        <div className="flex items-center gap-3">
          {task.riskLevel && (
            <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
              task.riskLevel === 'HIGH' ? 'bg-rose-100 text-rose-800 border border-rose-200' :
              task.riskLevel === 'MEDIUM' ? 'bg-amber-100 text-amber-800 border border-amber-200' :
              'bg-emerald-100 text-emerald-800 border border-emerald-200'
            }`}>
              {task.riskLevel} RISK
            </span>
          )}
          {timeLeft !== null && (
            <div className={`flex items-center gap-1.5 text-xs font-mono font-bold px-3 py-1 rounded-full ${
              isExpired ? 'bg-slate-200 text-slate-600' : 'bg-slate-900 text-amber-400'
            }`}>
              <Clock className="w-3.5 h-3.5" />
              {isExpired ? 'EXPIRED' : `${timeLeft}s`}
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-6 flex flex-col lg:flex-row gap-6">
        <div className="flex-1 space-y-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-indigo-600 font-bold uppercase tracking-wider">REQUESTED TOOL</span>
            </div>
            <h3 className="text-lg font-black text-slate-900 font-mono mt-0.5 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-600" />
              {task.toolName}
            </h3>
          </div>
          
          <div className="bg-slate-950 rounded-xl p-4 border border-slate-800 font-mono overflow-x-auto shadow-inner">
            <div className="flex items-center justify-between text-[10px] text-slate-500 pb-2 border-b border-slate-800 mb-2">
              <span>PAYLOAD DATA</span>
              <span>JSON-RPC</span>
            </div>
            <pre className="text-xs text-emerald-400 font-mono leading-relaxed">
              {JSON.stringify(displayPayload, null, 2)}
            </pre>
          </div>
        </div>
        
        <div className="lg:w-72 flex flex-col justify-end gap-3 border-t lg:border-t-0 lg:border-l border-slate-100 pt-5 lg:pt-0 lg:pl-6">
          <button 
            onClick={() => onApprove(task.id)} 
            disabled={isExpired}
            className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all"
          >
            <Check className="w-4 h-4" />
            Approve Execution
          </button>
          
          <button 
            onClick={() => onReject(task.id)} 
            disabled={isExpired}
            className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-bold text-xs rounded-xl shadow-md shadow-rose-600/20 flex items-center justify-center gap-2 transition-all"
          >
            <X className="w-4 h-4" />
            Reject & Halt Task
          </button>

          <p className="text-[11px] text-center text-slate-400 leading-tight pt-1">
            Approving issues immediate SSE execution payload back to agent.
          </p>
        </div>
      </CardContent>
    </Card>
  );
};

export function PendingApprovals({ showNavigationNotice, onNavigateToRules }: { showNavigationNotice?: boolean, onNavigateToRules?: () => void }) {
  const [rulesCount, setRulesCount] = useState<number>(1); // default to 1 to prevent flash
  useEffect(() => {
    fetch('/api/rules', {
      headers: { 
        
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
      }
    }).then(res => res.json()).then(data => {
      if (Array.isArray(data)) {
        setRulesCount(data.length);
      }
    }).catch(e => console.error(e));
  }, []);
  const [tasks, setTasks] = useState<PendingTask[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTasks = async () => {
    try {
      const res = await fetch('/api/tasks/pending', {
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setTasks(data);
      } else {
        setTasks([]);
      }
    } catch (error: any) {
      if (error instanceof TypeError && error.message === 'Failed to fetch') {
        console.warn('Network timeout while fetching pending tasks (server may be restarting).');
      } else {
        console.error('Error fetching tasks:', error);
      }
      setTasks([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
    const interval = setInterval(fetchTasks, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleApprove = async (id: string) => {
    try {
      await fetch(`/api/tasks/${id}/approve`, { 
        method: 'POST',
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      fetchTasks();
    } catch (error) {
      console.error(error);
    }
  };

  const handleReject = async (id: string) => {
    try {
      await fetch(`/api/tasks/${id}/reject`, { 
        method: 'POST',
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      fetchTasks();
    } catch (error) {
      console.error(error);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center space-y-3">
        <RefreshCw className="w-6 h-6 animate-spin text-indigo-600" />
        <span className="text-xs font-mono">Fetching pending human approval requests...</span>
      </div>
    );
  }

  const highRiskCount = tasks.filter(t => t.riskLevel === 'HIGH').length;

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Pending Approvals"
        description="Review, inspect payload parameters, and authorize paused tool executions before timer expiration."
        badge={tasks.length > 0 ? (highRiskCount > 0 ? `${tasks.length} Awaiting (${highRiskCount} High Risk)` : `${tasks.length} Awaiting`) : '0 Awaiting'}
        badgeVariant={highRiskCount > 0 ? 'error' : tasks.length > 0 ? 'warning' : 'neutral'}
        icon={<ShieldAlert className="w-5 h-5 text-indigo-600" />}
        actions={
          <button 
            onClick={fetchTasks}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-xs transition-all shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Requests</span>
          </button>
        }
      />

      {tasks.length === 0 ? (
        <div className="text-center py-16 px-6 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200/90">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3 shadow-xs">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900 mb-1">All Human Approvals Clear</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
            There are no paused agent executions waiting for manual intervention.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {tasks.map((task) => (
            <TaskCard key={task.id} task={task} onApprove={handleApprove} onReject={handleReject} />
          ))}
        </div>
      )}
    </div>
  );
}

