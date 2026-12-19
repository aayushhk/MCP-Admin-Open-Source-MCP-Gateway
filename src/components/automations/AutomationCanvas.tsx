import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowLeft, Save, Play, Plus, Trash2, ChevronUp, ChevronDown, Copy, 
  Settings, Settings2, Wrench, Code2, GitBranch, ArrowDown, Sparkles, CheckCircle2, 
  XCircle, Clock, Zap, Globe, Calendar, Check, AlertCircle, HelpCircle,
  FileCode, Terminal, ExternalLink, RefreshCw, X, Layers, User, UserCheck,
  Search, Radio, ShieldCheck, ChevronRight, ShieldAlert, Sliders, Shield,
  Maximize2, Minimize2, GripHorizontal
} from 'lucide-react';
import { Automation, AutomationStep, AutomationTrigger, AutomationTriggerType } from '../../types';
import { ToolParamField, extractToolParams } from '../../utils/schemaHelper';
import { UnifiedToolSelector, StepParamForm } from '../common/UnifiedToolSelector';
import { IntegrationModal } from '../ui/Modals/IntegrationModal';
import { HumanAndAIInputModal } from './HumanAndAIInputModal';
import { 
  StepDataPillsBar, 
  DraggableDataPill, 
  DataPillTree, 
  DroppableInput, 
  DroppableTextarea, 
  parseDataToPillNodes 
} from './DraggableDataPills';
import { VisualConditionStepEditor } from './VisualConditionStepEditor';
import { VisualTransformStepEditor } from './VisualTransformStepEditor';
import { VisualAILogicStepEditor } from './VisualAILogicStepEditor';
import { normalizeMcpConfig, buildMcpServerJson } from '../../utils/mcpToolHelper';

interface AutomationCanvasProps {
  automation: Automation;
  onSave: (updated: Automation) => Promise<void>;
  onRun: (auto: Automation) => void;
  onBack: () => void;
  allTools: any[];
  allServers: any[];
  onRefreshTools?: () => void;
  userId?: string;
}

type StepExecutionStatus = 'idle' | 'running' | 'success' | 'failed';

interface StepExecutionState {
  status: StepExecutionStatus;
  result?: any;
  error?: string;
  durationMs?: number;
  isAiGenerating?: boolean;
  aiParamName?: string;
}

