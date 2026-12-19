import React from 'react';
import { TestAndDeploySidebar } from '../components/ui/Modals/TestAndDeploySidebar';
import { Bot } from 'lucide-react';

export function MCPAI() {
  const masterServer = {
    id: 'master',
    name: 'App Gateway Master'
  };

  return (
    <div className="h-full w-full flex flex-col">
      <div className="flex-1 min-h-0 bg-slate-50 relative">
        <TestAndDeploySidebar 
          isOpen={true} 
          server={masterServer} 
          mode="ai"
          onClose={() => {}} 
        />
      </div>
    </div>
  );
}
