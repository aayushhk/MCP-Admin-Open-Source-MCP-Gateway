import React, { useState, useEffect } from 'react';
import { 
  X, Cpu, Database, Settings, Sparkles, 
  Check, Sliders, HelpCircle, Key, Plus, 
  ExternalLink, ShieldCheck, AlertCircle, RefreshCw,
  Zap, Info, CheckCircle2
} from 'lucide-react';
import { AgentModelConfig, AgentMemoryConfig } from '../../types';
import { IntegrationModal } from '../ui/Modals/IntegrationModal';

interface AgentSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  systemPrompt: string;
  onChangeSystemPrompt: (prompt: string) => void;
  modelConfig: AgentModelConfig;
  onChangeModelConfig: (cfg: AgentModelConfig) => void;
  memoryConfig: AgentMemoryConfig;
  onChangeMemoryConfig: (cfg: AgentMemoryConfig) => void;
  maxSteps: number;
  onChangeMaxSteps: (steps: number) => void;
  agentName: string;
  onNavigateVault?: () => void;
  onSaveSettings?: (settings: {
    systemPrompt: string;
    modelConfig: AgentModelConfig;
    memoryConfig: AgentMemoryConfig;
    maxSteps: number;
  }) => void;
}

type ProviderType = 'openai' | 'anthropic';

interface ModelPreset {
  id: string;
  name: string;
  desc: string;
  contextWindow: string;
  recommended?: boolean;
}

const PROVIDER_METADATA: Record<ProviderType, { 
  name: string; 
  badge: string; 
  color: string; 
  bgLight: string;
  borderActive: string;
  defaultModel: string;
  integrationName: string;
}> = {
  openai: {
    name: 'OpenAI',
    badge: 'GPT & Reasoning',
    color: 'text-emerald-700',
    bgLight: 'bg-emerald-50',
    borderActive: 'border-emerald-600 bg-emerald-50/50 text-emerald-950',
    defaultModel: 'gpt-4o-mini',
    integrationName: 'OpenAI'
  },
  anthropic: {
    name: 'Anthropic',
    badge: 'Claude 3.7 / 3.5',
    color: 'text-amber-800',
    bgLight: 'bg-amber-50',
    borderActive: 'border-amber-600 bg-amber-50/50 text-amber-950',
    defaultModel: 'claude-3-7-sonnet-20250219',
    integrationName: 'Anthropic'
  }
};

