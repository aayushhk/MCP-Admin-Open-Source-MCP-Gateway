/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ShieldAlert, X } from 'lucide-react';
import React, { useState, useEffect, useCallback } from 'react';
import { Sidebar, ViewType } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { AnalyticsView } from './views/AnalyticsView';
import { PendingApprovals } from './views/PendingApprovals';
import { SandboxVault } from './views/SandboxVault';
import { ApprovalRules } from './views/ApprovalRules';
import { AuditLogs } from './views/AuditLogs';
import { ToolBuilder } from './views/ToolBuilder';
import { MCPServers } from './views/MCPServers';
import { SettingsView } from './views/Settings';
import { McpLogs } from './views/McpLogs';
import { APIDocumentation } from './views/APIDocumentation';
import { MCPAI } from './views/MCPAI';
import { KnowledgeBaseView } from './views/knowledge-base/KnowledgeBaseView';
import { TestAndDeploySidebar } from './components/ui/Modals/TestAndDeploySidebar';
import { AdminPanel } from './views/AdminPanel';
import { Automations } from './views/Automations';
import { WebSearch } from './views/WebSearch';
import { TelegramStatusAlert } from './components/ui/TelegramStatusAlert';
import { ApprovalNotification } from './components/ui/ApprovalNotification';
import { AgentsView } from './views/AgentsView';
import { AgentStandaloneChat } from './components/agents/AgentStandaloneChat';
import { OAuthAuthorizeView } from './views/OAuthAuthorizeView';