export function AutomationCanvas({
  automation: initialAuto,
  onSave,
  onRun,
  onBack,
  allTools,
  allServers,
  onRefreshTools,
  userId = 'admin'
}: AutomationCanvasProps) {
  const [auto, setAuto] = useState<Automation>(initialAuto);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState<'canvas' | 'json'>('canvas');
  const [jsonText, setJsonText] = useState(JSON.stringify(initialAuto, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);

  // App Triggers state
  const [appTriggersData, setAppTriggersData] = useState<any[]>([]);
  const [loadingAppTriggers, setLoadingAppTriggers] = useState(false);
  const [integrationModalOpen, setIntegrationModalOpen] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<string>(initialAuto.trigger.config?.app || '');
  const [appTriggerSearch, setAppTriggerSearch] = useState('');
  const [copiedAppWebhook, setCopiedAppWebhook] = useState(false);
  const [isSimulatingTrigger, setIsSimulatingTrigger] = useState(false);
  const [showSamplePayloadEditor, setShowSamplePayloadEditor] = useState(false);
  const [samplePayloadText, setSamplePayloadText] = useState(
    JSON.stringify(initialAuto.trigger.config?.samplePayload || {}, null, 2)
  );

  // Compute connected apps from added tools in allTools
  const connectedApps = useMemo(() => {
    const connectedKeys = new Set<string>();
    const addCandidateKey = (val: string) => {
      let raw = val.toLowerCase().trim();
      raw = raw.split(/\s+[–—-]\s+/)[0].trim();
      raw = raw.replace(/^@activepieces\/piece-/, '').replace(/^piece-/, '').replace(/^ap_/, '').replace(/^ap-/, '');
      if (!raw) return;
      connectedKeys.add(raw);
      connectedKeys.add(raw.replace(/[^a-z0-9]/g, ''));
      connectedKeys.add(raw.replace(/_/g, '-'));
      connectedKeys.add(raw.replace(/-/g, '_'));
      if (raw === 'brevo' || raw === 'sendinblue' || raw.includes('brevo') || raw.includes('sendinblue')) {
        connectedKeys.add('brevo');
        connectedKeys.add('sendinblue');
      }
    };

    const genericTypes = new Set(['mcp', 'custom_mcp', 'webhook', 'custom_webhook', 'integration', 'activepieces', 'activepieces_app', 'activepieces_subtool', 'mcp_subtool', 'api', 'custom']);

    for (const tool of (allTools || [])) {
      if (!tool) continue;
      const toolType = (tool.config?.type || '').toLowerCase();
      if (toolType === 'custom_webhook' || toolType === 'webhook' || toolType === 'mcp' || toolType === 'custom_mcp' || toolType === 'mcp_subtool') {
        continue;
      }
      const candidates = [
        tool.config?.integrationName,
        tool.config?.app,
        (tool.config?.type && !genericTypes.has(toolType)) ? tool.config.type : null,
        tool.name?.includes('__') ? tool.name.split('__')[0] : (tool.name ? tool.name.split(/\s+[–—-]\s+/)[0] : null),
        tool.displayName ? tool.displayName.split(/\s+[–—-]\s+/)[0] : null
      ].filter(Boolean);

      for (const c of candidates) {
        if (typeof c === 'string') {
          addCandidateKey(c);
        }
      }
    }

    return appTriggersData.filter(app => {
      const appId = app.id.toLowerCase();
      const appName = app.name.toLowerCase();
      return (
        connectedKeys.has(appId) ||
        connectedKeys.has(appName) ||
        connectedKeys.has(appId.replace(/[^a-z0-9]/g, '')) ||
        connectedKeys.has(appName.replace(/[^a-z0-9]/g, '')) ||
        connectedKeys.has(appId.replace(/_/g, '-')) ||
        connectedKeys.has(appId.replace(/-/g, '_'))
      );
    });
  }, [allTools, appTriggersData]);

  // Detected Input Variables (Trigger Vars for Manual/Webhook, Human Inputs for all)
  const detectedTriggerParams = useMemo(() => {
    const result: Array<{ key: string; isTrigger: boolean; isHuman: boolean; description: string }> = [];
    const seen = new Set<string>();

    const trigType = (auto.trigger?.type || '').toLowerCase();
    const isManualOrWebhook = ['manual', 'api', 'webhook'].includes(trigType);

    // 1. Scan trigger variables if trigger type is manual or webhook
    if (isManualOrWebhook) {
      const scanText = (text: string) => {
        if (!text || typeof text !== 'string') return;
        const mustacheRegex = /\{\{\s*(?:trigger|input)(?:\.output)?\.([a-zA-Z0-9_\-\.]+)\s*\}\}/g;
        let match;
        while ((match = mustacheRegex.exec(text)) !== null) {
          let key = match[1]?.trim().replace(/^(?:trigger|input)(?:\.output)?\./, '');
          if (key && !seen.has(key) && !['type','id','timestamp','status'].includes(key) && !key.startsWith('env.') && !key.startsWith('steps.')) {
            seen.add(key);
            result.push({
              key,
              isTrigger: true,
              isHuman: false,
              description: `Trigger input variable {{trigger.${key}}}`
            });
          }
        }
      };

      const scanObject = (val: any) => {
        if (!val) return;
        if (typeof val === 'string') scanText(val);
        else if (Array.isArray(val)) val.forEach(scanObject);
        else if (typeof val === 'object') Object.values(val).forEach(scanObject);
      };

      scanObject(auto.steps);
      scanObject(auto.outputTemplate);
      scanObject(auto.trigger);
    }

    // 2. Scan HUMAN & DYNAMIC mode step parameters in ALL automations
    if (Array.isArray(auto.steps)) {
      for (const step of auto.steps) {
        if (!step) continue;
        const stepAny = step as any;
        const paramModes = step.paramModes || stepAny.modes || {};
        const paramPrompts = step.paramPrompts || stepAny.prompts || stepAny.humanPrompts || {};
        const params = step.params || stepAny.arguments || {};

        const keys = new Set([...Object.keys(paramModes), ...Object.keys(params)]);
        for (const key of keys) {
          const val = params[key];
          const mode = paramModes[key] || (val && typeof val === 'object' ? val.mode || val.valueType : undefined);
          if (mode === 'human' || mode === 'human_in_the_loop') {
            if (!seen.has(key)) {
              seen.add(key);
              const prompt = paramPrompts[key] || (typeof val === 'object' && val?.prompt) || `Human interactive prompt for ${key}`;
              result.push({
                key,
                isTrigger: false,
                isHuman: true,
                description: `Human Input: ${prompt}`
              });
            }
          } else if (mode === 'dynamic') {
            if (!seen.has(key)) {
              seen.add(key);
              const prompt = paramPrompts[key] || `Dynamic client variable for ${key}`;
              result.push({
                key,
                isTrigger: false,
                isHuman: false,
                description: `Dynamic Variable: ${prompt}`
              });
            }
          }
        }
      }
    }

    return result;
  }, [auto.trigger?.type, auto.steps, auto.outputTemplate, auto.trigger]);

  // Keep selectedAppId synchronized with connectedApps if currently unset or invalid
  useEffect(() => {
    if (connectedApps.length > 0) {
      const currentConfigApp = auto.trigger.config?.app;
      const matchingConfigApp = connectedApps.find(
        a => a.id === currentConfigApp || a.name.toLowerCase() === String(auto.trigger.config?.appName || '').toLowerCase()
      );
      const matchingSelectedApp = connectedApps.find(a => a.id === selectedAppId);

      if (!matchingSelectedApp) {
        setSelectedAppId((matchingConfigApp || connectedApps[0]).id);
      }

      if (auto.trigger.type === 'app_event' && !matchingConfigApp) {
        const firstApp = connectedApps[0];
        const firstTrig = firstApp.triggers?.[0];
        const defaultPayload = firstTrig?.sampleData || {
          event: firstTrig?.name || 'event',
          app: firstApp.id,
          timestamp: new Date().toISOString(),
          data: { sample_key: 'sample_value' }
        };
        updateTrigger('app_event', {
          app: firstApp.id,
          appName: firstApp.name,
          triggerName: firstTrig?.name || '',
          triggerDisplayName: firstTrig?.displayName || firstTrig?.name || '',
          triggerDescription: firstTrig?.description || '',
          triggerType: firstTrig?.type || 'WEBHOOK',
          samplePayload: defaultPayload
        });
        setSamplePayloadText(JSON.stringify(defaultPayload, null, 2));
      }
    }
  }, [connectedApps, selectedAppId, auto.trigger.type, auto.trigger.config?.app]);

  // Handle connecting a new integration app from the modal
  const handleConnectIntegration = async (integrationName: string, credentials: any, vaultSecretId?: string) => {
    try {
      const sanitizedCredentials = { ...credentials };
      if (integrationName === 'MCP Client Tool' && sanitizedCredentials.bearerToken) {
        delete sanitizedCredentials.bearerToken;
      }

      const isMcp = integrationName === 'Custom Connector (MCP)' || 
                    integrationName === 'MCP Client Tool' || 
                    integrationName === 'custom-mcp' ||
                    integrationName === 'Import server.json (MCP)' ||
                    integrationName.includes('server.json') ||
                    Boolean(credentials.url) ||
                    Boolean(credentials.serverJson);
      
      const name = credentials.customName || integrationName;
      let description = `${integrationName} Integration Tool`;
      let schema: any = { type: 'object', properties: {} };
      const config: any = {
        type: isMcp ? 'mcp' : 'integration',
        integrationName,
        credentials: sanitizedCredentials,
        vaultSecretId,
        isDeployed: true
      };

      if (isMcp) {
        schema = { type: 'mcp', properties: {} };
        if (credentials.serverJson) {
          try {
            const normConfig = normalizeMcpConfig(credentials.serverJson);
            config.mcpConfig = normConfig;
            config.serverJson = typeof credentials.serverJson === 'string' ? JSON.parse(credentials.serverJson) : credentials.serverJson;
          } catch (e) {
            console.error('Failed to parse server.json', e);
          }
        } else if (credentials.url) {
          const normConfig = normalizeMcpConfig({
            url: credentials.url,
            transportType: credentials.transportType || 'sse',
            bearerToken: credentials.bearerToken
          });
          config.mcpConfig = normConfig;
          config.serverJson = buildMcpServerJson(credentials.customName || 'MCP Client Tool', normConfig);
        }
      }

      const effectiveUser = auto.userId || userId || localStorage.getItem('githubUsername') || 'admin';
      const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';

      const res = await fetch('/api/tools', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name,
          description,
          schema,
          config
        })
      });

      if (res.ok && onRefreshTools) {
        onRefreshTools();
      }

      // Auto-select the connected app and its first trigger event
      const intSlug = integrationName.toLowerCase().replace(/[^a-z0-9]/g, '');
      const matchingApp = appTriggersData.find(a => 
        a.id.toLowerCase().replace(/[^a-z0-9]/g, '') === intSlug ||
        a.name.toLowerCase().replace(/[^a-z0-9]/g, '') === intSlug
      );

      if (matchingApp) {
        setSelectedAppId(matchingApp.id);
        const firstTrig = matchingApp.triggers?.[0];
        const defaultPayload = firstTrig?.sampleData || {
          event: firstTrig?.name || 'event',
          app: matchingApp.id,
          timestamp: new Date().toISOString(),
          data: { sample_key: 'sample_value' }
        };
        updateTrigger('app_event', {
          app: matchingApp.id,
          appName: matchingApp.name,
          triggerName: firstTrig?.name || '',
          triggerDisplayName: firstTrig?.displayName || firstTrig?.name || '',
          triggerDescription: firstTrig?.description || '',
          triggerType: firstTrig?.type || 'WEBHOOK',
          samplePayload: defaultPayload
        });
        setSamplePayloadText(JSON.stringify(defaultPayload, null, 2));
      }
    } catch (err) {
      console.error('Failed to create integration tool from canvas:', err);
    } finally {
      setIntegrationModalOpen(false);
    }
  };

  // Step testing and flow execution state
  const [testingStepId, setTestingStepId] = useState<string | null>(null);
  const [stepStates, setStepStates] = useState<Record<string, StepExecutionState>>({});
  const [isFlowRunning, setIsFlowRunning] = useState(false);
  const [showInputModal, setShowInputModal] = useState(false);
  const [showStepInputModal, setShowStepInputModal] = useState(false);
  const [showFlowInputModal, setShowFlowInputModal] = useState(false);
  const [testingStepForModal, setTestingStepForModal] = useState<AutomationStep | null>(null);
  const [configuringStepIdx, setConfiguringStepIdx] = useState<number | null>(null);
  const [expandedPillSections, setExpandedPillSections] = useState<Record<string, boolean>>({});
  const [sidebarWidth, setSidebarWidth] = useState(380);
  const [leftPaneWidth, setLeftPaneWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('automation_left_pane_width');
      if (saved) {
        const parsed = Number(saved);
        if (!isNaN(parsed) && parsed >= 240 && parsed <= 700) return parsed;
      }
    } catch {}
    return 320;
  });
  const [isResizingLeft, setIsResizingLeft] = useState(false);
  const [stepResultHeights, setStepResultHeights] = useState<Record<string, number>>({});
  const [copiedStepId, setCopiedStepId] = useState<string | null>(null);
  const [isStepModalMaximized, setIsStepModalMaximized] = useState(false);

  const handleCopyOutput = (stepId: string, resultData: any) => {
    try {
      const text = typeof resultData === 'string' ? resultData : JSON.stringify(resultData, null, 2);
      navigator.clipboard.writeText(text);
      setCopiedStepId(stepId);
      setTimeout(() => {
        setCopiedStepId(null);
      }, 2000);
    } catch (err) {
      console.error('Failed to copy output:', err);
    }
  };

  const handleStartResizeLeft = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizingLeft(true);
    const startX = e.clientX;
    const startWidth = leftPaneWidth;

    const onMouseMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX;
      const maxW = Math.max(300, Math.min(680, window.innerWidth - 300));
      const nextW = Math.max(240, Math.min(maxW, startWidth + delta));
      setLeftPaneWidth(nextW);
    };

    const onMouseUp = () => {
      setIsResizingLeft(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      try {
        localStorage.setItem('automation_left_pane_width', String(leftPaneWidth));
      } catch {}
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleResizeOutputDrag = (stepId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const initialHeight = stepResultHeights[stepId] || 180;

    const onMouseMove = (ev: MouseEvent) => {
      const deltaY = ev.clientY - startY;
      const newH = Math.max(100, Math.min(850, initialHeight + deltaY));
      setStepResultHeights(prev => ({ ...prev, [stepId]: newH }));
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };
  const [leftPaneOpen, setLeftPaneOpen] = useState(true);
  const [rightPaneOpen, setRightPaneOpen] = useState(true);
  const [activeInspectorTab, setActiveInspectorTab] = useState<'output' | 'step_inspector'>('output');
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [variablesSearch, setVariablesSearch] = useState('');
  const [testInputValues, setTestInputValues] = useState<Record<string, any>>({});
  const [flowError, setFlowError] = useState<string | null>(null);
  const [finalOutput, setFinalOutput] = useState<any>(null);

  const togglePillSection = (sectionId: string) => {
    setExpandedPillSections(prev => ({
      ...prev,
      [sectionId]: !prev[sectionId]
    }));
  };

  useEffect(() => {
    const fetchAppTriggers = async () => {
      setLoadingAppTriggers(true);
      try {
        const res = await fetch('/api/app-triggers');
        if (res.ok) {
          const data = await res.json();
          if (data.apps && Array.isArray(data.apps)) {
            setAppTriggersData(data.apps);
          }
        }
      } catch (e) {
        console.error('Failed to fetch app triggers:', e);
      } finally {
        setLoadingAppTriggers(false);
      }
    };
    fetchAppTriggers();
  }, []);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || localStorage.getItem('apiKey') || '';
    const effectiveUser = auto.userId || userId || localStorage.getItem('githubUsername') || 'admin';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  };

  // Approval Trigger state
  const [approvalRulesList, setApprovalRulesList] = useState<any[]>([]);
  const [loadingApprovalRules, setLoadingApprovalRules] = useState(false);
  const [approvalRuleSearch, setApprovalRuleSearch] = useState('');
  const [copiedPillExpr, setCopiedPillExpr] = useState<string | null>(null);
  const [isSimulatingApproval, setIsSimulatingApproval] = useState(false);
  const [approvalSimResult, setApprovalSimResult] = useState<any | null>(null);

  const fetchApprovalRules = async () => {
    setLoadingApprovalRules(true);
    try {
      const headers = getAuthHeaders();
      const res = await fetch('/api/rules', { headers });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setApprovalRulesList(data);
        }
      }
    } catch (e) {
      console.error('Failed to fetch approval rules:', e);
    } finally {
      setLoadingApprovalRules(false);
    }
  };

  useEffect(() => {
    fetchApprovalRules();
  }, []);

  const currentApprovalRule = useMemo(() => {
    if (auto.trigger.type !== 'approval') return null;
    const ruleId = auto.trigger.config?.approvalRuleId;
    const toolName = auto.trigger.config?.toolName;
    return approvalRulesList.find(r => (ruleId && r.id === ruleId) || (toolName && r.toolName === toolName)) || null;
  }, [auto.trigger, approvalRulesList]);

  // Detected parameters from the selected rule and tool
  const currentRuleParamFields = useMemo<ToolParamField[]>(() => {
    if (auto.trigger.type !== 'approval') return [];
    
    // 1. Tool match
    const ruleToolName = auto.trigger.config?.toolName || currentApprovalRule?.toolName || '';
    const matchedTool = (allTools || []).find((t: any) => {
      if (!t) return false;
      const tName = (t.name || '').toLowerCase().trim();
      const rName = ruleToolName.toLowerCase().trim();
      return tName === rName || t.id === ruleToolName;
    });

    let fields: ToolParamField[] = [];
    if (matchedTool) {
      fields = extractToolParams(matchedTool);
    }

    // 2. Condition variables
    const condition = auto.trigger.config?.condition || currentApprovalRule?.condition || '';
    if (condition && typeof condition === 'string') {
      const tokens = condition.match(/[a-zA-Z_][a-zA-Z0-9_]*/g);
      if (tokens) {
        const reserved = new Set([
          'and', 'or', 'not', 'true', 'false', 'null', 'undefined', 'length', 'includes', 
          'if', 'else', 'return', 'var', 'let', 'const', 'typeof', 'math', 'string', 'number'
        ]);
        for (const token of tokens) {
          if (!reserved.has(token.toLowerCase()) && !fields.some(f => f.name === token)) {
            fields.push({
              name: token,
              label: token.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
              type: token.toLowerCase().includes('amount') || token.toLowerCase().includes('count') || token.toLowerCase().includes('limit') ? 'number' : 'string',
              description: `Condition argument '${token}' from approval rule`,
              required: true,
              defaultValue: token.toLowerCase().includes('amount') ? 150 : (token.toLowerCase().includes('id') ? 'id_9281' : `sample_${token}`)
            });
          }
        }
      }
    }

    // 3. Known fallbacks if empty
    if (fields.length === 0) {
      const toolLower = ruleToolName.toLowerCase();
      if (toolLower.includes('refund') || toolLower.includes('stripe') || toolLower.includes('payment')) {
        fields = [
          { name: 'charge_id', label: 'Charge ID', type: 'string', description: 'Stripe charge identifier', required: true, defaultValue: 'ch_3MtwxX2eZvKYlo2C1gV8' },
          { name: 'amount', label: 'Refund Amount', type: 'number', description: 'Amount to refund ($)', required: true, defaultValue: 150 },
          { name: 'currency', label: 'Currency', type: 'string', description: 'Payment currency code', required: false, defaultValue: 'usd' },
          { name: 'reason', label: 'Reason', type: 'string', description: 'Refund reason', required: false, defaultValue: 'requested_by_customer' }
        ];
      } else if (toolLower.includes('bash') || toolLower.includes('command') || toolLower.includes('exec') || toolLower.includes('shell')) {
        fields = [
          { name: 'command', label: 'Command', type: 'string', description: 'Bash command string to run', required: true, defaultValue: 'rm -rf /tmp/cache' },
          { name: 'timeout', label: 'Timeout', type: 'number', description: 'Timeout in seconds', required: false, defaultValue: 30 }
        ];
      } else if (toolLower.includes('sql') || toolLower.includes('db') || toolLower.includes('query')) {
        fields = [
          { name: 'sql_statement', label: 'SQL Statement', type: 'string', description: 'Query to execute', required: true, defaultValue: 'DROP TABLE IF EXISTS old_logs;' },
          { name: 'database', label: 'Database', type: 'string', description: 'Target database name', required: false, defaultValue: 'production' }
        ];
      } else if (toolLower.includes('email') || toolLower.includes('send') || toolLower.includes('mail')) {
        fields = [
          { name: 'to', label: 'To Recipient', type: 'string', description: 'Email address', required: true, defaultValue: 'security@company.com' },
          { name: 'subject', label: 'Email Subject', type: 'string', description: 'Email subject header', required: true, defaultValue: 'Critical Approval Required' },
          { name: 'body', label: 'Email Body', type: 'string', description: 'Email message text', required: true, defaultValue: 'Approval rule matched.' }
        ];
      } else {
        fields = [
          { name: 'action', label: 'Action', type: 'string', description: 'Guarded tool operation', required: true, defaultValue: ruleToolName || 'execute' },
          { name: 'target_id', label: 'Target ID', type: 'string', description: 'Identifier of target entity', required: false, defaultValue: 'res_88192' },
          { name: 'requested_by', label: 'Requested By', type: 'string', description: 'Initiating user or agent', required: false, defaultValue: 'agent_gemini' },
          { name: 'parameters', label: 'Parameters', type: 'object', description: 'Tool arguments dictionary', required: false, defaultValue: { priority: 'urgent' } }
        ];
      }
    }

    return fields;
  }, [auto.trigger, currentApprovalRule, allTools]);

  const handleSelectApprovalRule = (rule: any) => {
    const matchedTool = (allTools || []).find((t: any) => {
      if (!t) return false;
      const tName = (t.name || '').toLowerCase().trim();
      const rName = (rule.toolName || '').toLowerCase().trim();
      return tName === rName || t.id === rule.toolName;
    });

    let fields: ToolParamField[] = [];
    if (matchedTool) {
      fields = extractToolParams(matchedTool);
    }

    const conditionFields = new Set<string>();
    if (rule.condition && typeof rule.condition === 'string') {
      const tokens = rule.condition.match(/[a-zA-Z_][a-zA-Z0-9_]*/g);
      if (tokens) {
        const reserved = new Set([
          'and', 'or', 'not', 'true', 'false', 'null', 'undefined', 'length', 'includes', 
          'if', 'else', 'return', 'var', 'let', 'const', 'typeof', 'math', 'string', 'number'
        ]);
        for (const token of tokens) {
          if (!reserved.has(token.toLowerCase()) && !fields.some(f => f.name === token)) {
            conditionFields.add(token);
          }
        }
      }
    }

    conditionFields.forEach(fieldName => {
      fields.push({
        name: fieldName,
        label: fieldName.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
        type: fieldName.toLowerCase().includes('amount') || fieldName.toLowerCase().includes('count') || fieldName.toLowerCase().includes('limit') ? 'number' : 'string',
        description: `Condition argument '${fieldName}' from approval rule`,
        required: true,
        defaultValue: fieldName.toLowerCase().includes('amount') ? 150 : (fieldName.toLowerCase().includes('id') ? 'id_9281' : `sample_${fieldName}`)
      });
    });

    if (fields.length === 0) {
      const toolLower = (rule.toolName || '').toLowerCase();
      if (toolLower.includes('refund') || toolLower.includes('stripe') || toolLower.includes('payment')) {
        fields = [
          { name: 'charge_id', label: 'Charge ID', type: 'string', description: 'Stripe charge identifier', required: true, defaultValue: 'ch_3MtwxX2eZvKYlo2C1gV8' },
          { name: 'amount', label: 'Refund Amount', type: 'number', description: 'Amount to refund ($)', required: true, defaultValue: 150 },
          { name: 'currency', label: 'Currency', type: 'string', description: 'Payment currency code', required: false, defaultValue: 'usd' },
          { name: 'reason', label: 'Reason', type: 'string', description: 'Refund reason', required: false, defaultValue: 'requested_by_customer' }
        ];
      } else if (toolLower.includes('bash') || toolLower.includes('command') || toolLower.includes('exec') || toolLower.includes('shell')) {
        fields = [
          { name: 'command', label: 'Command', type: 'string', description: 'Bash command string to run', required: true, defaultValue: 'rm -rf /tmp/cache' },
          { name: 'timeout', label: 'Timeout', type: 'number', description: 'Timeout in seconds', required: false, defaultValue: 30 }
        ];
      } else if (toolLower.includes('sql') || toolLower.includes('db') || toolLower.includes('query')) {
        fields = [
          { name: 'sql_statement', label: 'SQL Statement', type: 'string', description: 'Query to execute', required: true, defaultValue: 'DROP TABLE IF EXISTS old_logs;' },
          { name: 'database', label: 'Database', type: 'string', description: 'Target database name', required: false, defaultValue: 'production' }
        ];
      } else {
        fields = [
          { name: 'action', label: 'Action', type: 'string', description: 'Guarded tool operation', required: true, defaultValue: rule.toolName || 'execute' },
          { name: 'target_id', label: 'Target ID', type: 'string', description: 'Identifier of target entity', required: false, defaultValue: 'res_88192' },
          { name: 'requested_by', label: 'Requested By', type: 'string', description: 'Initiating user or agent', required: false, defaultValue: 'agent_gemini' },
          { name: 'parameters', label: 'Parameters', type: 'object', description: 'Tool arguments dictionary', required: false, defaultValue: { priority: 'urgent' } }
        ];
      }
    }

    const toolArgs: Record<string, any> = {};
    for (const f of fields) {
      if (f.defaultValue !== undefined) {
        toolArgs[f.name] = f.defaultValue;
      } else if (f.type === 'number') {
        toolArgs[f.name] = 100;
      } else if (f.type === 'boolean') {
        toolArgs[f.name] = true;
      } else if (f.type === 'object') {
        toolArgs[f.name] = { key: 'value' };
      } else if (f.type === 'array') {
        toolArgs[f.name] = ['item1', 'item2'];
      } else {
        toolArgs[f.name] = `sample_${f.name}`;
      }
    }

    const samplePayload: Record<string, any> = {
      taskId: 'task_' + Math.random().toString(36).substring(2, 8),
      ruleId: rule.id,
      ruleName: rule.name || rule.toolName,
      toolName: rule.toolName,
      agentName: 'Agent (Gemini)',
      riskLevel: rule.securityLevel || 'HIGH',
      status: 'PENDING_APPROVAL',
      action: rule.action || 'REQUIRE_APPROVAL',
      condition: rule.condition || '',
      ttl: parseInt(rule.ttl || '30', 10),
      timestamp: new Date().toISOString(),
      requestedAt: new Date().toISOString(),
      payload: toolArgs,
      ...toolArgs
    };

    updateTrigger('approval', {
      approvalRuleId: rule.id,
      approvalRuleName: rule.name || rule.toolName,
      toolName: rule.toolName,
      securityLevel: rule.securityLevel || 'HIGH',
      action: rule.action || 'REQUIRE_APPROVAL',
      condition: rule.condition || '',
      ruleParams: fields.map(f => f.name),
      samplePayload
    });

    setSamplePayloadText(JSON.stringify(samplePayload, null, 2));
  };

  const handleCopyPill = (pillExpr: string) => {
    navigator.clipboard.writeText(pillExpr);
    setCopiedPillExpr(pillExpr);
    setTimeout(() => setCopiedPillExpr(null), 2000);
  };

  const handleTestApprovalTrigger = async () => {
    setIsSimulatingApproval(true);
    setApprovalSimResult(null);
    try {
      let payloadObj = auto.trigger.config?.samplePayload || {};
      try {
        payloadObj = JSON.parse(samplePayloadText);
      } catch (e) {}

      const headers = getAuthHeaders();
      const endpoint = auto.id && !auto.id.startsWith('draft_')
        ? `/api/automations/${auto.id}/test-approval-trigger`
        : `/api/automations/test-run`;

      const bodyData = auto.id && !auto.id.startsWith('draft_')
        ? { payload: payloadObj }
        : { automation: auto, inputPayload: payloadObj };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyData)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to simulate approval trigger');
      setApprovalSimResult(data);
    } catch (err: any) {
      setApprovalSimResult({ error: err.message || 'Trigger simulation failed' });
    } finally {
      setIsSimulatingApproval(false);
    }
  };

  const handleCreateSampleRule = async () => {
    try {
      const headers = getAuthHeaders();
      const sampleRule = {
        toolName: 'stripe_refund_charge',
        condition: 'amount > 100',
        action: 'REQUIRE_APPROVAL',
        securityLevel: 'HIGH',
        responseMode: 'ttd',
        ttl: 30,
        isActive: true
      };
      const res = await fetch('/api/rules', {
        method: 'POST',
        headers,
        body: JSON.stringify(sampleRule)
      });
      if (res.ok) {
        const created = await res.json();
        const fullRule = { ...sampleRule, id: created.id };
        setApprovalRulesList(prev => [fullRule, ...prev]);
        handleSelectApprovalRule(fullRule);
      }
    } catch (e) {
      console.error('Failed to create sample rule:', e);
    }
  };

  const filteredApprovalRules = useMemo(() => {
    if (!approvalRuleSearch.trim()) return approvalRulesList;
    const q = approvalRuleSearch.toLowerCase();
    return approvalRulesList.filter(r => 
      (r.toolName && r.toolName.toLowerCase().includes(q)) ||
      (r.id && r.id.toLowerCase().includes(q)) ||
      (r.condition && r.condition.toLowerCase().includes(q)) ||
      (r.securityLevel && r.securityLevel.toLowerCase().includes(q))
    );
  }, [approvalRulesList, approvalRuleSearch]);

  useEffect(() => {
    setAuto(initialAuto);
    setJsonText(JSON.stringify(initialAuto, null, 2));
  }, [initialAuto]);

  // Extract detected input parameters from steps or trigger config
  const detectedInputs = React.useMemo(() => {
    const inputsSet = new Set<string>();
    if (auto.trigger?.config?.inputSchema) {
      Object.keys(auto.trigger.config.inputSchema).forEach(k => inputsSet.add(k));
    }
    const str = JSON.stringify(auto.steps);
    const matches = str.matchAll(/\{\{input\.([a-zA-Z0-9_-]+)\}\}/g);
    for (const m of matches) {
      if (m[1]) inputsSet.add(m[1]);
    }
    return Array.from(inputsSet);
  }, [auto]);

  const handleSave = async () => {
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      let dataToSave = auto;
      if (activeTab === 'json') {
        try {
          dataToSave = JSON.parse(jsonText);
        } catch (e: any) {
          setJsonError('Invalid JSON format: ' + e.message);
          setIsSaving(false);
          return;
        }
      }
      await onSave(dataToSave);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      console.error('Save failed:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const updateTrigger = (type: AutomationTriggerType, config: any = {}) => {
    const updated: Automation = {
      ...auto,
      trigger: {
        type,
        config: {
          ...auto.trigger.config,
          ...config
        }
      }
    };
    setAuto(updated);
    setJsonText(JSON.stringify(updated, null, 2));
  };

  const addStep = (index?: number, type: 'tool' | 'code' | 'transform' | 'condition' = 'tool') => {
    const stepNumber = auto.steps.length + 1;
    const newStep: AutomationStep = {
      id: `step_${Date.now().toString(36)}`,
      name: type === 'tool' 
        ? `Tool Step ${stepNumber}` 
        : type === 'transform' 
        ? `Data Transform ${stepNumber}` 
        : type === 'condition' 
        ? `If / Else Branch ${stepNumber}` 
        : `Step ${stepNumber}`,
      type,
      serverId: 'master',
      toolName: allTools[0]?.name || '',
      params: {},
      paramModes: {},
      paramPrompts: {},
      conditionConfig: type === 'condition' ? {
        mode: 'if_else',
        combinator: 'and',
        rules: [{
          id: `rule_${Date.now().toString(36)}`,
          field: '{{trigger}}',
          operator: 'is_not_empty'
        }],
        thenAction: 'continue',
        elseAction: 'stop'
      } : undefined,
      transformConfig: type === 'transform' ? {
        mode: 'visual',
        category: 'text',
        operation: 'template',
        params: {
          template: '{{trigger}}'
        }
      } : undefined,
      code: type === 'code' || type === 'transform' ? 'return steps;' : undefined,
      onError: 'stop'
    };

    const newSteps = [...auto.steps];
    if (typeof index === 'number') {
      newSteps.splice(index + 1, 0, newStep);
    } else {
      newSteps.push(newStep);
    }

    const updated = { ...auto, steps: newSteps };
    setAuto(updated);
    setJsonText(JSON.stringify(updated, null, 2));
  };

  const updateStep = (index: number, partial: Partial<AutomationStep>) => {
    setAuto(prevAuto => {
      const newSteps = [...prevAuto.steps];
      if (!newSteps[index]) return prevAuto;
      newSteps[index] = { ...newSteps[index], ...partial };
      const updated = { ...prevAuto, steps: newSteps };
      setJsonText(JSON.stringify(updated, null, 2));
      return updated;
    });
  };

  const removeStep = (index: number) => {
    const newSteps = auto.steps.filter((_, i) => i !== index);
    const updated = { ...auto, steps: newSteps };
    setAuto(updated);
    setJsonText(JSON.stringify(updated, null, 2));
  };

  const moveStep = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === auto.steps.length - 1) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    const newSteps = [...auto.steps];
    const temp = newSteps[index];
    newSteps[index] = newSteps[targetIdx];
    newSteps[targetIdx] = temp;
    const updated = { ...auto, steps: newSteps };
    setAuto(updated);
    setJsonText(JSON.stringify(updated, null, 2));
  };

  const testSingleStep = async (step: AutomationStep, customInputs: Record<string, any> = {}) => {
    setTestingStepId(step.id);
    
    // Check if step has AI parameters to show visual clue
    const paramModes = step.paramModes || {};
    const aiKeys = Object.entries(paramModes).filter(([_, m]) => m === 'ai').map(([k]) => k);

    setStepStates(prev => ({
      ...prev,
      [step.id]: { 
        status: 'running',
        isAiGenerating: aiKeys.length > 0,
        aiParamName: aiKeys.join(', ')
      }
    }));

    try {
      const mergedInputs = { ...testInputValues, ...customInputs };
      const stepToExecute = { ...step };
      if (customInputs && Object.keys(customInputs).length > 0) {
        stepToExecute.params = { ...(step.params || {}), ...customInputs };
      }

      const res = await fetch('/api/automations/test-run', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          automation: {
            ...auto,
            steps: [stepToExecute]
          },
          inputPayload: mergedInputs
        })
      });
      const data = await res.json();
      const stepRes = data.stepResults?.[0] || data;
      const isSuccess = stepRes.status === 'SUCCESS' || (!data.error && res.ok);

      setStepStates(prev => ({
        ...prev,
        [step.id]: {
          status: isSuccess ? 'success' : 'failed',
          result: stepRes.output || stepRes,
          error: stepRes.error || (isSuccess ? undefined : data.error),
          durationMs: stepRes.durationMs || 120,
          isAiGenerating: false
        }
      }));
    } catch (err: any) {
      setStepStates(prev => ({
        ...prev,
        [step.id]: {
          status: 'failed',
          error: err.message || 'Single step test failed',
          isAiGenerating: false
        }
      }));
    } finally {
      setTestingStepId(null);
    }
  };

  const handleTestStepButtonClick = (step: AutomationStep) => {
    const paramModes = step.paramModes || {};
    const hasHuman = Object.values(paramModes).some(m => m === 'human');
    if (hasHuman) {
      // Only human inputs require blocking modal input
      setTestingStepForModal(step);
      setShowStepInputModal(true);
    } else {
      // AI and dynamic parameters execute directly with auto-synthesis
      testSingleStep(step, testInputValues);
    }
  };

  const runTestFlow = async (inputs: Record<string, any> = {}) => {
    setIsFlowRunning(true);
    setFlowError(null);
    setFinalOutput(null);

    // Reset all step states to idle
    const initialStates: Record<string, StepExecutionState> = {};
    auto.steps.forEach(s => {
      initialStates[s.id] = { status: 'idle' };
    });
    setStepStates(initialStates);

    try {
      const res = await fetch('/api/automations/test-run', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ automation: auto, inputPayload: inputs })
      });

      const data = await res.json();
      if (!res.ok || (data.error && !data.stepResults)) {
        throw new Error(data.error || 'Execution failed');
      }

      const stepResultsList = data.stepResults || [];

      // Sequentially animate step execution one by one
      for (let i = 0; i < auto.steps.length; i++) {
        const step = auto.steps[i];

        // 1. Mark step as running (shows green running lines around step card!)
        setStepStates(prev => ({
          ...prev,
          [step.id]: { status: 'running' }
        }));

        // Allow visual delay for running animation step-by-step
        await new Promise(resolve => setTimeout(resolve, 850));

        // 2. Get step execution result
        const stepRes = stepResultsList.find((sr: any) => sr.stepId === step.id || sr.stepName === step.name) 
          || stepResultsList[i] 
          || { status: 'SUCCESS', output: { message: 'Step completed successfully' }, durationMs: 140 };

        const isSuccess = stepRes.status === 'SUCCESS';

        // 3. Update step state to success (solid green border!) or failed (red border)
        setStepStates(prev => ({
          ...prev,
          [step.id]: {
            status: isSuccess ? 'success' : 'failed',
            result: stepRes.output || stepRes,
            error: stepRes.error,
            durationMs: stepRes.durationMs || 150
          }
        }));

        // Stop if step failed and onError is stop
        if (!isSuccess && step.onError !== 'continue') {
          for (let j = i + 1; j < auto.steps.length; j++) {
            setStepStates(prev => ({
              ...prev,
              [auto.steps[j].id]: { status: 'idle', error: 'Skipped due to upstream failure' }
            }));
          }
          break;
        }
      }

      if (data.status === 'FAILED' || data.error) {
        setFlowError(data.error || 'Pipeline execution failed at one of the steps');
      } else {
        setFinalOutput(data.output !== undefined ? data.output : data);
      }
    } catch (err: any) {
      setFlowError(err.message || 'Workflow test run encountered an error');
    } finally {
      setIsFlowRunning(false);
    }
  };

  const handleTestFlowClick = () => {
    const hasInteractive = auto.steps.some(s => {
      const pModes = s.paramModes || {};
      return Object.values(pModes).some(m => m === 'human' || m === 'ai');
    });

    if (hasInteractive || detectedInputs.length > 0) {
      setShowFlowInputModal(true);
    } else {
      runTestFlow(testInputValues);
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-slate-100/70 text-slate-900 min-h-0 overflow-hidden">
      {/* Studio Topbar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-white border-b border-slate-200 shrink-0 z-[2] shadow-2xs w-full">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBack}
            className="p-1.5 text-slate-500 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer shrink-0"
            title="Back to automations list"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          
          <div className="h-5 w-px bg-slate-200 shrink-0"></div>

          <div className="flex items-center gap-2 min-w-0">
            <input
              type="text"
              value={auto.name}
              onChange={(e) => {
                const updated = { ...auto, name: e.target.value };
                setAuto(updated);
                setJsonText(JSON.stringify(updated, null, 2));
              }}
              placeholder="Automation Name"
              className="text-sm font-bold bg-transparent hover:bg-slate-50 focus:bg-white border border-transparent hover:border-slate-200 focus:border-indigo-500 rounded px-2 py-1 text-slate-900 focus:outline-none transition-all truncate max-w-[220px] md:max-w-xs"
            />
            
            <span className="text-[11px] text-slate-500 font-mono bg-slate-100 px-2 py-0.5 rounded border border-slate-200 hidden sm:inline-block shrink-0">
              {auto.id || 'draft'}
            </span>
            
            <span className="text-xs text-slate-500 bg-slate-100/80 px-2 py-0.5 rounded font-medium border border-slate-200/80 hidden md:inline-block shrink-0">
              {auto.steps.length} {auto.steps.length === 1 ? 'step' : 'steps'}
            </span>
            
            <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-bold border border-emerald-200 hidden lg:inline-flex items-center gap-1 shrink-0">
              <Zap className="w-3 h-3 text-emerald-600" />
              <span>Deterministic</span>
            </span>
          </div>
        </div>

        {/* Topbar Actions Cluster */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Status Switcher */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
            <button
              onClick={() => {
                const updated = { ...auto, status: 'active' as 'active' };
                setAuto(updated);
                setJsonText(JSON.stringify(updated, null, 2));
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                auto.status === 'active' 
                  ? 'bg-emerald-600 text-white shadow-2xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active
            </button>
            <button
              onClick={() => {
                const updated = { ...auto, status: 'draft' as 'draft' };
                setAuto(updated);
                setJsonText(JSON.stringify(updated, null, 2));
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                auto.status === 'draft' 
                  ? 'bg-amber-500 text-white shadow-2xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Draft
            </button>
          </div>

          {/* View mode toggle */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs hidden sm:flex">
            <button
              onClick={() => setActiveTab('canvas')}
              className={`py-1 px-2.5 rounded-md font-bold transition-all cursor-pointer ${
                activeTab === 'canvas' 
                  ? 'bg-white text-indigo-700 shadow-2xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Visual Flow
            </button>
            <button
              onClick={() => setActiveTab('json')}
              className={`py-1 px-2.5 rounded-md font-bold transition-all cursor-pointer ${
                activeTab === 'json' 
                  ? 'bg-white text-slate-800 shadow-2xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              JSON DSL
            </button>
          </div>

          <div className="h-5 w-px bg-slate-200 hidden md:block"></div>

          {/* Pane Toggles */}
          <button
            type="button"
            onClick={() => setLeftPaneOpen(!leftPaneOpen)}
            className={`p-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              leftPaneOpen 
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700 shadow-2xs' 
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
            title={leftPaneOpen ? 'Hide Variables & Input Pills' : 'Show Variables & Input Pills'}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Variables</span>
          </button>

          <button
            type="button"
            onClick={() => setRightPaneOpen(!rightPaneOpen)}
            className={`p-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              rightPaneOpen 
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700 shadow-2xs' 
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
            title={rightPaneOpen ? 'Hide Inspector & Output' : 'Show Inspector & Output'}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Inspector</span>
          </button>

          {/* Test Run Button */}
          <button
            onClick={handleTestFlowClick}
            disabled={isFlowRunning}
            className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            {isFlowRunning ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span className="hidden md:inline">Executing...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Test Flow</span>
              </>
            )}
          </button>

          {/* Save Button */}
          <button
            onClick={handleSave}
            disabled={isSaving}
            className={`flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              saveSuccess 
                ? 'bg-emerald-600 text-white shadow-xs' 
                : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
            }`}
          >
            {isSaving ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : saveSuccess ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{isSaving ? 'Saving...' : saveSuccess ? 'Saved!' : 'Save'}</span>
          </button>
        </div>
      </div>

      {/* 3-Pane Body Workspace */}
      <div className="flex-1 flex overflow-hidden relative bg-slate-100/60 min-h-0 w-full">
        {/* PANE 1: LEFT SIDEBAR - VARIABLES & CONTEXT PILLS */}
        {leftPaneOpen && (
          <>
            <div 
              style={{ width: `${leftPaneWidth}px`, maxWidth: '85vw' }}
              className="bg-white border-r border-slate-200 flex flex-col shrink-0 h-full overflow-hidden shadow-xs z-10 animate-in slide-in-from-left duration-200 select-none md:select-auto"
            >
              <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Layers className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="text-xs font-bold text-slate-800 truncate">Variables & Inputs</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLeftPaneOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer"
                  title="Close variables panel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Variables Search Bar */}
              <div className="p-2 border-b border-slate-100 bg-white shrink-0">
                <div className="relative">
                  <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filter variables or keys..."
                    value={variablesSearch}
                    onChange={(e) => setVariablesSearch(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-7 pr-2 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Pills Explorer List */}
              <div className="p-2.5 flex-1 overflow-y-auto space-y-2.5">
                {/* Trigger Payload Group */}
                {(() => {
                  const triggerPayload = auto.trigger.config?.samplePayload || (
                    auto.trigger.type === 'app_event' 
                      ? { event: auto.trigger.config?.triggerName || 'app_event', app: auto.trigger.config?.app || 'app' }
                      : auto.trigger.config?.inputSchema 
                        ? Object.keys(auto.trigger.config.inputSchema).reduce((acc, k) => ({ ...acc, [k]: `sample_${k}` }), {}) 
                        : { payload: 'trigger_event_payload' }
                  );
                  const rootPills = parseDataToPillNodes(triggerPayload, 'trigger');
                  const isExpanded = Boolean(expandedPillSections['trigger'] || variablesSearch);

                  return (
                    <div className="border border-slate-200/90 rounded-xl overflow-hidden bg-white shadow-2xs transition-all">
                      <button
                        type="button"
                        onClick={() => togglePillSection('trigger')}
                        className="w-full px-2.5 py-2 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left select-none group"
                      >
                        <div className="flex items-center gap-2 overflow-hidden min-w-0">
                          <div className="w-5 h-5 rounded-md bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                            <Zap className="w-3 h-3 fill-amber-500 text-amber-500" />
                          </div>
                          <div className="overflow-hidden min-w-0">
                            <div className="text-xs font-bold text-slate-800 truncate group-hover:text-amber-700">Trigger Data</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                            {rootPills.length}
                          </span>
                          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-amber-600' : ''}`} />
                        </div>
                      </button>
                      {isExpanded && (
                        <div className="p-2 bg-slate-50/80 border-t border-slate-200 animate-in fade-in duration-150">
                          <StepDataPillsBar
                            stepId="trigger"
                            stepName="Trigger"
                            resultData={triggerPayload}
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="pt-1 pb-0.5 flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Step Outputs ({auto.steps.length})
                  </span>
                </div>

                {auto.steps.length === 0 ? (
                  <div className="text-xs text-slate-400 italic text-center p-4 border border-dashed border-slate-200 rounded-xl bg-slate-50">
                    No steps added yet. Add a step to see its draggable pills here.
                  </div>
                ) : (
                  auto.steps.map((s, idx) => {
                    const stepResult = stepStates[s.id]?.result;
                    const rootPills = stepResult ? parseDataToPillNodes(stepResult, s.id, s.name) : [];
                    const isExpanded = Boolean(expandedPillSections[s.id] || variablesSearch);

                    return (
                      <div key={s.id} className="border border-slate-200/90 rounded-xl overflow-hidden bg-white shadow-2xs transition-all">
                        <button
                          type="button"
                          onClick={() => togglePillSection(s.id)}
                          className="w-full px-2.5 py-2 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left select-none group"
                        >
                          <div className="flex items-center gap-2 overflow-hidden min-w-0">
                            <div className="w-5 h-5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </div>
                            <div className="overflow-hidden min-w-0">
                              <div className="text-xs font-bold text-slate-800 truncate group-hover:text-indigo-700">
                                {s.name || `Step ${idx + 1}`}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {rootPills.length > 0 ? (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {rootPills.length}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 italic">No output</span>
                            )}
                            <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-indigo-600' : ''}`} />
                          </div>
                        </button>
                        {isExpanded && (
                          <div className="p-2 bg-slate-50/80 border-t border-slate-200 animate-in fade-in duration-150">
                            <StepDataPillsBar
                              stepId={s.id}
                              stepName={s.name}
                              resultData={stepResult || {}}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Draggable width resizer handle */}
            <div
              onMouseDown={handleStartResizeLeft}
              className={`w-1.5 hover:w-2 cursor-col-resize select-none h-full z-20 shrink-0 flex items-center justify-center transition-all ${
                isResizingLeft ? 'bg-indigo-600 w-2 shadow' : 'bg-transparent hover:bg-indigo-400/80 active:bg-indigo-600'
              }`}
              title="Drag to resize Variables & Inputs column width"
            >
              <div className="w-0.5 h-8 bg-slate-300 group-hover:bg-white rounded-full transition-colors" />
            </div>
          </>
        )}

        {/* PANE 2: CENTER CANVAS WORKSPACE */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 lg:p-6 flex flex-col items-center min-w-0 w-full">
        {activeTab === 'json' ? (
          <div className="w-full max-w-5xl mx-auto h-full flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-500 font-mono">Raw Automation Graph Definition</span>
              {jsonError && <span className="text-xs text-rose-600 font-semibold">{jsonError}</span>}
            </div>
            <textarea
              value={jsonText}
              onChange={(e) => {
                setJsonText(e.target.value);
                setJsonError(null);
              }}
              className="flex-1 w-full bg-white border border-slate-200 rounded-2xl p-4 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600 shadow-xs transition-colors"
              rows={24}
              spellCheck={false}
            />
          </div>
        ) : (
          <div className="w-full max-w-5xl mx-auto flex flex-col items-center space-y-3.5">
            {/* 1. TRIGGER NODE */}
            <div className="w-full bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs relative group hover:border-slate-300 transition-all">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shadow-xs border ${
                    auto.trigger.type === 'approval' 
                      ? 'bg-purple-50 border-purple-200 text-purple-600'
                      : 'bg-cyan-50 border-cyan-200 text-cyan-600'
                  }`}>
                    {auto.trigger.type === 'approval' ? (
                      <ShieldCheck className="w-4 h-4" />
                    ) : (
                      <Zap className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold uppercase tracking-wider ${
                        auto.trigger.type === 'approval' ? 'text-purple-600' : 'text-cyan-600'
                      }`}>Trigger</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold font-mono">
                        {auto.trigger.type.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {auto.trigger.type === 'manual' && 'Trigger manually from UI or API with custom input parameters'}
                      {auto.trigger.type === 'webhook' && 'Trigger automatically via incoming HTTP POST webhook payload'}
                      {auto.trigger.type === 'schedule' && 'Trigger automatically on a defined cron schedule'}
                      {auto.trigger.type === 'approval' && (
                        auto.trigger.config?.toolName 
                          ? `Triggers automatically when approval rule for '${auto.trigger.config.toolName}' is intercepted` 
                          : 'Triggers automatically whenever a guarded tool call matches an approval rule'
                      )}
                      {auto.trigger.type === 'app_event' && (
                        auto.trigger.config?.triggerType === 'POLLING' 
                          ? `Automatically poll ${auto.trigger.config?.appName || 'App'} every ${auto.trigger.config?.pollingInterval || '5m'}`
                          : `Real-time native webhook push events from ${auto.trigger.config?.appName || 'App'}`
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs flex-wrap">
                  <button
                    onClick={() => updateTrigger('manual')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      auto.trigger.type === 'manual' ? 'bg-white text-slate-900 font-bold shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Manual / API
                  </button>
                  <button
                    onClick={() => updateTrigger('webhook')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      auto.trigger.type === 'webhook' ? 'bg-white text-slate-900 font-bold shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Webhook
                  </button>
                  <button
                    onClick={() => updateTrigger('schedule')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      auto.trigger.type === 'schedule' ? 'bg-white text-slate-900 font-bold shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Schedule
                  </button>
                  <button
                    onClick={() => {
                      const activeConnectedApp = connectedApps.find(
                        a => a.id === auto.trigger.config?.app || a.name.toLowerCase() === String(auto.trigger.config?.appName || '').toLowerCase()
                      ) || connectedApps[0];

                      if (activeConnectedApp) {
                        const defaultTrig = activeConnectedApp.triggers?.find((t: any) => t.name === auto.trigger.config?.triggerName) || activeConnectedApp.triggers?.[0];
                        const defaultPayload = defaultTrig?.sampleData || {
                          event: defaultTrig?.name || 'event',
                          app: activeConnectedApp.id,
                          timestamp: new Date().toISOString(),
                          data: { sample_key: 'sample_value' }
                        };
                        setSelectedAppId(activeConnectedApp.id);
                        updateTrigger('app_event', {
                          app: activeConnectedApp.id,
                          appName: activeConnectedApp.name,
                          triggerName: defaultTrig?.name || '',
                          triggerDisplayName: defaultTrig?.displayName || defaultTrig?.name || '',
                          triggerDescription: defaultTrig?.description || '',
                          triggerType: defaultTrig?.type || 'WEBHOOK',
                          samplePayload: defaultPayload
                        });
                        setSamplePayloadText(JSON.stringify(defaultPayload, null, 2));
                      } else {
                        updateTrigger('app_event', {
                          app: '',
                          appName: '',
                          triggerName: '',
                          triggerDisplayName: '',
                          triggerDescription: '',
                          samplePayload: {}
                        });
                      }
                    }}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      auto.trigger.type === 'app_event' 
                        ? 'bg-amber-500 text-white font-bold shadow-xs' 
                        : 'text-amber-700 hover:text-amber-900 hover:bg-amber-50 font-medium'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5 fill-current" />
                    <span>App Triggers</span>
                  </button>
                  <button
                    onClick={() => {
                      const firstRule = approvalRulesList[0];
                      if (firstRule) {
                        handleSelectApprovalRule(firstRule);
                      } else {
                        updateTrigger('approval', {
                          approvalRuleId: '',
                          approvalRuleName: 'Approval Rule',
                          toolName: 'stripe_refund_charge',
                          securityLevel: 'HIGH',
                          action: 'REQUIRE_APPROVAL',
                          condition: 'amount > 100',
                          ruleParams: ['charge_id', 'amount', 'reason'],
                          samplePayload: {
                            taskId: 'task_demo123',
                            ruleId: 'rule_demo',
                            toolName: 'stripe_refund_charge',
                            amount: 150,
                            charge_id: 'ch_3MtwxX2eZvKYlo2C1gV8',
                            reason: 'requested_by_customer',
                            riskLevel: 'HIGH',
                            status: 'PENDING_APPROVAL',
                            timestamp: new Date().toISOString()
                          }
                        });
                      }
                    }}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      auto.trigger.type === 'approval' 
                        ? 'bg-purple-600 text-white font-bold shadow-xs' 
                        : 'text-purple-700 hover:text-purple-900 hover:bg-purple-50 font-medium'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 fill-current" />
                    <span>Approval Trigger</span>
                  </button>
                </div>
              </div>

              {/* App Trigger Details Form */}
              {auto.trigger.type === 'app_event' && (
                <div className="mt-3 pt-3 border-t border-slate-100 text-xs space-y-4">
                  {/* Step 1: App & Trigger Selector Bar */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 flex items-center gap-1.5">
                          <Zap className="w-4 h-4 text-amber-500 fill-amber-500" />
                          <span>Connected Integration App:</span>
                        </span>
                        {auto.trigger.config?.appName && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold border border-amber-200 text-[11px]">
                            {auto.trigger.config.appName}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIntegrationModalOpen(true)}
                          className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
                        >
                          <Plus className="w-3.5 h-3.5 text-red-600 font-bold stroke-[2.5]" />
                          <span>Connect App / Keys</span>
                        </button>
                      </div>
                    </div>

                    {/* Apps Selection Strip or Empty State */}
                    {connectedApps.length === 0 ? (
                      <div className="p-4 bg-white border border-dashed border-amber-300 rounded-xl text-center space-y-2.5">
                        <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
                          <Zap className="w-4 h-4 fill-amber-500 text-amber-600" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800">No App Integrations Connected Yet</p>
                          <p className="text-[11px] text-slate-500 max-w-md mx-auto mt-0.5">
                            Connect GitHub, Slack, Stripe, Supabase, Discord, Telegram, or any other app to activate real-time webhook & polling event triggers.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIntegrationModalOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg text-xs transition-colors shadow-xs cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>+ Connect App / Keys</span>
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Connected Apps Selection Strip */}
                        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                          {connectedApps.map((app) => {
                            const isSelected = (auto.trigger.config?.app || selectedAppId) === app.id;
                            return (
                              <button
                                key={app.id}
                                type="button"
                                onClick={() => {
                                  setSelectedAppId(app.id);
                                  const firstTrig = app.triggers?.[0];
                                  const defaultPayload = firstTrig?.sampleData || {
                                    event: firstTrig?.name || 'event',
                                    app: app.id,
                                    timestamp: new Date().toISOString(),
                                    data: { sample_key: 'sample_value' }
                                  };
                                  updateTrigger('app_event', {
                                    app: app.id,
                                    appName: app.name,
                                    triggerName: firstTrig?.name || '',
                                    triggerDisplayName: firstTrig?.displayName || firstTrig?.name || '',
                                    triggerDescription: firstTrig?.description || '',
                                    triggerType: firstTrig?.type || 'WEBHOOK',
                                    samplePayload: defaultPayload
                                  });
                                  setSamplePayloadText(JSON.stringify(defaultPayload, null, 2));
                                }}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border shrink-0 cursor-pointer ${
                                  isSelected
                                    ? 'bg-white border-amber-400 text-slate-900 ring-2 ring-amber-400/20 shadow-xs'
                                    : 'bg-white/80 hover:bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                <img 
                                  src={app.icon} 
                                  alt={app.name} 
                                  className="w-4 h-4 rounded object-contain shrink-0" 
                                  onError={(e) => { (e.target as any).style.display = 'none'; }}
                                />
                                <span>{app.name}</span>
                                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-500 font-mono">
                                  {app.triggerCount}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Trigger Events Picker for selected App */}
                        {(() => {
                          const currentApp = connectedApps.find(a => a.id === (auto.trigger.config?.app || selectedAppId)) || connectedApps[0];
                          if (!currentApp) return null;

                          const filteredTriggers = (currentApp.triggers || []).filter((t: any) =>
                            t.displayName.toLowerCase().includes(appTriggerSearch.toLowerCase()) ||
                            t.name.toLowerCase().includes(appTriggerSearch.toLowerCase()) ||
                            (t.description || '').toLowerCase().includes(appTriggerSearch.toLowerCase())
                          );

                          return (
                            <div className="space-y-2 pt-1 border-t border-slate-200/80">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                                  Select {currentApp.name} Trigger Event:
                                </span>
                                {currentApp.triggers?.length > 4 && (
                                  <div className="relative w-48">
                                    <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                      type="text"
                                      placeholder="Filter triggers..."
                                      value={appTriggerSearch}
                                      onChange={(e) => setAppTriggerSearch(e.target.value)}
                                      className="w-full bg-white border border-slate-200 rounded-lg pl-6 pr-2 py-0.5 text-[11px] text-slate-900 focus:outline-none focus:border-amber-400"
                                    />
                                  </div>
                                )}
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                                {filteredTriggers.map((trig: any) => {
                                  const isTrigSelected = auto.trigger.config?.triggerName === trig.name;
                                  return (
                                    <div
                                      key={trig.name}
                                      onClick={() => {
                                        const defaultPayload = trig.sampleData || {
                                          event: trig.name,
                                          app: currentApp.id,
                                          timestamp: new Date().toISOString(),
                                          data: { status: 'triggered', id: 'sample_id_123' }
                                        };
                                        updateTrigger('app_event', {
                                          app: currentApp.id,
                                          appName: currentApp.name,
                                          triggerName: trig.name,
                                          triggerDisplayName: trig.displayName,
                                          triggerDescription: trig.description,
                                          triggerType: trig.type || 'WEBHOOK',
                                          samplePayload: defaultPayload
                                        });
                                        setSamplePayloadText(JSON.stringify(defaultPayload, null, 2));
                                      }}
                                      className={`p-2.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                                        isTrigSelected
                                          ? 'bg-amber-50/60 border-amber-400 ring-2 ring-amber-400/20 shadow-xs'
                                          : 'bg-white hover:bg-slate-50 border-slate-200'
                                      }`}
                                    >
                                      <div className="flex items-start justify-between gap-1.5">
                                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                                          <span>{trig.displayName || trig.name}</span>
                                        </div>
                                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${
                                          trig.type === 'POLLING' 
                                            ? 'bg-slate-100 text-slate-600' 
                                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        }`}>
                                          {trig.type || 'WEBHOOK'}
                                        </span>
                                      </div>
                                      {trig.description && (
                                        <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                                          {trig.description}
                                        </p>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
                      </>
                    )}
                  </div>

                  {/* Webhook Endpoint or Polling Configuration depending on trigger type */}
                  {auto.trigger.config?.triggerType === 'POLLING' ? (
                    <div className="p-3 bg-amber-50/70 border border-amber-200/90 rounded-xl space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="font-bold text-slate-800 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          <span>Polling Frequency & Scheduler:</span>
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={auto.trigger.config?.pollingInterval || '5m'}
                            onChange={(e) => {
                              updateTrigger('app_event', {
                                pollingInterval: e.target.value
                              });
                            }}
                            className="bg-white border border-amber-300 font-semibold text-xs text-slate-900 rounded-lg px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer shadow-2xs"
                          >
                            <option value="1m">⚡ Every 1 minute (Fastest)</option>
                            <option value="5m">⏱️ Every 5 minutes (Recommended)</option>
                            <option value="15m">⏱️ Every 15 minutes</option>
                            <option value="30m">⏱️ Every 30 minutes</option>
                            <option value="1h">🕒 Every 1 hour</option>
                            <option value="6h">🕒 Every 6 hours</option>
                            <option value="24h">📅 Once every 24 hours</option>
                          </select>
                        </div>
                      </div>
                      <div className="flex items-start gap-2 text-[11px] text-slate-600 bg-white/70 p-2 rounded-lg border border-amber-100">
                        <Radio className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <p>
                          <strong>Automatic Cloud Poller:</strong> The system will query {auto.trigger.config?.appName || 'the connected app'} every <strong>{auto.trigger.config?.pollingInterval || '5m'}</strong> using your authenticated credentials to detect and process any newly created or modified events automatically. No manual webhook URL configuration is required.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="font-bold text-slate-700 flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-cyan-600" />
                          <span>Dedicated App Webhook Ingress URL:</span>
                        </span>
                        <div className="flex items-center gap-1 font-mono text-[11px] bg-white border border-slate-200 px-2 py-1 rounded-lg text-slate-800">
                          <span className="text-cyan-700 font-bold">POST</span>
                          <span className="truncate max-w-[280px]">
                            /api/webhooks/app-trigger/{auto.id || 'auto_id'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const fullUrl = `${window.location.origin}/api/webhooks/app-trigger/${auto.id || 'auto_id'}`;
                              navigator.clipboard.writeText(fullUrl);
                              setCopiedAppWebhook(true);
                              setTimeout(() => setCopiedAppWebhook(false), 2000);
                            }}
                            className="ml-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                            title="Copy Full URL"
                          >
                            {copiedAppWebhook ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Configure your {auto.trigger.config?.appName || 'App'} webhook subscriptions to point to this endpoint. Incoming event payloads are automatically formatted and forwarded into workflow variables (<code className="text-cyan-700 font-bold">trigger.*</code>).
                      </p>
                    </div>
                  )}

                  {/* Sample Payload & Test Simulation */}
                  {!['manual', 'webhook', 'api'].includes(auto.trigger.type) && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-700 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Event Payload Schema & Data Pills (Available in downstream steps):</span>
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowSamplePayloadEditor(!showSamplePayloadEditor)}
                            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer underline"
                          >
                            {showSamplePayloadEditor ? 'Hide JSON Editor' : 'Edit Sample JSON'}
                          </button>
                        </div>
                      </div>

                      {showSamplePayloadEditor ? (
                        <div className="space-y-2">
                          <textarea
                            value={samplePayloadText}
                            onChange={(e) => {
                              setSamplePayloadText(e.target.value);
                              try {
                                const parsed = JSON.parse(e.target.value);
                                updateTrigger('app_event', { samplePayload: parsed });
                              } catch (err) {}
                            }}
                            rows={6}
                            className="w-full font-mono text-xs bg-white border border-slate-300 rounded-lg p-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                          />
                        </div>
                      ) : (
                        <div className="bg-white border border-slate-200 rounded-lg p-2 max-h-32 overflow-y-auto font-mono text-[11px] text-slate-700">
                          <pre>{JSON.stringify(auto.trigger.config?.samplePayload || {}, null, 2)}</pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Trigger Details Form */}
              {(['manual', 'webhook', 'api'] as string[]).includes(auto.trigger.type) && (
                <div className="mt-3 pt-3 border-t border-slate-100 text-xs space-y-2">
                  <div className="bg-amber-50/50 border border-amber-200/80 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-amber-600" />
                        <span className="font-bold text-slate-800 text-xs">
                          Detected Trigger & Required Input Variables
                        </span>
                        <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200">
                          {detectedTriggerParams.length} {detectedTriggerParams.length === 1 ? 'parameter' : 'parameters'}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-medium">
                        {auto.trigger.type === 'webhook' ? 'Webhook Payload Inputs' : 'Manual / API Inputs'}
                      </span>
                    </div>

                    {detectedTriggerParams.length === 0 ? (
                      <p className="text-[11px] text-slate-500 italic">
                        No downward trigger or human input variables detected. Reference <code className="bg-white px-1.5 py-0.5 rounded border font-mono text-indigo-700 font-bold">{"{{trigger.param_name}}"}</code> in steps or set step parameters to <span className="font-bold text-amber-700">Human Input</span> mode.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {detectedTriggerParams.map((p) => (
                          <div key={p.key} className="bg-white border border-amber-200/80 rounded-lg p-2.5 shadow-2xs flex flex-col justify-between gap-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                                {p.key}
                              </span>
                              {p.isHuman ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-200">
                                  <UserCheck className="w-2.5 h-2.5" />
                                  Human Input
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                                  <Zap className="w-2.5 h-2.5" />
                                  Trigger Var
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 line-clamp-2 leading-tight">
                              {p.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {auto.trigger.type === 'webhook' && (
                <div className="mt-2 pt-2 border-t border-slate-100 text-xs space-y-2">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Public Webhook Endpoint URL:</span>
                    <span className="font-mono text-cyan-600 font-bold">POST /api/webhooks/automation/{auto.id || 'auto_id'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-slate-600 shrink-0 font-medium">Webhook Secret (Optional):</label>
                    <input
                      type="text"
                      value={auto.trigger.config?.webhookSecret || ''}
                      onChange={(e) => updateTrigger('webhook', { webhookSecret: e.target.value })}
                      placeholder="e.g. whsec_mysecretkey"
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                    />
                  </div>
                </div>
              )}

              {auto.trigger.type === 'schedule' && (
                <div className="mt-3 pt-3 border-t border-slate-100 text-xs space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-slate-600 block mb-1 font-medium">Schedule Description:</label>
                      <input
                        type="text"
                        value={auto.trigger.config?.scheduleDescription || 'Every hour'}
                        onChange={(e) => updateTrigger('schedule', { scheduleDescription: e.target.value })}
                        placeholder="e.g. Every day at 9:00 AM"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                      />
                    </div>
                    <div>
                      <label className="text-slate-600 block mb-1 font-medium">Cron Expression:</label>
                      <input
                        type="text"
                        value={auto.trigger.config?.cron || '0 * * * *'}
                        onChange={(e) => updateTrigger('schedule', { cron: e.target.value })}
                        placeholder="0 * * * *"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Approval Trigger Details Form */}
              {auto.trigger.type === 'approval' && (
                <div className="mt-3 pt-3 border-t border-slate-100 text-xs space-y-4">
                  {/* Step 1: Saved Approval Rule Selector */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-purple-600 fill-purple-100" />
                          <span>Select Saved Approval Rule:</span>
                        </span>
                        {auto.trigger.config?.toolName && (
                          <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-900 font-bold border border-purple-200 text-[11px] font-mono">
                            🛡️ {auto.trigger.config.toolName}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={approvalRuleSearch}
                            onChange={(e) => setApprovalRuleSearch(e.target.value)}
                            placeholder="Filter approval rules..."
                            className="bg-white border border-slate-200 rounded-lg pl-8 pr-2.5 py-1 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-purple-500 w-44"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={fetchApprovalRules}
                          disabled={loadingApprovalRules}
                          className="p-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-600 hover:text-slate-900 transition-colors shadow-2xs cursor-pointer"
                          title="Refresh rules"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${loadingApprovalRules ? 'animate-spin' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {/* Rules list or empty state */}
                    {filteredApprovalRules.length === 0 ? (
                      <div className="p-4 bg-white border border-dashed border-purple-200 rounded-xl text-center space-y-2.5">
                        <div className="w-8 h-8 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center mx-auto border border-purple-100">
                          <ShieldAlert className="w-4 h-4 text-purple-600" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800">
                            {approvalRulesList.length === 0 ? 'No Saved Approval Rules Found' : 'No rules match your search'}
                          </p>
                          <p className="text-[11px] text-slate-500 max-w-md mx-auto mt-0.5">
                            {approvalRulesList.length === 0 
                              ? 'Create an approval rule to intercept sensitive tool operations (e.g. Stripe refunds, database queries, terminal commands).'
                              : 'Try adjusting your search terms to find existing approval rules.'}
                          </p>
                        </div>
                        {approvalRulesList.length === 0 && (
                          <button
                            type="button"
                            onClick={handleCreateSampleRule}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg text-xs transition-colors shadow-xs cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                            <span>+ Create Sample "Stripe Refund" Rule</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                        {filteredApprovalRules.map((rule) => {
                          const isSelected = auto.trigger.config?.approvalRuleId === rule.id || 
                            (!auto.trigger.config?.approvalRuleId && auto.trigger.config?.toolName === rule.toolName);
                          const riskColor = 
                            rule.securityLevel === 'CRITICAL' ? 'bg-red-50 text-red-700 border-red-200' :
                            rule.securityLevel === 'HIGH' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                            rule.securityLevel === 'MEDIUM' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                            'bg-blue-50 text-blue-700 border-blue-200';

                          return (
                            <div
                              key={rule.id}
                              onClick={() => handleSelectApprovalRule(rule)}
                              className={`p-3 rounded-xl border transition-all cursor-pointer text-left relative flex flex-col justify-between ${
                                isSelected 
                                  ? 'bg-purple-50/80 border-purple-400 ring-2 ring-purple-400/20 shadow-xs' 
                                  : 'bg-white border-slate-200 hover:border-purple-300 hover:bg-purple-50/20'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <div className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${isSelected ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700'}`}>
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-bold text-slate-900 font-mono text-xs">{rule.toolName}</span>
                                      {rule.isActive ? (
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Active"></span>
                                      ) : (
                                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300" title="Inactive"></span>
                                      )}
                                    </div>
                                    <span className="text-[10px] text-slate-400 font-mono">ID: {rule.id}</span>
                                  </div>
                                </div>

                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${riskColor}`}>
                                  {rule.securityLevel || 'HIGH'}
                                </span>
                              </div>

                              <div className="mt-2.5 pt-2 border-t border-slate-100/80 flex items-center justify-between text-[11px] text-slate-500">
                                <div className="flex items-center gap-1.5 truncate">
                                  <Sliders className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="font-mono text-slate-700 truncate">
                                    {rule.condition ? `if (${rule.condition})` : 'Always match'}
                                  </span>
                                </div>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] shrink-0 font-medium">
                                  {rule.ttl || 30}s TTL
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Step 2: Extracted Rule Parameters & Data Pills Box */}
                  {auto.trigger.config?.toolName && (
                    <div className="bg-purple-50/50 border border-purple-200 rounded-xl p-4 space-y-3.5">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-purple-900 text-xs flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-purple-600" />
                            <span>Extracted Rule Parameters (Data Pills):</span>
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-200/80 text-purple-950 font-bold">
                            {currentRuleParamFields.length} arguments detected
                          </span>
                        </div>

                        <span className="text-[11px] text-purple-700">
                          Click any pill to copy, or drag into downstream step inputs
                        </span>
                      </div>

                      {/* Dynamic Tool Argument Pills */}
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-purple-800 block">
                          Tool Call Arguments:
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {currentRuleParamFields.map((field) => {
                            const pillExpression = `{{trigger.${field.name}}}`;
                            const isCopied = copiedPillExpr === pillExpression;
                            const sampleVal = auto.trigger.config?.samplePayload?.[field.name] !== undefined
                              ? String(auto.trigger.config?.samplePayload?.[field.name])
                              : (field.defaultValue !== undefined ? String(field.defaultValue) : '—');

                            return (
                              <div
                                key={field.name}
                                draggable
                                onDragStart={(e) => {
                                  e.dataTransfer.setData('text/plain', pillExpression);
                                }}
                                onClick={() => handleCopyPill(pillExpression)}
                                className="bg-white border border-purple-200/80 hover:border-purple-400 rounded-lg p-2.5 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between select-none"
                                title="Click to copy, drag to insert into step inputs"
                              >
                                <div className="flex items-center justify-between gap-1.5 mb-1">
                                  <div className="flex items-center gap-1.5 overflow-hidden">
                                    <span className="w-1.5 h-1.5 rounded-full bg-purple-500 shrink-0"></span>
                                    <span className="font-mono text-xs font-bold text-purple-900 group-hover:text-purple-700 truncate">
                                      {pillExpression}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1 shrink-0">
                                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-100 text-purple-800 font-mono uppercase">
                                      {field.type}
                                    </span>
                                    {isCopied ? (
                                      <Check className="w-3 h-3 text-emerald-600 font-bold" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-slate-400 group-hover:text-purple-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1 pt-1 border-t border-purple-50">
                                  <span className="text-[10px] text-slate-400 truncate">{field.label || field.name}</span>
                                  <span className="font-mono text-[10px] text-slate-600 truncate max-w-[120px] bg-slate-50 px-1 rounded">
                                    {sampleVal}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Approval Context Pills */}
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-purple-800 block">
                          Approval Context & Task Metadata Pills:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { name: 'taskId', label: 'Task ID', expr: '{{trigger.taskId}}', sample: auto.trigger.config?.samplePayload?.taskId || 'task_7a8f9c' },
                            { name: 'toolName', label: 'Tool Name', expr: '{{trigger.toolName}}', sample: auto.trigger.config?.toolName },
                            { name: 'riskLevel', label: 'Risk Level', expr: '{{trigger.riskLevel}}', sample: auto.trigger.config?.securityLevel || 'HIGH' },
                            { name: 'status', label: 'Status', expr: '{{trigger.status}}', sample: 'PENDING_APPROVAL' },
                            { name: 'action', label: 'Action', expr: '{{trigger.action}}', sample: auto.trigger.config?.action || 'REQUIRE_APPROVAL' },
                            { name: 'ttl', label: 'TTL Seconds', expr: '{{trigger.ttl}}', sample: '30' },
                            { name: 'requestedAt', label: 'Timestamp', expr: '{{trigger.requestedAt}}', sample: '2026-09-07T...' },
                          ].map(meta => {
                            const isCopied = copiedPillExpr === meta.expr;
                            return (
                              <button
                                key={meta.name}
                                type="button"
                                draggable
                                onDragStart={(e) => {
                                  e.dataTransfer.setData('text/plain', meta.expr);
                                }}
                                onClick={() => handleCopyPill(meta.expr)}
                                className="inline-flex items-center gap-1.5 px-2 py-1 bg-white hover:bg-purple-100/60 border border-purple-200 rounded-md font-mono text-[11px] text-purple-900 transition-colors shadow-2xs cursor-pointer group"
                              >
                                <span className="text-purple-600 font-bold">{meta.expr}</span>
                                {isCopied ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-2.5 h-2.5 text-slate-400 group-hover:text-purple-700" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Explanation Banner */}
                      <div className="bg-white/80 border border-purple-200/70 rounded-lg p-2.5 flex items-start gap-2 text-[11px] text-purple-950">
                        <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold">Workflow Automation Triggered on Rule Match:</span> When an agent requests this tool call and matches this approval rule, this automation will trigger immediately with all rule parameters and execution arguments populated as data pills above.
                        </div>
                      </div>

                      {/* Live Simulation / Test Trigger Controls */}
                      <div className="pt-2 border-t border-purple-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleTestApprovalTrigger}
                            disabled={isSimulatingApproval}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg text-xs transition-colors shadow-xs cursor-pointer disabled:opacity-50"
                          >
                            <Play className={`w-3.5 h-3.5 fill-current ${isSimulatingApproval ? 'animate-pulse' : ''}`} />
                            <span>{isSimulatingApproval ? 'Simulating Trigger...' : '⚡ Test Approval Trigger Now'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setShowSamplePayloadEditor(!showSamplePayloadEditor)}
                            className="px-2.5 py-1.5 bg-white hover:bg-purple-100/50 border border-purple-200 text-purple-800 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                          >
                            {showSamplePayloadEditor ? 'Hide Sample Payload' : 'View / Edit Sample Payload'}
                          </button>
                        </div>

                        {approvalSimResult && (
                          <div className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border ${
                            approvalSimResult.error 
                              ? 'bg-rose-50 text-rose-700 border-rose-200' 
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}>
                            {approvalSimResult.error ? (
                              <>
                                <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                                <span>Simulation Error: {approvalSimResult.error}</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Success! Ran {approvalSimResult.stepResults?.length || 0} downstream steps (Run: {approvalSimResult.runId?.slice(0, 10)})</span>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Sample Payload Editor Dropdown */}
                      {showSamplePayloadEditor && (
                        <div className="mt-2 pt-2 border-t border-purple-200/60 space-y-2">
                          <div className="flex items-center justify-between text-slate-600 text-[11px]">
                            <span className="font-semibold text-purple-900">Sample Approval Payload (JSON):</span>
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  const parsed = JSON.parse(samplePayloadText);
                                  updateTrigger('approval', { samplePayload: parsed });
                                } catch (e) {
                                  alert('Invalid JSON format');
                                }
                              }}
                              className="text-purple-700 hover:text-purple-900 font-bold underline cursor-pointer"
                            >
                              Apply Changes
                            </button>
                          </div>
                          <textarea
                            value={samplePayloadText}
                            onChange={(e) => {
                              setSamplePayloadText(e.target.value);
                              try {
                                const parsed = JSON.parse(e.target.value);
                                updateTrigger('approval', { samplePayload: parsed });
                              } catch (err) {}
                            }}
                            rows={8}
                            className="w-full font-mono text-xs bg-white border border-purple-300 rounded-lg p-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-400"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Connecting line */}
            <div className="flex flex-col items-center">
              <div className="w-0.5 h-4 bg-slate-300"></div>
              <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-full px-2.5 py-1 shadow-xs">
                <span className="text-[10px] uppercase font-bold text-slate-400 mr-1">Add:</span>
                <button
                  onClick={() => addStep(0, 'tool')}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-indigo-50 text-[11px] font-medium text-slate-700 hover:text-indigo-600 transition-colors cursor-pointer"
                  title="Add Tool Call Step"
                >
                  <Zap className="w-3 h-3 text-indigo-600" />
                  <span>Tool</span>
                </button>
                <span className="text-slate-300 text-xs">|</span>
                <button
                  onClick={() => addStep(0, 'condition')}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-amber-50 text-[11px] font-medium text-slate-700 hover:text-amber-600 transition-colors cursor-pointer"
                  title="Add If / Else Condition Branch"
                >
                  <GitBranch className="w-3 h-3 text-amber-600" />
                  <span>Condition</span>
                </button>
                <span className="text-slate-300 text-xs">|</span>
                <button
                  onClick={() => addStep(0, 'transform')}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-cyan-50 text-[11px] font-medium text-slate-700 hover:text-cyan-600 transition-colors cursor-pointer"
                  title="Add Visual Data Transform & Helper"
                >
                  <Sparkles className="w-3 h-3 text-cyan-600" />
                  <span>Transform</span>
                </button>
                <span className="text-slate-300 text-xs">|</span>
                <button
                  onClick={() => addStep(0, 'ai' as any)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-violet-50 text-[11px] font-medium text-slate-700 hover:text-violet-600 transition-colors cursor-pointer"
                  title="Add AI Processing Step"
                >
                  <Sparkles className="w-3 h-3 text-violet-600" />
                  <span>AI Process</span>
                </button>
              </div>
              <div className="w-0.5 h-4 bg-slate-300"></div>
            </div>

            {/* Flow Level Error Banner */}
            {flowError && (
              <div className="w-full bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-rose-800 shadow-xs">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-rose-900">Workflow Execution Error</p>
                  <p className="mt-0.5 font-mono">{flowError}</p>
                </div>
              </div>
            )}

            {/* 2. STEPS LIST */}
            {auto.steps.map((step, idx) => {
              const stepState = stepStates[step.id];
              const isRunning = stepState?.status === 'running' || testingStepId === step.id;
              const isSuccess = stepState?.status === 'success';
              const isFailed = stepState?.status === 'failed';

              let borderStyle = "border border-slate-300 bg-white hover:border-slate-400 shadow-xs";
              if (isRunning) {
                borderStyle = "border-2 border-emerald-500 bg-emerald-50/20 shadow-lg shadow-emerald-500/10 ring-4 ring-emerald-500/20";
              } else if (isSuccess) {
                borderStyle = "border-2 border-emerald-500 bg-emerald-50/10 shadow-xs";
              } else if (isFailed) {
                borderStyle = "border-2 border-rose-500 bg-rose-50/10 shadow-xs";
              }

              return (
                <React.Fragment key={step.id || idx}>
                  <div className={`w-full rounded-2xl p-4 relative transition-all duration-300 ${borderStyle} z-10 focus-within:z-30 hover:z-20`}>
                    {/* Animated Green Running Lines around Step Card when executing */}
                    {isRunning && (
                      <>
                        <div className="absolute inset-0 rounded-2xl pointer-events-none border-2 border-dashed border-emerald-500 animate-pulse ring-4 ring-emerald-400/20 z-10" />
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-400 via-green-300 to-emerald-600 animate-pulse rounded-t-2xl z-20" />
                      </>
                    )}

                    {/* Step Header */}
                    <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-7 h-7 rounded-lg border flex items-center justify-center font-bold text-xs shrink-0 ${
                          isSuccess 
                            ? 'bg-emerald-100 border-emerald-300 text-emerald-800' 
                            : isFailed 
                            ? 'bg-rose-100 border-rose-300 text-rose-800' 
                            : isRunning 
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700 animate-pulse' 
                            : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                        }`}>
                          {idx + 1}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <input
                              type="text"
                              value={step.name}
                              onChange={(e) => updateStep(idx, { name: e.target.value })}
                              className="font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-indigo-600 focus:outline-none px-1 -ml-1 text-sm truncate max-w-[200px] sm:max-w-xs"
                            />
                            {isRunning && (
                              stepState?.isAiGenerating ? (
                                <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-900 text-[10px] font-bold border border-purple-300 animate-pulse">
                                  <Sparkles className="w-3 h-3 animate-spin text-purple-600" />
                                  <span>AI Generating "{stepState.aiParamName}"...</span>
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-300 animate-pulse">
                                  <RefreshCw className="w-3 h-3 animate-spin text-emerald-600" />
                                  <span>Running...</span>
                                </span>
                              )
                            )}
                            {isSuccess && (
                              <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-300">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Done ({stepState.durationMs || 0}ms)</span>
                              </span>
                            )}
                            {isFailed && (
                              <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold border border-rose-300">
                                <XCircle className="w-3 h-3 text-rose-600" />
                                <span>Failed</span>
                              </span>
                            )}

                            {/* AI and Human Input Count Badges */}
                            {(() => {
                              const modes = step.paramModes || {};
                              const aiCount = Object.values(modes).filter(m => m === 'ai').length;
                              const humanCount = Object.values(modes).filter(m => m === 'human').length;

                              return (
                                <div className="flex items-center gap-1.5">
                                  {aiCount > 0 && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                                      <Sparkles className="w-2.5 h-2.5" />
                                      {aiCount} AI
                                    </span>
                                  )}
                                  {humanCount > 0 && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                                      <UserCheck className="w-2.5 h-2.5" />
                                      {humanCount} Human
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5 font-mono">
                            <span>{step.id}</span>
                            <span>•</span>
                            <span className="uppercase font-semibold text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                              {step.type}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Step type selector */}
                        <select
                          value={step.type}
                          onChange={(e) => updateStep(idx, { type: e.target.value as any })}
                          className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                        >
                          <option value="tool">⚡ Tool</option>
                          <option value="condition">🔀 Condition</option>
                          <option value="transform">✨ Transform</option>
                          <option value="ai">🧠 AI</option>
                        </select>

                        {/* Reorder and delete */}
                        <button
                          onClick={() => moveStep(idx, 'up')}
                          disabled={idx === 0}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded hover:bg-slate-100 cursor-pointer"
                          title="Move Up"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => moveStep(idx, 'down')}
                          disabled={idx === auto.steps.length - 1}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded hover:bg-slate-100 cursor-pointer"
                          title="Move Down"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => removeStep(idx)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 cursor-pointer"
                          title="Delete Step"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Step Card Summary & Click to Open Parameters Modal */}
                    <div 
                      onClick={() => setConfiguringStepIdx(idx)}
                      className="mt-3 p-3 bg-slate-50/90 hover:bg-indigo-50/40 border border-slate-200 hover:border-indigo-300 rounded-xl transition-all cursor-pointer group flex items-center justify-between gap-3 shadow-2xs"
                    >
                      <div className="space-y-1 overflow-hidden min-w-0">
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                          {step.type === 'tool' && (
                            <>
                              <span className="font-bold text-slate-800 flex items-center gap-1 truncate">
                                <Zap className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                {step.toolName || 'Select Tool / Action'}
                              </span>
                              {step.params && Object.keys(step.params).length > 0 && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 font-mono">
                                  {Object.keys(step.params).length} args
                                </span>
                              )}
                            </>
                          )}
                          {step.type === 'ai' && (
                            <>
                              <span className="font-bold text-purple-700 flex items-center gap-1 truncate">
                                <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                                AI Logic ({step.params?.model || 'gpt-4o-mini'})
                              </span>
                              {step.params?.prompt && typeof step.params.prompt === 'string' && (
                                <span className="text-[11px] text-slate-500 italic truncate max-w-xs">
                                  "{step.params.prompt.slice(0, 40)}..."
                                </span>
                              )}
                            </>
                          )}
                          {step.type === 'transform' && (
                            <span className="font-bold text-cyan-700 flex items-center gap-1">
                              <Sparkles className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                              Data Transform ({step.transformConfig?.operation || step.transformConfig?.category || 'Custom'})
                            </span>
                          )}
                          {step.type === 'condition' && (
                            <span className="font-bold text-amber-700 flex items-center gap-1">
                              <GitBranch className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              Condition ({step.conditionConfig?.mode || step.condition || 'Logic Branch'})
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 flex items-center gap-1 group-hover:text-indigo-600">
                          <Sliders className="w-3 h-3 text-slate-400 group-hover:text-indigo-600" />
                          <span>Click to open Step Parameters & Arguments popup</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setConfiguringStepIdx(idx); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 group-hover:border-indigo-400 group-hover:bg-indigo-50 text-xs font-semibold shadow-2xs shrink-0 cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Parameters</span>
                      </button>
                    </div>

                    {/* Live Step Result Output Preview */}
                    {stepState?.result && (
                      <div className="mt-3 pt-2.5 border-t border-emerald-200/80 space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold text-emerald-900 gap-2 flex-wrap">
                          <span className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Step Output Result:</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            {/* Copy Output Button */}
                            <button
                              type="button"
                              onClick={() => handleCopyOutput(step.id, stepState.result)}
                              className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100/90 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 text-[11px] font-semibold transition-all cursor-pointer"
                              title="Copy step output JSON to clipboard"
                            >
                              {copiedStepId === step.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-700" />
                                  <span className="text-emerald-800">Copied!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3 text-emerald-700" />
                                  <span>Copy Output</span>
                                </>
                              )}
                            </button>

                            {/* Height Toggle (Compact / Expand) */}
                            <button
                              type="button"
                              onClick={() => {
                                setStepResultHeights(prev => ({
                                  ...prev,
                                  [step.id]: (prev[step.id] || 180) > 280 ? 180 : 420
                                }));
                              }}
                              className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-[11px] font-semibold transition-all cursor-pointer"
                              title={(stepResultHeights[step.id] || 180) > 280 ? 'Collapse height' : 'Expand height'}
                            >
                              {(stepResultHeights[step.id] || 180) > 280 ? (
                                <>
                                  <Minimize2 className="w-3 h-3 text-slate-600" />
                                  <span>Compact</span>
                                </>
                              ) : (
                                <>
                                  <Maximize2 className="w-3 h-3 text-slate-600" />
                                  <span>Expand</span>
                                </>
                              )}
                            </button>

                            <span className="text-[10px] font-mono text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded font-bold border border-emerald-200">
                              {stepState.durationMs || 0}ms
                            </span>
                          </div>
                        </div>

                        {/* Draggable and resizable step output box */}
                        <div className="rounded-xl border border-emerald-800/60 bg-slate-900 shadow-inner overflow-hidden flex flex-col group/resultBox">
                          <pre
                            style={{ height: `${stepResultHeights[step.id] || 180}px`, resize: 'vertical' }}
                            className="w-full p-3 text-[11px] font-mono text-emerald-300 overflow-auto min-h-[100px] max-h-[850px]"
                          >
                            {JSON.stringify(stepState.result, null, 2)}
                          </pre>
                          {/* Bottom drag handle for intuitive vertical resizing */}
                          <div
                            onMouseDown={(e) => handleResizeOutputDrag(step.id, e)}
                            className="h-3.5 bg-slate-800/90 hover:bg-emerald-950 border-t border-slate-700/60 cursor-row-resize flex items-center justify-center select-none transition-colors group/dragBar"
                            title="Drag up or down to resize output view"
                          >
                            <div className="w-12 h-1 bg-slate-600 group-hover/dragBar:bg-emerald-400 rounded-full transition-colors flex items-center justify-center">
                              <div className="w-4 h-0.5 bg-slate-400 group-hover/dragBar:bg-white rounded-full" />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {stepState?.error && (
                      <div className="mt-3 pt-2.5 border-t border-rose-200/80 space-y-1.5">
                        <div className="flex items-center justify-between text-xs mb-1 font-bold text-rose-900 gap-2 flex-wrap">
                          <span className="flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                            <span>Step Error:</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyOutput(step.id + '_err', stepState.error)}
                            className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 text-[11px] font-semibold transition-all cursor-pointer"
                            title="Copy step error to clipboard"
                          >
                            {copiedStepId === (step.id + '_err') ? (
                              <>
                                <Check className="w-3 h-3 text-rose-700" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-rose-700" />
                                <span>Copy Error</span>
                              </>
                            )}
                          </button>
                        </div>
                        <div className="rounded-xl border border-rose-800/60 bg-rose-950/90 shadow-inner overflow-hidden flex flex-col">
                          <pre
                            style={{ height: `${stepResultHeights[step.id + '_err'] || 120}px`, resize: 'vertical' }}
                            className="w-full p-2.5 text-[11px] font-mono text-rose-300 overflow-auto min-h-[80px] max-h-[600px]"
                          >
                            {stepState.error}
                          </pre>
                          <div
                            onMouseDown={(e) => handleResizeOutputDrag(step.id + '_err', e)}
                            className="h-3.5 bg-rose-900/80 hover:bg-rose-900 border-t border-rose-800/60 cursor-row-resize flex items-center justify-center select-none transition-colors group/dragBar"
                            title="Drag up or down to resize error view"
                          >
                            <div className="w-12 h-1 bg-rose-700 group-hover/dragBar:bg-rose-400 rounded-full transition-colors flex items-center justify-center">
                              <div className="w-4 h-0.5 bg-rose-500 group-hover/dragBar:bg-white rounded-full" />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Test step action bar */}
                    <div className="mt-3 pt-2.5 flex items-center justify-between gap-3 border-t border-slate-100">
                      <button
                        onClick={() => handleTestStepButtonClick(step)}
                        disabled={isRunning}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-xs disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {isRunning ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current text-cyan-400" />
                        )}
                        <span>{isRunning ? 'Running Test...' : 'Test Step'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfiguringStepIdx(idx)}
                        className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
                      >
                        Edit Arguments →
                      </button>
                    </div>
                  </div>

                  {/* Connecting Arrow */}
                  <div className="flex flex-col items-center">
                    <div className="w-0.5 h-4 bg-slate-300"></div>
                    <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-full px-2.5 py-1 shadow-xs">
                      <span className="text-[10px] uppercase font-bold text-slate-400 mr-1">Add:</span>
                      <button
                        onClick={() => addStep(idx, 'tool')}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-indigo-50 text-[11px] font-medium text-slate-700 hover:text-indigo-600 transition-colors cursor-pointer"
                        title="Add Tool Call Step"
                      >
                        <Zap className="w-3 h-3 text-indigo-600" />
                        <span>Tool</span>
                      </button>
                      <span className="text-slate-300 text-xs">|</span>
                      <button
                        onClick={() => addStep(idx, 'condition')}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-amber-50 text-[11px] font-medium text-slate-700 hover:text-amber-600 transition-colors cursor-pointer"
                        title="Add If / Else Condition Branch"
                      >
                        <GitBranch className="w-3 h-3 text-amber-600" />
                        <span>Condition</span>
                      </button>
                      <span className="text-slate-300 text-xs">|</span>
                      <button
                        onClick={() => addStep(idx, 'transform')}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-cyan-50 text-[11px] font-medium text-slate-700 hover:text-cyan-600 transition-colors cursor-pointer"
                        title="Add Visual Data Transform & Helper"
                      >
                        <Sparkles className="w-3 h-3 text-cyan-600" />
                        <span>Transform</span>
                      </button>
                      <span className="text-slate-300 text-xs">|</span>
                      <button
                        onClick={() => addStep(idx, 'ai' as any)}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-violet-50 text-[11px] font-medium text-slate-700 hover:text-violet-600 transition-colors cursor-pointer"
                        title="Add AI Processing Step"
                      >
                        <Sparkles className="w-3 h-3 text-violet-600" />
                        <span>AI Process</span>
                      </button>
                    </div>
                    <div className="w-0.5 h-4 bg-slate-300"></div>
                  </div>
                </React.Fragment>
              );
            })}

            {/* 3. OUTPUT NODE */}
            <div className={`w-full rounded-2xl p-5 transition-all duration-300 ${
              finalOutput 
                ? 'border-2 border-emerald-500 bg-emerald-50/10 shadow-sm' 
                : 'border border-slate-200/90 bg-white hover:border-slate-300 shadow-xs'
            }`}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shadow-xs ${
                    finalOutput ? 'bg-emerald-100 border-emerald-300 text-emerald-700' : 'bg-emerald-50 border-emerald-200 text-emerald-600'
                  }`}>
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">Output Response</span>
                    <p className="text-xs text-slate-500">Final payload returned to the caller, webhook responder, or API client</p>
                  </div>
                </div>

                {finalOutput && (
                  <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Flow Completed</span>
                  </span>
                )}
              </div>

              {finalOutput && (
                <div className="mb-4 pt-3 border-t border-emerald-200/60">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-900 mb-1">
                    <span>Final Workflow Response Payload:</span>
                  </div>
                  <pre className="bg-slate-900 border border-emerald-800/60 rounded-xl p-3 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-48 shadow-inner">
                    {JSON.stringify(finalOutput, null, 2)}
                  </pre>
                </div>
              )}

              <div className="text-xs space-y-2">
                <label className="text-slate-700 block font-bold">Output Template (Optional Custom JSON Mapping):</label>
                <textarea
                  value={typeof auto.outputTemplate === 'object' && auto.outputTemplate !== null ? JSON.stringify(auto.outputTemplate, null, 2) : (auto.outputTemplate || '')}
                  onChange={(e) => {
                    try {
                      const parsed = JSON.parse(e.target.value);
                      const updated = { ...auto, outputTemplate: parsed };
                      setAuto(updated);
                      setJsonText(JSON.stringify(updated, null, 2));
                    } catch {
                      const updated = { ...auto, outputTemplate: e.target.value as any };
                      setAuto(updated);
                    }
                  }}
                  placeholder='{\n  "success": true,\n  "data": "{{step_1.output}}"\n}'
                  rows={3}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  spellCheck={false}
                />
                <p className="text-[11px] text-slate-500">
                  Leave empty to return the exact output from the final step automatically.
                </p>
              </div>
            </div>
          </div>
        )}
        </div> {/* End Center Canvas Workspace (PANE 2) */}

        {/* PANE 3: RIGHT SIDEBAR - INSPECTOR & EXECUTION OUTPUT */}
        {rightPaneOpen && (
          <div 
            className="border-l border-slate-200 bg-white flex flex-col shrink-0 h-full z-10 shadow-[-4px_0_15px_-3px_rgba(0,0,0,0.04)] relative animate-in slide-in-from-right duration-200"
            style={{ width: sidebarWidth }}
          >
            {/* Resize Handle */}
            <div 
              className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500 hover:w-2 transition-all z-50 -ml-[0.75px]"
              onMouseDown={(e) => {
                e.preventDefault();
                const startX = e.clientX;
                const startWidth = sidebarWidth;

                const onMouseMove = (moveEvent: MouseEvent) => {
                  const newWidth = Math.max(280, Math.min(800, startWidth - (moveEvent.clientX - startX)));
                  setSidebarWidth(newWidth);
                };

                const onMouseUp = () => {
                  document.removeEventListener('mousemove', onMouseMove);
                  document.removeEventListener('mouseup', onMouseUp);
                };

                document.addEventListener('mousemove', onMouseMove);
                document.addEventListener('mouseup', onMouseUp);
              }}
            />

            {/* Pane Header with Tabs & Close */}
            <div className="px-3 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded-lg text-xs">
                <button
                  onClick={() => setActiveInspectorTab('output')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer ${
                    activeInspectorTab === 'output'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Outputs & Runs
                </button>
                <button
                  onClick={() => setActiveInspectorTab('step_inspector')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer ${
                    activeInspectorTab === 'step_inspector'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Step Inspector
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {isFlowRunning && (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                    <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                    Running
                  </span>
                )}
                {finalOutput && !isFlowRunning && (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    Success
                  </span>
                )}
                {flowError && (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                    <AlertCircle className="w-2.5 h-2.5" />
                    Failed
                  </span>
                )}
                <button
                  onClick={() => setRightPaneOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
                  title="Close Inspector"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Pane Content */}
            <div className="p-4 flex-1 overflow-y-auto flex flex-col gap-4">
              {activeInspectorTab === 'output' ? (
                <>
                  {/* Flow Error Alert if any */}
                  {flowError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1.5 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-rose-800">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>Execution Failed</span>
                      </div>
                      <p className="text-rose-700 text-[11px] font-mono leading-relaxed break-words">
                        {flowError}
                      </p>
                    </div>
                  )}

                  {/* Final Flow Output Box */}
                  {finalOutput ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Final Workflow Payload</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyOutput('final_flow', finalOutput)}
                          className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded cursor-pointer"
                        >
                          {copiedStepId === 'final_flow' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700">Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy JSON</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre 
                        style={{ resize: 'vertical' }}
                        className="bg-slate-900 border border-slate-800 rounded-xl p-3 text-[11px] font-mono text-emerald-400 overflow-auto min-h-[100px] max-h-96 shadow-inner"
                      >
                        {JSON.stringify(finalOutput, null, 2)}
                      </pre>
                    </div>
                  ) : null}

                  {/* Step Execution Trace List */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">Step Execution Trace</span>
                    {auto.steps.length === 0 ? (
                      <div className="text-xs text-slate-400 italic text-center p-4 border border-dashed border-slate-200 rounded-lg bg-slate-50">
                        No steps in flow.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {auto.steps.map((s, idx) => {
                          const state = stepStates[s.id] || { status: 'idle' };
                          return (
                            <div 
                              key={s.id} 
                              className={`p-2.5 rounded-xl border transition-all ${
                                state.status === 'success'
                                  ? 'bg-emerald-50/50 border-emerald-200 shadow-2xs'
                                  : state.status === 'failed'
                                  ? 'bg-rose-50/50 border-rose-200 shadow-2xs'
                                  : state.status === 'running'
                                  ? 'bg-amber-50/50 border-amber-300 shadow-2xs'
                                  : 'bg-white border-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="w-4 h-4 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  <span className="font-bold text-slate-800 truncate max-w-[140px]">{s.name}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {state.durationMs !== undefined && (
                                    <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                      {state.durationMs}ms
                                    </span>
                                  )}
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    state.status === 'success'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : state.status === 'failed'
                                      ? 'bg-rose-100 text-rose-800'
                                      : state.status === 'running'
                                      ? 'bg-amber-100 text-amber-800 animate-pulse'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}>
                                    {state.status.toUpperCase()}
                                  </span>
                                </div>
                              </div>

                              {state.error && (
                                <p className="text-[11px] text-rose-600 mt-1 font-mono">
                                  {state.error}
                                </p>
                              )}

                              {state.result && (
                                <details className="mt-2 text-xs group/traceDetail">
                                  <summary className="text-[11px] font-bold text-slate-600 hover:text-indigo-600 cursor-pointer select-none flex items-center justify-between">
                                    <span>View Output Data</span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleCopyOutput(s.id + '_trace', state.result);
                                      }}
                                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded cursor-pointer"
                                      title="Copy output data"
                                    >
                                      {copiedStepId === (s.id + '_trace') ? (
                                        <>
                                          <Check className="w-2.5 h-2.5 text-emerald-600" />
                                          <span className="text-emerald-700">Copied</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-2.5 h-2.5" />
                                          <span>Copy</span>
                                        </>
                                      )}
                                    </button>
                                  </summary>
                                  <pre 
                                    style={{ resize: 'vertical' }}
                                    className="mt-1 bg-slate-900 border border-slate-800 text-slate-200 p-2 rounded-lg text-[10px] font-mono overflow-auto max-h-48 min-h-[50px]"
                                  >
                                    {JSON.stringify(state.result, null, 2)}
                                  </pre>
                                </details>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {!finalOutput && !flowError && !isFlowRunning && (
                    <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl text-center space-y-2">
                      <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </div>
                      <p className="text-xs font-bold text-slate-800">Ready to Test Workflow</p>
                      <p className="text-[11px] text-slate-500">
                        Click <strong>Test Flow</strong> in the topbar to execute all steps sequentially and view real-time outputs and payload traces.
                      </p>
                    </div>
                  )}
                </>
              ) : (
                /* Step Inspector Tab */
                <div className="space-y-4">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">Selected Step Configuration</span>
                    <p className="text-[11px] text-slate-500">Inspect inputs and runtime schema of workflow steps.</p>
                  </div>

                  {auto.steps.length === 0 ? (
                    <div className="text-xs text-slate-400 italic text-center p-6 border border-dashed border-slate-200 rounded-lg bg-slate-50">
                      No steps added yet.
                    </div>
                  ) : (
                    auto.steps.map((s, idx) => (
                      <div key={s.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800">
                            {idx + 1}. {s.name}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                            {s.type}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 font-mono space-y-1 bg-white p-2 rounded-lg border border-slate-200">
                          <div><strong>ID:</strong> {s.id}</div>
                          {s.toolName && <div><strong>Tool:</strong> {s.toolName}</div>}
                          <div><strong>On Error:</strong> {s.onError || 'stop'}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div> {/* End 3-Pane Body Workspace */}

      {/* Step Parameters & Arguments Modal Popup */}
      {configuringStepIdx !== null && auto.steps[configuringStepIdx] && (() => {
        const step = auto.steps[configuringStepIdx];
        const idx = configuringStepIdx;
        const selectedToolObj = allTools.find(t => t.name === step.toolName || t.id === step.toolName);
        const prevSteps = [
          { id: 'trigger', stepId: 'trigger', name: 'Trigger Event / Input' },
          ...auto.steps.slice(0, idx).map(s => ({ id: s.id, stepId: s.id, name: s.name }))
        ];
        
        const triggerPayload = auto.trigger.config?.samplePayload || (
          auto.trigger.type === 'app_event' 
            ? { event: auto.trigger.config?.triggerName || 'app_event', app: auto.trigger.config?.app || 'app' }
            : auto.trigger.config?.inputSchema 
              ? Object.keys(auto.trigger.config.inputSchema).reduce((acc, k) => ({ ...acc, [k]: `sample_${k}` }), {}) 
              : { payload: 'trigger_event_payload' }
        );

        const prevStepOutputs = [
          {
            id: 'trigger', stepId: 'trigger',
            name: auto.trigger.type === 'app_event' ? `⚡ ${auto.trigger.config?.triggerDisplayName || auto.trigger.config?.appName || 'App Trigger'}` : `Trigger: ${auto.trigger.type.toUpperCase()}`,
            stepName: auto.trigger.type === 'app_event'
              ? `⚡ ${auto.trigger.config?.triggerDisplayName || auto.trigger.config?.appName || 'App Trigger'}`
              : `Trigger: ${auto.trigger.type.toUpperCase()}`,
            output: triggerPayload
          },
          ...auto.steps.slice(0, idx).map(s => ({
            id: s.id, stepId: s.id,
            name: s.name, stepName: s.name,
            output: stepStates[s.id]?.result
          }))
        ];

        return (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
            onClick={() => setConfiguringStepIdx(null)}
          >
            <div 
              className={`bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 transition-all ${
                isStepModalMaximized 
                  ? 'w-[96vw] h-[95vh]' 
                  : 'w-[80vw] h-[80vh] min-w-[320px] max-w-[95vw] min-h-[400px] max-h-[95vh]'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/90 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-indigo-100 border border-indigo-200 text-indigo-700 flex items-center justify-center font-bold text-xs shrink-0">
                    {idx + 1}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <input
                        type="text"
                        value={step.name}
                        onChange={(e) => updateStep(idx, { name: e.target.value })}
                        className="font-bold text-slate-900 bg-white border border-slate-200 rounded-lg px-2 py-0.5 text-sm focus:border-indigo-500 focus:outline-none"
                        placeholder="Step Name"
                      />
                      <span className="text-[11px] font-mono text-slate-400">{step.id}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Configure parameters, draggable variable mappings, AI/human overrides & error rules
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Step Type Selector */}
                  <select
                    value={step.type}
                    onChange={(e) => updateStep(idx, { type: e.target.value as any })}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="tool">⚡ Tool Call</option>
                    <option value="condition">🔀 Condition</option>
                    <option value="transform">✨ Transform</option>
                    <option value="ai">🧠 AI Process</option>
                  </select>

                  {/* Maximize / Restore Button */}
                  <button
                    type="button"
                    onClick={() => setIsStepModalMaximized(!isStepModalMaximized)}
                    className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center cursor-pointer transition-colors"
                    title={isStepModalMaximized ? "Restore default size (80vw x 80vh)" : "Maximize modal"}
                  >
                    {isStepModalMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>

                  <button
                    onClick={() => setConfiguringStepIdx(null)}
                    className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center cursor-pointer transition-colors"
                    title="Close Parameters (Esc)"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Modal Scrollable Body */}
              <div className="p-5 overflow-y-auto flex-1 space-y-4">
                {step.type === 'tool' && (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="md:col-span-2">
                        <label className="text-slate-800 block mb-1 font-bold">
                          Tool / Action to Execute:
                        </label>
                        <UnifiedToolSelector
                          selectedToolName={step.toolName}
                          selectedServerId={step.serverId}
                          allTools={allTools}
                          allServers={allServers}
                          onToolCreated={onRefreshTools}
                          onSelect={(tool, extractedParams) => {
                            const newParams: Record<string, any> = { ...(step.params || {}) };
                            for (const p of extractedParams) {
                              if (p.required && p.defaultValue !== undefined && newParams[p.name] === undefined) {
                                newParams[p.name] = p.defaultValue;
                              }
                            }
                            updateStep(idx, { 
                              toolName: tool.name,
                              serverId: tool.serverId || 'master',
                              params: newParams
                            });
                          }}
                        />
                      </div>

                      <div>
                        <label className="text-slate-800 block mb-1 font-bold">Error Policy:</label>
                        <select
                          value={step.onError || 'stop'}
                          onChange={(e) => updateStep(idx, { onError: e.target.value as any })}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                        >
                          <option value="stop">Stop workflow (fail flow)</option>
                          <option value="continue">Continue downstream steps</option>
                        </select>
                      </div>
                    </div>

                    {/* Interactive Parameter Editor with Schema Extraction & Draggable Dropping */}
                    <div className="pt-2">
                      <StepParamForm
                        tool={selectedToolObj || { name: step.toolName, schema: { inputSchema: { properties: {} } } }}
                        params={typeof step.params === 'object' && step.params !== null ? step.params : {}}
                        paramModes={step.paramModes || {}}
                        paramPrompts={step.paramPrompts || {}}
                        paramCredentials={step.paramCredentials || {}}
                        paramModels={step.paramModels || {}}
                        paramProviders={step.paramProviders || {}}
                        onChange={(updatedParams) => updateStep(idx, { params: updatedParams })}
                        onModesChange={(updatedModes) => updateStep(idx, { paramModes: updatedModes })}
                        onPromptsChange={(updatedPrompts) => updateStep(idx, { paramPrompts: updatedPrompts })}
                        onCredentialsChange={(updatedCredentials) => updateStep(idx, { paramCredentials: updatedCredentials })}
                        onModelsChange={(updatedModels) => updateStep(idx, { paramModels: updatedModels })}
                        onProvidersChange={(updatedProviders) => updateStep(idx, { paramProviders: updatedProviders })}
                        onDeleteParam={(fieldName) => {
                          const nextParams = { ...(step.params || {}) };
                          delete nextParams[fieldName];
                          const nextModes = { ...(step.paramModes || {}) };
                          delete nextModes[fieldName];
                          const nextPrompts = { ...(step.paramPrompts || {}) };
                          delete nextPrompts[fieldName];
                          const nextCredentials = { ...(step.paramCredentials || {}) };
                          delete nextCredentials[fieldName];
                          const nextModels = { ...(step.paramModels || {}) };
                          delete nextModels[fieldName];
                          const nextProviders = { ...(step.paramProviders || {}) };
                          delete nextProviders[fieldName];

                          updateStep(idx, {
                            params: nextParams,
                            paramModes: nextModes,
                            paramPrompts: nextPrompts,
                            paramCredentials: nextCredentials,
                            paramModels: nextModels,
                            paramProviders: nextProviders
                          });
                        }}
                        availableVariables={prevSteps}
                        availableStepOutputs={prevStepOutputs}
                      />
                    </div>
                  </div>
                )}

                {/* AI Processing Step */}
                {step.type === 'ai' && (
                  <VisualAILogicStepEditor
                    step={step}
                    stepIndex={idx}
                    prevStepOutputs={prevStepOutputs}
                    onChange={(partial) => updateStep(idx, partial)}
                  />
                )}

                {/* JS Transform / Visual Core Helpers */}
                {(step.type === 'transform' || step.type === 'code') && (
                  <VisualTransformStepEditor
                    step={step}
                    stepIndex={idx}
                    prevStepOutputs={prevStepOutputs}
                    onChange={(partial) => updateStep(idx, partial)}
                  />
                )}

                {/* Condition & Router Step */}
                {step.type === 'condition' && (
                  <VisualConditionStepEditor
                    step={step}
                    stepIndex={idx}
                    prevStepOutputs={prevStepOutputs}
                    allSteps={auto.steps}
                    onChange={(partial) => updateStep(idx, partial)}
                  />
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    handleTestStepButtonClick(step);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-cyan-400 fill-current" />
                  <span>Test Step</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfiguringStepIdx(null)}
                  className="px-5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Single Step Test Input Modal for AI and Human Input Values */}
      {showStepInputModal && testingStepForModal && (
        <HumanAndAIInputModal
          isOpen={showStepInputModal}
          onClose={() => {
            setShowStepInputModal(false);
            setTestingStepForModal(null);
          }}
          title={`Test Step Inputs: ${testingStepForModal.name}`}
          subtitle="Provide Human responses and preview AI-generated arguments for testing this step."
          stepsToTest={[testingStepForModal]}
          allTools={allTools}
          mode="test"
          onSubmit={(values) => {
            setShowStepInputModal(false);
            const stepToRun = testingStepForModal;
            setTestingStepForModal(null);
            testSingleStep(stepToRun, values);
          }}
        />
      )}

      {/* Full Flow Test Input Modal for AI, Human, and Trigger Variables */}
      {showFlowInputModal && (
        <HumanAndAIInputModal
          isOpen={showFlowInputModal}
          onClose={() => setShowFlowInputModal(false)}
          title="Test Full Automation Workflow"
          subtitle="Enter required Human inputs, trigger inputs, and AI-generated arguments for this test execution."
          automation={auto}
          allTools={allTools}
          mode="test"
          onSubmit={(values) => {
            setShowFlowInputModal(false);
            setTestInputValues(values);
            runTestFlow(values);
          }}
        />
      )}

      {/* Connect Integration Modal */}
      {integrationModalOpen && (
        <IntegrationModal
          isOpen={integrationModalOpen}
          initialCategory="All"
          onClose={() => setIntegrationModalOpen(false)}
          onBack={() => setIntegrationModalOpen(false)}
          onConnect={handleConnectIntegration}
        />
      )}
    </div>
  );
}