const PRESET_MODELS: Record<ProviderType, ModelPreset[]> = {
  openai: [
    { id: 'gpt-4o-mini', name: 'GPT-4o Mini', desc: 'Fast, cost-effective, and highly intelligent for general agent workflows.', contextWindow: '128k', recommended: true },
    { id: 'gpt-4o', name: 'GPT-4o', desc: 'OpenAI flagship multimodal model for complex analysis and rich tool reasoning.', contextWindow: '128k' },
    { id: 'o3-mini', name: 'o3-mini', desc: 'High-speed reasoning model specialized in STEM, coding, and multi-step logic.', contextWindow: '200k' },
    { id: 'o1', name: 'o1', desc: 'Full reasoning model with deliberate thinking for deeply challenging problem solving.', contextWindow: '200k' },
    { id: 'o1-mini', name: 'o1-mini', desc: 'Fast, lightweight reasoning model tuned for coding and math.', contextWindow: '128k' },
    { id: 'gpt-4-turbo', name: 'GPT-4 Turbo', desc: 'Capable previous-generation flagship with extensive context window.', contextWindow: '128k' },
    { id: 'gpt-3.5-turbo', name: 'GPT-3.5 Turbo', desc: 'Legacy fast and economical baseline model.', contextWindow: '16k' }
  ],
  anthropic: [
    { id: 'claude-3-7-sonnet-20250219', name: 'Claude 3.7 Sonnet', desc: 'State-of-the-art hybrid reasoning model with adaptable thinking depth.', contextWindow: '200k', recommended: true },
    { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', desc: 'Premier intelligence for autonomous coding, nuanced instruction following, and tool usage.', contextWindow: '200k' },
    { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku', desc: 'Lightning-fast, highly responsive model for quick agent turns.', contextWindow: '200k' },
    { id: 'claude-3-opus-20240229', name: 'Claude 3 Opus', desc: 'High-depth synthesis and creative writing capabilities.', contextWindow: '200k' },
    { id: 'claude-3-haiku-20240307', name: 'Claude 3 Haiku', desc: 'Compact, economical model for rapid task execution.', contextWindow: '200k' }
  ]
};

export function AgentSettingsModal({
  isOpen,
  onClose,
  systemPrompt,
  onChangeSystemPrompt,
  modelConfig,
  onChangeModelConfig,
  memoryConfig,
  onChangeMemoryConfig,
  maxSteps,
  onChangeMaxSteps,
  agentName,
  onNavigateVault,
  onSaveSettings
}: AgentSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'prompt' | 'model' | 'memory'>('model');

  const [localPrompt, setLocalPrompt] = useState(systemPrompt);
  const [localModel, setLocalModel] = useState<AgentModelConfig>({ ...modelConfig });
  const [localMemory, setLocalMemory] = useState<AgentMemoryConfig>({ ...memoryConfig });
  const [localSteps, setLocalSteps] = useState(maxSteps);

  // Credentials & Models dynamic state
  const [credentials, setCredentials] = useState<any[]>([]);
  const [loadingCredentials, setLoadingCredentials] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<ProviderType>(
    modelConfig?.provider === 'anthropic' ? 'anthropic' : 'openai'
  );
  const [selectedCredentialId, setSelectedCredentialId] = useState<string>(
    modelConfig?.vaultSecretId || ''
  );
  const [dynamicModels, setDynamicModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [customModelInput, setCustomModelInput] = useState('');

  // Integration Modal state for connecting new credentials directly
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);
  const [connectIntegrationName, setConnectIntegrationName] = useState('OpenAI');

  // Synchronize when modal opens
  useEffect(() => {
    if (isOpen) {
      setLocalPrompt(systemPrompt);
      setLocalModel({ ...modelConfig });
      setLocalMemory({ ...memoryConfig });
      setLocalSteps(maxSteps);

      const initialProv: ProviderType = modelConfig?.provider === 'anthropic' ? 'anthropic' : 'openai';
      setSelectedProvider(initialProv);
      setSelectedCredentialId(modelConfig?.vaultSecretId || '');

      // Check if current model is a custom one
      const knownModels = [
        ...PRESET_MODELS.openai.map(m => m.id),
        ...PRESET_MODELS.anthropic.map(m => m.id)
      ];
      if (modelConfig?.modelName && !knownModels.includes(modelConfig.modelName)) {
        setIsCustomModel(true);
        setCustomModelInput(modelConfig.modelName);
      } else {
        setIsCustomModel(false);
        setCustomModelInput('');
      }

      fetchCredentials(initialProv, modelConfig?.vaultSecretId);
    }
  }, [isOpen]);

  // Fetch AI credentials from vault
  const fetchCredentials = async (activeProv: ProviderType, existingSecretId?: string) => {
    setLoadingCredentials(true);
    try {
      const authHeaders: Record<string, string> = {
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || localStorage.getItem('apiKey') || ''}`,
        'x-user-id': localStorage.getItem('userId') || localStorage.getItem('githubUsername') || localStorage.getItem('mcp_user_id') || ''
      };

      const res = await fetch('/api/ai/credentials', { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setCredentials(data);

          // Find appropriate credential
          if (existingSecretId) {
            const match = data.find((c: any) => c.id === existingSecretId);
            if (match) {
              setSelectedCredentialId(match.id);
              if (match.provider && ['openai', 'anthropic'].includes(match.provider)) {
                setSelectedProvider(match.provider);
                fetchModels(match.provider, match.id);
                return;
              }
            }
          }

          // Otherwise find first matching credential for current provider
          const provMatches = data.filter((c: any) => c.provider === activeProv);
          if (provMatches.length > 0) {
            setSelectedCredentialId(provMatches[0].id);
            setLocalModel(prev => ({ ...prev, vaultSecretId: provMatches[0].id, provider: activeProv }));
            fetchModels(activeProv, provMatches[0].id);
          } else {
            setSelectedCredentialId('');
            setLocalModel(prev => ({ ...prev, vaultSecretId: undefined, provider: activeProv }));
            fetchModels(activeProv, '');
          }
        }
      }
    } catch (err) {
      console.error('Failed to load AI credentials:', err);
    } finally {
      setLoadingCredentials(false);
    }
  };

  // Fetch models for the given provider & credential
  const fetchModels = async (prov: ProviderType, credId?: string) => {
    setLoadingModels(true);
    try {
      const authHeaders: Record<string, string> = {
        'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || localStorage.getItem('apiKey') || ''}`,
        'x-user-id': localStorage.getItem('userId') || localStorage.getItem('githubUsername') || localStorage.getItem('mcp_user_id') || ''
      };

      const q = new URLSearchParams();
      q.set('provider', prov);
      if (credId && credId !== 'studio_default') {
        q.set('credentialId', credId);
      }

      const res = await fetch(`/api/ai/models?${q.toString()}`, { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.models) && data.models.length > 0) {
          setDynamicModels(data.models);
        } else {
          setDynamicModels([]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch models:', err);
      setDynamicModels([]);
    } finally {
      setLoadingModels(false);
    }
  };

  // Handler when user selects a provider
  const handleSelectProvider = (prov: ProviderType) => {
    setSelectedProvider(prov);
    const matchingCreds = credentials.filter((c: any) => c.provider === prov);

    let chosenCredId = '';
    if (matchingCreds.length > 0) {
      chosenCredId = matchingCreds[0].id;
    }

    setSelectedCredentialId(chosenCredId);

    // Pick recommended model if current model does not match provider
    const presets = PRESET_MODELS[prov];
    const isCurrentModelInProvider = presets.some(p => p.id === localModel.modelName) || dynamicModels.includes(localModel.modelName);
    const newModelName = isCurrentModelInProvider ? localModel.modelName : PROVIDER_METADATA[prov].defaultModel;

    setLocalModel(prev => ({
      ...prev,
      provider: prov,
      vaultSecretId: chosenCredId ? chosenCredId : undefined,
      modelName: newModelName
    }));

    setIsCustomModel(false);
    fetchModels(prov, chosenCredId);
  };

  // Handler when user selects a credential from dropdown
  const handleCredentialChange = (credId: string) => {
    if (credId === '__connect_new__') {
      setConnectIntegrationName(PROVIDER_METADATA[selectedProvider].integrationName);
      setIsConnectModalOpen(true);
      return;
    }

    setSelectedCredentialId(credId);

    const found = credentials.find((c: any) => c.id === credId);
    if (found) {
      const prov = (found.provider as ProviderType) || selectedProvider;
      setSelectedProvider(prov);
      setLocalModel(prev => ({
        ...prev,
        provider: prov,
        vaultSecretId: found.id
      }));
      fetchModels(prov, found.id);
    }
  };

  // Handler when user selects a model from dropdown
  const handleModelChange = (modelId: string) => {
    if (modelId === '__custom__') {
      setIsCustomModel(true);
      return;
    }
    setIsCustomModel(false);
    setLocalModel(prev => ({
      ...prev,
      modelName: modelId
    }));
  };

  // Save changes
  const handleSave = () => {
    const finalModelName = isCustomModel && customModelInput.trim() 
      ? customModelInput.trim() 
      : (localModel.modelName || PROVIDER_METADATA[selectedProvider].defaultModel);

    const finalVaultId = selectedCredentialId ? selectedCredentialId : undefined;

    const finalModelConfig: AgentModelConfig = {
      ...localModel,
      provider: selectedProvider,
      modelName: finalModelName,
      vaultSecretId: finalVaultId,
      temperature: localModel.temperature ?? 0.4,
      maxTokens: localModel.maxTokens ?? 2048
    };

    onChangeSystemPrompt(localPrompt);
    onChangeModelConfig(finalModelConfig);
    onChangeMemoryConfig(localMemory);
    onChangeMaxSteps(localSteps);
    if (onSaveSettings) {
      onSaveSettings({
        systemPrompt: localPrompt,
        modelConfig: finalModelConfig,
        memoryConfig: localMemory,
        maxSteps: localSteps
      });
    }
    onClose();
  };

  if (!isOpen) return null;

  // Compute available models for the current provider
  const presetList = PRESET_MODELS[selectedProvider] || [];
  const combinedModelIds = Array.from(new Set([
    ...presetList.map(p => p.id),
    ...dynamicModels
  ]));

  const activeModelId = localModel.modelName || PROVIDER_METADATA[selectedProvider].defaultModel;
  const activeModelPreset = presetList.find(p => p.id === activeModelId);

  const providerCredentials = credentials.filter((c: any) => c.provider === selectedProvider);
  const activeCredential = credentials.find((c: any) => c.id === selectedCredentialId);

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
        <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Settings className="w-5 h-5 text-indigo-600" />
                Agent Configuration: {agentName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure credential authentication, foundation model, instructions, and memory retention.
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Tabs */}
          <div className="flex border-b border-slate-100 px-6 bg-slate-50/70 gap-2 pt-2">
            <button
              onClick={() => setActiveTab('model')}
              className={`px-3.5 py-2 text-xs font-medium rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'model'
                  ? 'bg-white text-indigo-600 border-indigo-600 shadow-2xs font-semibold'
                  : 'text-slate-600 border-transparent hover:text-slate-900'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              Model & Parameters
            </button>

            <button
              onClick={() => setActiveTab('prompt')}
              className={`px-3.5 py-2 text-xs font-medium rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'prompt'
                  ? 'bg-white text-indigo-600 border-indigo-600 shadow-2xs font-semibold'
                  : 'text-slate-600 border-transparent hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Persona & Instructions
            </button>

            <button
              onClick={() => setActiveTab('memory')}
              className={`px-3.5 py-2 text-xs font-medium rounded-t-lg transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'memory'
                  ? 'bg-white text-indigo-600 border-indigo-600 shadow-2xs font-semibold'
                  : 'text-slate-600 border-transparent hover:text-slate-900'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              Memory Buffer
            </button>
          </div>

          {/* Content */}
          <div className="p-6 overflow-y-auto flex-1 space-y-6">
            {/* MODEL & PARAMETERS TAB */}
            {activeTab === 'model' && (
              <div className="space-y-6">
                {/* STEP 1: SELECT AI CREDENTIAL */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">1</span>
                        Select AI Credential (Provider & Key)
                      </label>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Choose an AI provider and select the corresponding Vault credential to authenticate model calls.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setConnectIntegrationName(PROVIDER_METADATA[selectedProvider].integrationName);
                        setIsConnectModalOpen(true);
                      }}
                      className="text-xs text-indigo-600 hover:text-indigo-700 font-medium flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100/80 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Credential
                    </button>
                  </div>

                  {/* Provider Quick Selector Tabs */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['openai', 'anthropic'] as ProviderType[]).map((provKey) => {
                      const isSelected = selectedProvider === provKey;
                      const meta = PROVIDER_METADATA[provKey];
                      const credCount = credentials.filter((c: any) => c.provider === provKey).length;

                      return (
                        <button
                          key={provKey}
                          type="button"
                          onClick={() => handleSelectProvider(provKey)}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative ${
                            isSelected
                              ? 'border-indigo-600 bg-indigo-50/50 shadow-xs ring-1 ring-indigo-600/30'
                              : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/60'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-bold text-slate-900">{meta.name}</span>
                            {isSelected && (
                              <div className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </div>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500 font-mono">
                            {credCount > 0
                              ? `${credCount} Vault Key${credCount > 1 ? 's' : ''}`
                              : 'No saved key'}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Credential Select Dropdown */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Active {PROVIDER_METADATA[selectedProvider].name} Credential
                    </label>
                    <div className="relative">
                      <select
                        value={selectedCredentialId}
                        onChange={(e) => handleCredentialChange(e.target.value)}
                        className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono text-slate-800 cursor-pointer appearance-none"
                      >
                        {/* List credentials for this provider */}
                        {providerCredentials.map((c: any) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.keyPrefix}) • Active Vault Key
                          </option>
                        ))}

                        {/* Also list other providers credentials if user wants cross-provider selection */}
                        {credentials.filter((c: any) => c.provider !== selectedProvider).length > 0 && (
                          <optgroup label="Other Connected Vault Credentials">
                            {credentials.filter((c: any) => c.provider !== selectedProvider).map((c: any) => (
                              <option key={c.id} value={c.id}>
                                [{c.providerLabel || c.provider}] {c.name} ({c.keyPrefix})
                              </option>
                            ))}
                          </optgroup>
                        )}

                        {/* If no credential exists for provider */}
                        {providerCredentials.length === 0 && (
                          <option value="" disabled>
                            -- No {PROVIDER_METADATA[selectedProvider].name} credential saved in Vault --
                          </option>
                        )}

                        <option value="__connect_new__">
                          + Connect new {PROVIDER_METADATA[selectedProvider].name} credential...
                        </option>
                      </select>

                      <div className="absolute left-3 top-2.5 text-slate-400 pointer-events-none">
                        <Key className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>

                  {/* Credential Status Feedback Card */}
                  {selectedCredentialId && activeCredential ? (
                    <div className="p-2.5 bg-emerald-50/80 border border-emerald-200/80 rounded-xl flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-emerald-950">
                            Authenticated via {activeCredential.name}
                          </p>
                          <p className="text-[10px] text-emerald-700 font-mono">
                            Prefix: {activeCredential.keyPrefix} • Status: Active Vault Secret
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] bg-emerald-100/90 text-emerald-800 font-medium px-2 py-0.5 rounded-full">
                        Connected
                      </span>
                    </div>
                  ) : (
                    <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="text-xs font-semibold text-amber-950">
                          No {PROVIDER_METADATA[selectedProvider].name} key saved in Vault
                        </p>
                        <p className="text-[11px] text-amber-700 mt-0.5 leading-relaxed">
                          To execute this agent using {PROVIDER_METADATA[selectedProvider].name} models, please connect an API key.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setConnectIntegrationName(PROVIDER_METADATA[selectedProvider].integrationName);
                            setIsConnectModalOpen(true);
                          }}
                          className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Connect {PROVIDER_METADATA[selectedProvider].name} Key
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <hr className="border-slate-100" />

                {/* STEP 2: CHOOSE MODEL FROM DROPDOWN */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">2</span>
                        Choose Foundation Model
                      </label>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Select the primary LLM model that powers this agent's decision making and tool execution.
                      </p>
                    </div>

                    {loadingModels && (
                      <span className="text-[10px] text-indigo-600 flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        Fetching models...
                      </span>
                    )}
                  </div>

                  {/* Model Dropdown */}
                  <div className="space-y-2">
                    <select
                      value={isCustomModel ? '__custom__' : activeModelId}
                      onChange={(e) => handleModelChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 font-semibold cursor-pointer"
                    >
                      <optgroup label={`${PROVIDER_METADATA[selectedProvider].name} Models`}>
                        {combinedModelIds.map((mId) => {
                          const preset = presetList.find(p => p.id === mId);
                          const label = preset 
                            ? `${preset.name} (${mId})${preset.recommended ? ' — Recommended' : ''}`
                            : mId;
                          return (
                            <option key={mId} value={mId}>
                              {label}
                            </option>
                          );
                        })}
                      </optgroup>
                      <option value="__custom__">
                        Custom Model Name (Enter manually)...
                      </option>
                    </select>

                    {/* Custom Model Input if selected */}
                    {isCustomModel && (
                      <div className="pt-1 animate-in fade-in duration-150">
                        <label className="block text-[10px] font-medium text-slate-600 mb-1">
                          Enter Custom Model Identifier
                        </label>
                        <input
                          type="text"
                          value={customModelInput}
                          onChange={(e) => setCustomModelInput(e.target.value)}
                          placeholder="e.g. ft:gpt-4o:my-org:custom or custom-model-id"
                          className="w-full px-3 py-1.5 text-xs font-mono text-slate-900 bg-white border border-indigo-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 placeholder:text-slate-400 shadow-2xs"
                        />
                      </div>
                    )}
                  </div>

                  {/* Selected Model Capabilities & Description Card */}
                  <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          {isCustomModel ? (customModelInput || 'Custom Model') : (activeModelPreset?.name || activeModelId)}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                          {activeModelId}
                        </span>
                      </div>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${PROVIDER_METADATA[selectedProvider].bgLight} ${PROVIDER_METADATA[selectedProvider].color}`}>
                        {PROVIDER_METADATA[selectedProvider].name}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {activeModelPreset?.desc || 'General foundation model configured for multi-turn agent interaction.'}
                    </p>

                    <div className="flex items-center gap-2 pt-1 border-t border-slate-200/60 text-[10px] text-slate-500">
                      <span className="flex items-center gap-1 font-mono">
                        <Info className="w-3 h-3 text-slate-400" />
                        Context: {activeModelPreset?.contextWindow || '128k'}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                        Autonomous Tool Calling
                      </span>
                      <span>•</span>
                      <span>JSON / ReAct Support</span>
                    </div>
                  </div>
                </div>

                <hr className="border-slate-100" />

                {/* STEP 3: EXECUTION PARAMETERS */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Temperature ({localModel.temperature ?? 0.4})
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={localModel.temperature ?? 0.4}
                      onChange={(e) => setLocalModel({ ...localModel, temperature: parseFloat(e.target.value) })}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                      <span>0.0 Precise / Focused</span>
                      <span>1.0 Creative</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Max Output Tokens
                    </label>
                    <input
                      type="number"
                      value={localModel.maxTokens ?? 2048}
                      onChange={(e) => setLocalModel({ ...localModel, maxTokens: parseInt(e.target.value, 10) || 2048 })}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono text-slate-900 shadow-2xs"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Maximum tokens generated per agent response step.
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* PERSONA & INSTRUCTIONS TAB */}
            {activeTab === 'prompt' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    System Instructions (Persona Prompt)
                  </label>
                  <textarea
                    rows={8}
                    value={localPrompt}
                    onChange={(e) => setLocalPrompt(e.target.value)}
                    placeholder="You are an expert AI agent with access to tools..."
                    className="w-full px-3.5 py-2.5 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 leading-relaxed placeholder:text-slate-400 shadow-2xs"
                  />
                </div>

                <div className="p-3 bg-indigo-50/80 border border-indigo-100 rounded-xl text-indigo-950 text-xs flex items-start gap-2.5">
                  <HelpCircle className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed text-[11px] text-indigo-900">
                    <strong className="font-semibold text-indigo-950">Pro-tip:</strong> Instruct the model when and how to invoke connected tools, guidelines for asking clarification, and desired formatting (e.g. Markdown tables, bullet lists, JSON).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Max Execution Steps (ReAct Iterations)
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={localSteps}
                      onChange={(e) => setLocalSteps(parseInt(e.target.value, 10))}
                      className="flex-1 accent-indigo-600 cursor-pointer"
                    />
                    <span className="w-8 text-center text-xs font-bold text-slate-900 bg-slate-100 border border-slate-200 px-2 py-1 rounded-lg">
                      {localSteps}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    The maximum number of sequential tool calls the agent can perform before returning a final answer.
                  </span>
                </div>
              </div>
            )}

            {/* MEMORY BUFFER TAB */}
            {activeTab === 'memory' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-2">
                    Memory Retention Strategy
                  </label>
                  <div className="space-y-2">
                    {[
                      { id: 'window_buffer', name: 'Window Buffer Memory', desc: 'Retains the last N conversation turns for contextual coherence.' },
                      { id: 'conversation_summary', name: 'Conversation Summary', desc: 'Periodically condenses old dialogue into a rolling summary.' },
                      { id: 'none', name: 'Stateless (No Memory)', desc: 'Each invocation is completely isolated without past conversational context.' }
                    ].map((m) => {
                      const isSelected = (localMemory.type || 'window_buffer') === m.id;
                      return (
                        <div
                          key={m.id}
                          onClick={() => setLocalMemory({ ...localMemory, type: m.id as any })}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                            isSelected
                              ? 'border-indigo-600 bg-indigo-50/50'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <div>
                            <h4 className="text-xs font-semibold text-slate-900">{m.name}</h4>
                            <p className="text-[11px] text-slate-500">{m.desc}</p>
                          </div>
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            isSelected ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                          }`}>
                            {isSelected && <Check className="w-2.5 h-2.5 text-white" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {localMemory.type !== 'none' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Max Conversation Turns ({localMemory.maxTurns || 8} turns)
                    </label>
                    <input
                      type="range"
                      min={2}
                      max={25}
                      value={localMemory.maxTurns || 8}
                      onChange={(e) => setLocalMemory({ ...localMemory, maxTurns: parseInt(e.target.value, 10) })}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Higher turn count preserves longer memory depth, consuming slightly more tokens per call.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-medium rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              onClick={handleSave}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Save Changes
            </button>
          </div>
        </div>
      </div>

      {/* Integration Modal for connecting new credentials seamlessly */}
      {isConnectModalOpen && (
        <IntegrationModal
          isOpen={isConnectModalOpen}
          onClose={() => setIsConnectModalOpen(false)}
          onBack={() => setIsConnectModalOpen(false)}
          integrationName={connectIntegrationName}
          onConnect={(_name, _creds, vaultSecretId) => {
            setIsConnectModalOpen(false);
            fetchCredentials(selectedProvider, vaultSecretId);
          }}
        />
      )}
    </>
  );
}
