import React, { useState, useEffect } from 'react';
import { AiAgent } from '../types';
import { AgentListView } from '../components/agents/AgentListView';
import { AgentCanvas } from '../components/agents/AgentCanvas';

interface AgentsViewProps {
  onNavigateView: (view: 'tools' | 'knowledge-bases' | 'mcp' | 'vault') => void;
}

export function AgentsView({ onNavigateView }: AgentsViewProps) {
  const [agents, setAgents] = useState<AiAgent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<AiAgent | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAgents = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
      const res = await fetch('/api/agents', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAgents(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to load agents:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAgents();
  }, []);

  const handleCreateAgent = async (agentData: Partial<AiAgent>) => {
    const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
    const res = await fetch('/api/agents', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(agentData)
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create agent');
    }

    const created = await res.json();
    setAgents((prev) => [created, ...prev]);
    setSelectedAgent(created);
  };

  const handleSaveAgent = async (updatedAgent: AiAgent) => {
    const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
    const res = await fetch(`/api/agents/${updatedAgent.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(updatedAgent)
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to update agent');
    }

    const saved = await res.json();
    setAgents((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
    setSelectedAgent(saved);
  };

  const handleDeleteAgent = async (agentId: string) => {
    const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
    const res = await fetch(`/api/agents/${agentId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to delete agent');
    }

    setAgents((prev) => prev.filter((a) => a.id !== agentId));
    if (selectedAgent?.id === agentId) {
      setSelectedAgent(null);
    }
  };

  if (loading && agents.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-400 text-xs">
        Loading AI Agents...
      </div>
    );
  }

  if (selectedAgent) {
    return (
      <AgentCanvas
        agent={selectedAgent}
        onSaveAgent={handleSaveAgent}
        onBackToList={() => {
          setSelectedAgent(null);
          fetchAgents();
        }}
        onNavigateView={onNavigateView}
      />
    );
  }

  return (
    <AgentListView
      agents={agents}
      onSelectAgent={(agent) => setSelectedAgent(agent)}
      onCreateAgent={handleCreateAgent}
      onDeleteAgent={handleDeleteAgent}
      onNavigateView={onNavigateView}
    />
  );
}