export default function App() {

  const [currentView, setCurrentView] = useState<ViewType>('tools');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem('sidebar_collapsed');
    return saved !== null ? saved === 'true' : true;
  });
  const [testingServer, setTestingServer] = useState<any | null>(null);
  const [testingTool, setTestingTool] = useState<any | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(420); // default width 420px
  const [isResizing, setIsResizing] = useState(false);

  const [isSystemBotOpen, setIsSystemBotOpen] = useState(false);
  const [isPendingApprovalsOpen, setIsPendingApprovalsOpen] = useState(false);
  const [approvalsSidebarWidth, setApprovalsSidebarWidth] = useState(window.innerWidth * 0.6);
  const [isResizingApprovals, setIsResizingApprovals] = useState(false);

  useEffect(() => {
    const handleToolsUpdated = (e: any) => {
      if (testingTool && e.detail?.toolId === testingTool.id && e.detail?.updatedSchema) {
        setTestingTool((prev: any) => ({
          ...prev,
          schema: e.detail.updatedSchema
        }));
      }
    };
    const handleNavigateView = (e: any) => {
      if (e.detail?.view) {
        setCurrentView(e.detail.view as ViewType);
      }
    };
    window.addEventListener('tools-updated', handleToolsUpdated);
    window.addEventListener('navigate-view', handleNavigateView);
    return () => {
      window.removeEventListener('tools-updated', handleToolsUpdated);
      window.removeEventListener('navigate-view', handleNavigateView);
    };
  }, [testingTool]);

  const startResizing = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  const stopResizing = useCallback(() => {
    setIsResizing(false);
    setIsResizingApprovals(false);
  }, []);

  const resize = useCallback((e: MouseEvent) => {
    if (isResizing) {
      const newWidth = window.innerWidth - e.clientX;
      if (newWidth > 320 && newWidth < window.innerWidth * 0.6) {
        setSidebarWidth(newWidth);
      }
    }
    if (isResizingApprovals) {
      const newWidth = window.innerWidth - e.clientX;
      if (newWidth > 400 && newWidth < window.innerWidth * 0.9) {
        setApprovalsSidebarWidth(newWidth);
      }
    }
  }, [isResizing, isResizingApprovals]);

  useEffect(() => {
    if (isResizing || isResizingApprovals) {
      window.addEventListener('mousemove', resize);
      window.addEventListener('mouseup', stopResizing);
    }
    return () => {
      window.removeEventListener('mousemove', resize);
      window.removeEventListener('mouseup', stopResizing);
    };
  }, [isResizing, isResizingApprovals, resize, stopResizing]);

  const renderView = () => {
    switch (currentView) {
      case 'tools':
        return (
          <ToolBuilder 
            onStartTestTool={(tool) => setTestingTool(tool)} 
            activeTestingToolId={testingTool?.id} 
          />
        );
      case 'automations':
        return <Automations userId="local" />;
      case 'web-search':
        return <WebSearch />;
      case 'knowledge-bases':
        return <KnowledgeBaseView />;
      case 'mcp':
        return (
          <MCPServers 
            onStartTest={(server) => {
              setTestingServer(server);
            }} 
            activeTestingServerId={testingServer?.id}
            activeTestingServer={testingServer}
            onNavigateToTools={() => setCurrentView('tools')}
          />
        );
      case 'admin':
        return <AdminPanel />;
      case 'analytics':
        return <AnalyticsView onViewChange={setCurrentView} isAdmin={true} />;
      case 'overview':
        return (
          <ToolBuilder 
            onStartTestTool={(tool) => setTestingTool(tool)} 
            activeTestingToolId={testingTool?.id} 
          />
        );
      case 'mcp-ai':
        return <MCPAI />;
      case 'approvals':
        return <PendingApprovals />;
      case 'vault':
        return <SandboxVault />;
      case 'rules':
        return <ApprovalRules />;
      case 'audit':
        return <AuditLogs />;
      case 'mcp-logs':
        return <McpLogs />;
      case 'api-docs':
        return <APIDocumentation />;
      case 'settings':
        return <SettingsView subView="api-keys" />;
      case 'privacy-settings':
        return <SettingsView subView="privacy" />;
      case 'api-keys':
        return <SettingsView subView="api-keys" />;
      case 'agents':
        return (
          <AgentsView
            onNavigateView={(view) => {
              if (view === 'tools') setCurrentView('tools');
              else if (view === 'knowledge-bases') setCurrentView('knowledge-bases');
              else if (view === 'mcp') setCurrentView('mcp');
              else if (view === 'vault') setCurrentView('vault');
            }}
          />
        );
      default:
        return (
          <ToolBuilder 
            onStartTestTool={(tool) => setTestingTool(tool)} 
            activeTestingToolId={testingTool?.id} 
          />
        );
    }
  };

  // Support OAuth 2.1 authorization page directly (/oauth/authorize)
  const currentPath = window.location.pathname;
  if (currentPath.toLowerCase() === '/oauth/authorize') {
    return <OAuthAuthorizeView />;
  }

  // Support standalone direct route: /agents/:id/chat or /agents/:id/widget
  const agentMatch = currentPath.match(/^\/agents\/([^\/]+)(\/(widget|chat))?/i);
  if (agentMatch) {
    const agentId = agentMatch[1];
    const isWidget = agentMatch[3] === 'widget';
    return <AgentStandaloneChat agentId={agentId} isWidgetMode={isWidget} />;
  }

  return (
    <div className="flex h-screen bg-white font-sans text-slate-900 overflow-hidden">
      <Sidebar 
        currentView={currentView} 
        onViewChange={setCurrentView} 
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => {
          setIsSidebarCollapsed(prev => {
            const next = !prev;
            localStorage.setItem('sidebar_collapsed', String(next));
            return next;
          });
        }}
      />
      
      <div className="flex-1 flex flex-col min-w-0 relative bg-white">
        <Header onViewChange={setCurrentView} currentView={currentView} onToggleSystemBot={() => setIsSystemBotOpen(prev => !prev)} onTogglePendingApprovals={() => setIsPendingApprovalsOpen(prev => !prev)} />
        <TelegramStatusAlert />
        
        <main className={`flex-1 bg-white min-w-0 min-h-0 ${
          currentView === 'automations' || currentView === 'tools' || currentView === 'agents' || currentView === 'mcp' || currentView === 'mcp-ai'
            ? 'p-0 flex flex-col overflow-hidden' 
            : 'overflow-y-auto'
        }`}>
          <div className={
            currentView === 'automations' || currentView === 'tools' || currentView === 'agents' || currentView === 'mcp' || currentView === 'mcp-ai'
              ? 'w-full h-full flex-1 flex flex-col min-h-0'
              : 'w-full px-6 sm:px-8 py-6'
          }>
            {renderView()}
          </div>
        </main>
      </div>

      {isPendingApprovalsOpen && (
        <div 
          style={{ width: `${approvalsSidebarWidth}px` }} 
          className="h-full flex shrink-0 border-l border-slate-200 bg-white relative z-40 shadow-xl"
        >
          {/* Resize handle */}
          <div
            onMouseDown={(e) => { e.preventDefault(); setIsResizingApprovals(true); }}
            className={`absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-50 transition-colors ${
              isResizingApprovals ? 'bg-indigo-600' : 'hover:bg-indigo-400 bg-slate-200/50'
            }`}
            title="Drag to resize approvals panel"
          />
          
          <div className="flex-1 min-w-0 h-full flex flex-col relative bg-slate-50">
             <div className="px-5 py-4 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-rose-50 flex items-center justify-center shadow-sm border border-rose-100 shrink-0">
                    <ShieldAlert className="w-5 h-5 text-rose-600" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Pending Approvals</h2>
                    <p className="text-[10px] text-slate-500 font-mono mt-0.5">Live Task Governance</p>
                  </div>
                </div>
                <button onClick={() => setIsPendingApprovalsOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors">
                  <X className="w-4 h-4" />
                </button>
             </div>
             <div className="flex-1 overflow-y-auto relative p-6">
                <PendingApprovals showNavigationNotice={true} onNavigateToRules={() => { setIsPendingApprovalsOpen(false); setCurrentView('rules'); }} />
             </div>
          </div>
        </div>
      )}

      {isSystemBotOpen && (
        <div 
          style={{ width: `${sidebarWidth}px` }} 
          className="h-full flex shrink-0 border-l border-slate-200 bg-white relative z-40 shadow-xl"
        >
          {/* Resize handle */}
          <div
            onMouseDown={startResizing}
            className={`absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-50 transition-colors ${
              isResizing ? 'bg-indigo-600' : 'hover:bg-indigo-400 bg-slate-200/50'
            }`}
            title="Drag to resize system bot panel"
          />
          
          <div className="flex-1 min-w-0 h-full">
            <TestAndDeploySidebar
              isOpen={true}
              server={{ id: 'master', name: 'System Bot (Master Gateway)' }}
              mode="ai"
              onClose={() => setIsSystemBotOpen(false)}
            />
          </div>
        </div>
      )}

      {testingServer && (
        <div 
          style={{ width: `${sidebarWidth}px` }} 
          className="h-full flex shrink-0 border-l border-slate-200 bg-white relative z-40 shadow-xl"
        >
          {/* Resize handle */}
          <div
            onMouseDown={startResizing}
            className={`absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-50 transition-colors ${
              isResizing ? 'bg-purple-600' : 'hover:bg-purple-400 bg-slate-200/50'
            }`}
            title="Drag to resize testing panel"
          />
          
          <div className="flex-1 min-w-0 h-full">
            <TestAndDeploySidebar
              isOpen={true}
              server={testingServer}
              mode="server"
              onClose={() => setTestingServer(null)}
              onUpdate={() => {
                window.dispatchEvent(new CustomEvent('servers-updated'));
              }}
            />
          </div>
        </div>
      )}

      {testingTool && (
        <div 
          style={{ width: `${sidebarWidth}px` }} 
          className="h-full flex shrink-0 border-l border-slate-200 bg-white relative z-40 shadow-xl animate-fade-in"
        >
          {/* Resize handle */}
          <div
            onMouseDown={startResizing}
            className={`absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-50 transition-colors ${
              isResizing ? 'bg-blue-600' : 'hover:bg-blue-400 bg-slate-200/50'
            }`}
            title="Drag to resize testing panel"
          />
          
          <div className="flex-1 min-w-0 h-full">
            <TestAndDeploySidebar
              isOpen={true}
              tool={testingTool}
              onClose={() => setTestingTool(null)}
              onUpdate={() => {
                window.dispatchEvent(new CustomEvent('tools-updated'));
              }}
            />
          </div>
        </div>
      )}

      {/* 10-Second Toast Notifications & Approvals on the Right */}
      <ApprovalNotification />
    </div>
  );
}

