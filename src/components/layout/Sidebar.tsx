import React, { useState, useEffect } from 'react';
import { Shield, KeyRound, History, Wrench, Server, Terminal, Bot, BookOpen, Database, Zap, Globe, ChevronRight, ChevronLeft, BarChart3 } from 'lucide-react';

export type ViewType =
  | 'agents'
  | 'mcp-ai'
  | 'api-docs'
  | 'overview'
  | 'approvals'
  | 'vault'
  | 'rules'
  | 'audit'
  | 'tools'
  | 'mcp'
  | 'settings'
  | 'mcp-logs'
  | 'admin'
  | 'analytics'
  | 'knowledge-bases'
  | 'automations'
  | 'api-keys'
  | 'privacy-settings'
  | 'web-search';

interface SidebarProps {
  currentView: ViewType;
  onViewChange: (view: ViewType) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({ currentView, onViewChange, isCollapsed, onToggleCollapse }: SidebarProps) {
  const [pendingCount, setPendingCount] = useState<number>(0);

  const fetchPendingCount = async () => {
    try {
      const res = await fetch('/api/tasks/pending');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setPendingCount(data.length);
        } else {
          setPendingCount(0);
        }
      }
    } catch {
      // Silence transient background network fetch errors during server restarts
    }
  };

  useEffect(() => {
    fetchPendingCount();
    const interval = setInterval(fetchPendingCount, 4000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    fetchPendingCount();
  }, [currentView]);

  const primaryNav = [
    { id: 'tools', label: 'Tools', icon: Wrench },
  ];

  const resourcesNav = [
    { id: 'knowledge-bases', label: 'Knowledge Bases', icon: Database },
    { id: 'web-search', label: 'Web Search', icon: Globe },
  ];

  const deploymentNav = [
    { id: 'agents', label: 'AI Agents', icon: Bot },
    { id: 'mcp', label: 'MCP Servers', icon: Server },
    { id: 'automations', label: 'Automations', icon: Zap },
  ];

  const securityNav = [
    { id: 'vault', label: 'Vault', icon: KeyRound },
    { id: 'rules', label: 'Approval Rules', icon: Shield, badge: pendingCount > 0 ? pendingCount : undefined },
    { id: 'audit', label: 'Audit Logs', icon: History },
    { id: 'mcp-logs', label: 'MCP Logs', icon: Terminal },
    { id: 'api-docs', label: 'API Docs', icon: BookOpen },
    { id: 'admin', label: 'System', icon: Shield },
  ];

  const analyticsNav = [
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  ];

  const renderNavGroup = (items: any[], groupName: string) => {
    return (
      <div>
        {!isCollapsed && groupName && (
          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 font-mono">
            {groupName}
          </div>
        )}
        <div className="space-y-1">
          {items.map((item) => {
            const isActive = currentView === item.id;
            const activeStyle = 'bg-indigo-600/15 text-white font-semibold shadow-xs ring-1 ring-inset ring-indigo-500/30';
            const iconActiveStyle = 'text-indigo-400';

            return (
              <button
                key={item.id}
                onClick={() => onViewChange(item.id as ViewType)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors font-medium text-xs cursor-pointer relative ${
                  isActive
                    ? activeStyle
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                } ${isCollapsed ? 'justify-center px-0 h-10' : ''}`}
                title={isCollapsed ? item.label : undefined}
                aria-label={item.label}
              >
                <item.icon className={`w-4 h-4 shrink-0 ${isActive ? iconActiveStyle : 'text-slate-400'}`} />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
                {!isCollapsed && item.badge !== undefined && (
                  <span className="ml-auto bg-rose-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full animate-pulse">
                    {item.badge}
                  </span>
                )}
                {isCollapsed && item.badge !== undefined && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-1.5 right-1.5"></span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <aside className={`${isCollapsed ? 'w-20' : 'w-64'} bg-slate-950 text-slate-300 flex flex-col h-full border-r border-slate-800/80 transition-all duration-300 relative z-[100] shrink-0 select-none`}>
      {/* Sidebar Header */}
      <div className={`h-16 flex items-center ${isCollapsed ? 'justify-center px-0' : 'justify-start px-4'} border-b border-slate-800/80 relative`}>
        <button
          onClick={() => onViewChange('tools')}
          className="flex items-center gap-3 overflow-hidden text-left cursor-pointer group outline-none"
          aria-label="MCP Admin Home"
        >
          <div className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-tr from-indigo-600 to-blue-500 flex items-center justify-center shadow-md shadow-indigo-600/20 group-hover:shadow-indigo-600/40 transition-shadow">
            <Shield className="w-5 h-5 text-white" />
          </div>
          {!isCollapsed && (
            <div className="flex flex-col">
              <span className="text-white font-black tracking-tight text-base leading-none group-hover:text-indigo-300 transition-colors">MCP Admin</span>
              <span className="text-[10px] font-mono text-indigo-400 font-semibold mt-1">Open Source Gateway</span>
            </div>
          )}
        </button>

        <button
          onClick={onToggleCollapse}
          className="absolute -right-3 top-5 w-6 h-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-700 transition-all cursor-pointer z-[1000] shadow-md shadow-slate-900/50"
          title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4 ml-0.5" /> : <ChevronLeft className="w-4 h-4 -ml-0.5" />}
        </button>
      </div>

      <nav className={`flex-1 py-4 ${isCollapsed ? 'px-2' : 'px-3'} space-y-6 overflow-y-auto sidebar-scrollbar`}>
        {renderNavGroup(primaryNav, '')}
        {renderNavGroup(resourcesNav, 'Resources')}
        {renderNavGroup(deploymentNav, 'Deployment')}
        {renderNavGroup(securityNav, 'Governance & Logs')}
        {renderNavGroup(analyticsNav, '')}
      </nav>
    </aside>
  );
}

