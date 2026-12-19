import React, { useState, useMemo } from 'react';
import { 
  GitBranch, Plus, Trash2, CheckCircle2, AlertCircle, Sparkles, 
  Layers, ArrowRight, ToggleLeft, ToggleRight, HelpCircle, Code2, 
  Check, X, CornerDownRight, Split, Compass
} from 'lucide-react';
import { 
  AutomationStep, 
  VisualConditionConfig, 
  VisualConditionRule, 
  ConditionOperator, 
  SwitchCase 
} from '../../types';
import { DraggableDataPill, parseDataToPillNodes, DroppableInput } from './DraggableDataPills';

interface VisualConditionStepEditorProps {
  step: AutomationStep;
  stepIndex: number;
  allSteps: AutomationStep[];
  prevStepOutputs: { id: string; name: string; output: any }[];
  onChange: (partial: Partial<AutomationStep>) => void;
}

const OPERATOR_LABELS: Record<ConditionOperator, { label: string; group: string; unary?: boolean }> = {
  equals: { label: 'Equals (==)', group: 'General' },
  not_equals: { label: 'Not Equals (!=)', group: 'General' },
  contains: { label: 'Contains text', group: 'Text' },
  not_contains: { label: 'Does not contain', group: 'Text' },
  starts_with: { label: 'Starts with', group: 'Text' },
  ends_with: { label: 'Ends with', group: 'Text' },
  matches_regex: { label: 'Matches regex pattern', group: 'Text' },
  greater_than: { label: 'Greater than (>)', group: 'Number' },
  greater_than_or_equal: { label: 'Greater or equal (>=)', group: 'Number' },
  less_than: { label: 'Less than (<)', group: 'Number' },
  less_than_or_equal: { label: 'Less or equal (<=)', group: 'Number' },
  is_empty: { label: 'Is empty / blank', group: 'Presence', unary: true },
  is_not_empty: { label: 'Is not empty', group: 'Presence', unary: true },
  is_true: { label: 'Is True', group: 'Boolean', unary: true },
  is_false: { label: 'Is False', group: 'Boolean', unary: true },
  is_null: { label: 'Is Null / Undefined', group: 'Presence', unary: true },
  is_not_null: { label: 'Is Not Null (Exists)', group: 'Presence', unary: true },
  array_contains: { label: 'Array contains item', group: 'Array' },
  array_is_empty: { label: 'Array is empty (0 items)', group: 'Array', unary: true },
  array_length_equals: { label: 'Array length equals', group: 'Array' },
  array_length_greater_than: { label: 'Array length greater than', group: 'Array' }
};

export function evaluateSingleRule(leftVal: any, operator: ConditionOperator, rightVal: any): boolean {
  // Unary operators
  if (operator === 'is_empty') {
    return leftVal === undefined || leftVal === null || leftVal === '' || (Array.isArray(leftVal) && leftVal.length === 0) || (typeof leftVal === 'object' && Object.keys(leftVal).length === 0);
  }
  if (operator === 'is_not_empty') {
    return !evaluateSingleRule(leftVal, 'is_empty', null);
  }
  if (operator === 'is_true') {
    return leftVal === true || leftVal === 'true' || leftVal === 1 || leftVal === '1';
  }
  if (operator === 'is_false') {
    return leftVal === false || leftVal === 'false' || leftVal === 0 || leftVal === '0';
  }
  if (operator === 'is_null') {
    return leftVal === null || leftVal === undefined;
  }
  if (operator === 'is_not_null') {
    return leftVal !== null && leftVal !== undefined;
  }
  if (operator === 'array_is_empty') {
    return !Array.isArray(leftVal) || leftVal.length === 0;
  }

  // Binary comparison
  const strLeft = leftVal !== undefined && leftVal !== null ? String(leftVal) : '';
  const strRight = rightVal !== undefined && rightVal !== null ? String(rightVal) : '';

  const numLeft = Number(leftVal);
  const numRight = Number(rightVal);
  const isBothNumeric = !isNaN(numLeft) && !isNaN(numRight) && leftVal !== '' && rightVal !== '' && leftVal !== null && rightVal !== null;

  switch (operator) {
    case 'equals':
      if (isBothNumeric) return numLeft === numRight;
      if (typeof leftVal === 'boolean' || rightVal === 'true' || rightVal === 'false') {
        return Boolean(leftVal) === (rightVal === 'true' || rightVal === true);
      }
      return strLeft.toLowerCase() === strRight.toLowerCase();

    case 'not_equals':
      return !evaluateSingleRule(leftVal, 'equals', rightVal);

    case 'contains':
      return strLeft.toLowerCase().includes(strRight.toLowerCase());

    case 'not_contains':
      return !strLeft.toLowerCase().includes(strRight.toLowerCase());

    case 'starts_with':
      return strLeft.toLowerCase().startsWith(strRight.toLowerCase());

    case 'ends_with':
      return strLeft.toLowerCase().endsWith(strRight.toLowerCase());

    case 'matches_regex':
      try {
        const regex = new RegExp(strRight, 'i');
        return regex.test(strLeft);
      } catch (e) {
        return false;
      }

    case 'greater_than':
      return isBothNumeric ? numLeft > numRight : strLeft > strRight;

    case 'greater_than_or_equal':
      return isBothNumeric ? numLeft >= numRight : strLeft >= strRight;

    case 'less_than':
      return isBothNumeric ? numLeft < numRight : strLeft < strRight;

    case 'less_than_or_equal':
      return isBothNumeric ? numLeft <= numRight : strLeft <= strRight;

    case 'array_contains':
      if (Array.isArray(leftVal)) {
        return leftVal.some(item => String(item).toLowerCase() === strRight.toLowerCase());
      }
      return false;

    case 'array_length_equals':
      if (Array.isArray(leftVal)) {
        return leftVal.length === Number(rightVal);
      }
      return false;

    case 'array_length_greater_than':
      if (Array.isArray(leftVal)) {
        return leftVal.length > Number(rightVal);
      }
      return false;

    default:
      return false;
  }
}

export function resolveContextValue(expr: string, contextMap: Record<string, any>): any {
  if (!expr) return undefined;
  const trimmed = expr.trim();

  // If {{variable}} format, strip braces
  const cleanExpr = trimmed.replace(/^\{\{\s*|\s*\}\}$/g, '');

  const parts = cleanExpr.split('.');
  let current: any = contextMap;

  // Handle steps prefix or direct step_id prefix
  if (contextMap[parts[0]] !== undefined) {
    current = contextMap;
  } else if (contextMap.steps && contextMap.steps[parts[0]] !== undefined) {
    current = contextMap.steps;
  }

  for (const part of parts) {
    if (current === undefined || current === null) return undefined;
    const arrayMatch = part.match(/^([^\[]+)\[(\d+)\]$/);
    if (arrayMatch) {
      const prop = arrayMatch[1];
      const idx = parseInt(arrayMatch[2], 10);
      current = current[prop]?.[idx];
    } else {
      current = current[part];
    }
  }

  return current;
}

export function VisualConditionStepEditor({
  step,
  stepIndex,
  allSteps,
  prevStepOutputs,
  onChange
}: VisualConditionStepEditorProps) {
  // Ensure default condition config exists
  const config: VisualConditionConfig = useMemo(() => {
    if (step.conditionConfig) return step.conditionConfig;
    return {
      mode: 'if_else',
      combinator: 'and',
      rules: [
        {
          id: 'rule_1',
          field: '',
          operator: 'equals',
          value: '',
          valueType: 'string'
        }
      ],
      thenAction: 'continue',
      elseAction: 'skip'
    };
  }, [step.conditionConfig]);

  const updateConfig = (partial: Partial<VisualConditionConfig>) => {
    const updated: VisualConditionConfig = { ...config, ...partial };
    
    // Auto-generate human-friendly condition string for backwards compatibility & preview
    let generatedConditionString = '';
    if (updated.mode === 'if_else') {
      const expressions = updated.rules.map(r => {
        if (!r.field) return 'true';
        const fieldStr = r.field.replace(/^\{\{|\}\}$/g, '');
        const op = OPERATOR_LABELS[r.operator];
        if (op?.unary) {
          if (r.operator === 'is_true') return `Boolean(${fieldStr})`;
          if (r.operator === 'is_false') return `!Boolean(${fieldStr})`;
          if (r.operator === 'is_empty') return `!${fieldStr} || ${fieldStr}.length === 0`;
          if (r.operator === 'is_not_empty') return `Boolean(${fieldStr} && ${fieldStr}.length > 0)`;
          if (r.operator === 'is_null') return `${fieldStr} == null`;
          if (r.operator === 'is_not_null') return `${fieldStr} != null`;
          if (r.operator === 'array_is_empty') return `!Array.isArray(${fieldStr}) || ${fieldStr}.length === 0`;
        }
        const valStr = typeof r.value === 'number' ? r.value : JSON.stringify(r.value || '');
        if (r.operator === 'equals') return `${fieldStr} == ${valStr}`;
        if (r.operator === 'not_equals') return `${fieldStr} != ${valStr}`;
        if (r.operator === 'greater_than') return `${fieldStr} > ${valStr}`;
        if (r.operator === 'greater_than_or_equal') return `${fieldStr} >= ${valStr}`;
        if (r.operator === 'less_than') return `${fieldStr} < ${valStr}`;
        if (r.operator === 'less_than_or_equal') return `${fieldStr} <= ${valStr}`;
        if (r.operator === 'contains') return `String(${fieldStr}).includes(${valStr})`;
        if (r.operator === 'not_contains') return `!String(${fieldStr}).includes(${valStr})`;
        return `${fieldStr} == ${valStr}`;
      });
      generatedConditionString = expressions.join(updated.combinator === 'and' ? ' && ' : ' || ');
    }

    onChange({
      conditionConfig: updated,
      condition: updated.mode === 'expression' ? (step.condition || '') : generatedConditionString
    });
  };

  // Build context for live rule preview
  const previewContext = useMemo(() => {
    const ctx: Record<string, any> = {
      trigger: prevStepOutputs.find(p => p.id === 'trigger')?.output || {},
      steps: {}
    };
    for (const p of prevStepOutputs) {
      if (p.id !== 'trigger') {
        ctx.steps[p.id] = { output: p.output };
      }
    }
    return ctx;
  }, [prevStepOutputs]);

  // Live evaluation results for each rule
  const ruleEvaluations = useMemo(() => {
    if (config.mode !== 'if_else') return [];
    return config.rules.map(rule => {
      if (!rule.field) return { resolvedLeft: undefined, isMatch: false, ready: false };
      const resolvedLeft = resolveContextValue(rule.field, previewContext);
      const isUnary = OPERATOR_LABELS[rule.operator]?.unary;
      const resolvedRight = isUnary ? undefined : (
        rule.value && String(rule.value).startsWith('{{') 
          ? resolveContextValue(rule.value, previewContext) 
          : rule.value
      );
      const isMatch = evaluateSingleRule(resolvedLeft, rule.operator, resolvedRight);
      return {
        resolvedLeft,
        resolvedRight,
        isMatch,
        ready: true
      };
    });
  }, [config, previewContext]);

  const overallEvaluation = useMemo(() => {
    if (config.mode === 'if_else') {
      if (ruleEvaluations.length === 0 || ruleEvaluations.every(r => !r.ready)) {
        return { isMatch: null, text: 'Awaiting rule configuration' };
      }
      const match = config.combinator === 'and'
        ? ruleEvaluations.every(r => r.isMatch)
        : ruleEvaluations.some(r => r.isMatch);
      return {
        isMatch: match,
        text: match 
          ? `Condition MATCHED (TRUE) → Will execute: ${config.thenAction === 'continue' ? 'Continue Downstream Steps' : config.thenAction?.toUpperCase()}`
          : `Condition NOT MATCHED (FALSE) → Will execute: ${config.elseAction === 'skip' ? 'Skip Downstream Steps' : config.elseAction?.toUpperCase()}`
      };
    }
    return { isMatch: null, text: 'Custom Mode Active' };
  }, [config, ruleEvaluations]);

  // Helper to add a new rule
  const handleAddRule = () => {
    const newRule: VisualConditionRule = {
      id: `rule_${Date.now().toString(36)}`,
      field: '',
      operator: 'equals',
      value: '',
      valueType: 'string'
    };
    updateConfig({ rules: [...config.rules, newRule] });
  };

  const handleUpdateRule = (index: number, partial: Partial<VisualConditionRule>) => {
    const newRules = [...config.rules];
    newRules[index] = { ...newRules[index], ...partial };
    updateConfig({ rules: newRules });
  };

  const handleRemoveRule = (index: number) => {
    const newRules = config.rules.filter((_, i) => i !== index);
    updateConfig({ rules: newRules.length > 0 ? newRules : [{ id: 'rule_1', field: '', operator: 'equals', value: '' }] });
  };

  // Helper for switch cases
  const handleAddSwitchCase = () => {
    const cases = config.cases || [];
    const newCase: SwitchCase = {
      id: `case_${Date.now().toString(36)}`,
      label: `Case ${cases.length + 1}`,
      value: '',
      operator: 'equals',
      action: 'continue'
    };
    updateConfig({ cases: [...cases, newCase] });
  };

  const handleUpdateSwitchCase = (index: number, partial: Partial<SwitchCase>) => {
    const cases = [...(config.cases || [])];
    cases[index] = { ...cases[index], ...partial };
    updateConfig({ cases });
  };

  const handleRemoveSwitchCase = (index: number) => {
    const cases = (config.cases || []).filter((_, i) => i !== index);
    updateConfig({ cases });
  };

  // Downstream target steps available for jumping
  const subsequentSteps = allSteps.slice(stepIndex + 1);

  return (
    <div className="space-y-4">
      {/* Top Header Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-gradient-to-r from-amber-50 to-orange-50/50 border border-amber-200/80 rounded-2xl">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs font-bold">
            <GitBranch className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
              Visual Condition & Logic Router
              <span className="text-[10px] font-mono bg-amber-200/70 text-amber-900 px-1.5 py-0.5 rounded font-bold">No-Code</span>
            </h4>
            <p className="text-[11px] text-amber-800/80">Evaluate criteria to conditionally branch, filter, or route workflow execution.</p>
          </div>
        </div>

        {/* Mode Selector Tabs */}
        <div className="flex items-center gap-1 bg-white/80 p-1 rounded-xl border border-amber-200 shadow-xs">
          <button
            type="button"
            onClick={() => updateConfig({ mode: 'if_else' })}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              config.mode === 'if_else'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Split className="w-3.5 h-3.5" />
            If / Else Rules
          </button>
          <button
            type="button"
            onClick={() => updateConfig({ mode: 'switch' })}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              config.mode === 'switch'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Switch (Router)
          </button>
          <button
            type="button"
            onClick={() => updateConfig({ mode: 'expression' })}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              config.mode === 'expression'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            Code Expr
          </button>
        </div>
      </div>


      {/* IF / ELSE MODE BUILDER */}
      {config.mode === 'if_else' && (
        <div className="space-y-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          {/* Combinator Header */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-800">Match Logic:</span>
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => updateConfig({ combinator: 'and' })}
                  className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                    config.combinator === 'and'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  AND (All rules must match)
                </button>
                <button
                  type="button"
                  onClick={() => updateConfig({ combinator: 'or' })}
                  className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                    config.combinator === 'or'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  OR (Any rule matches)
                </button>
              </div>
            </div>

            {/* Preset Templates */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[11px] text-slate-400 font-semibold">Quick presets:</span>
              <button
                type="button"
                onClick={() => {
                  const lastStep = prevStepOutputs[prevStepOutputs.length - 1];
                  const stepRef = lastStep ? `{{steps.${lastStep.id}.output}}` : '{{trigger.event}}';
                  updateConfig({
                    rules: [
                      {
                        id: 'rule_preset_1',
                        field: stepRef,
                        operator: 'is_not_empty',
                        value: ''
                      }
                    ]
                  });
                }}
                className="text-[11px] text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 px-2 py-0.5 rounded border border-amber-200 transition-all font-medium cursor-pointer"
              >
                Output Exists
              </button>
              <button
                type="button"
                onClick={() => {
                  updateConfig({
                    rules: [
                      {
                        id: 'rule_preset_2',
                        field: '{{trigger.status}}',
                        operator: 'equals',
                        value: 'active'
                      }
                    ]
                  });
                }}
                className="text-[11px] text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 px-2 py-0.5 rounded border border-amber-200 transition-all font-medium cursor-pointer"
              >
                Status Equals
              </button>
            </div>
          </div>

          {/* Condition Rules List */}
          <div className="space-y-2.5">
            {config.rules.map((rule, rIdx) => {
              const opMeta = OPERATOR_LABELS[rule.operator] || { label: rule.operator, group: 'General' };
              const evalRes = ruleEvaluations[rIdx];

              return (
                <div 
                  key={rule.id || rIdx} 
                  className={`p-3 rounded-xl border transition-all ${
                    evalRes?.ready 
                      ? evalRes.isMatch 
                        ? 'bg-emerald-50/50 border-emerald-200' 
                        : 'bg-rose-50/50 border-rose-200'
                      : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2">
                    {/* Combinator badge */}
                    <div className="w-12 shrink-0">
                      <span className="text-[10px] font-mono uppercase font-bold text-slate-500 bg-slate-200/80 px-1.5 py-0.5 rounded">
                        {rIdx === 0 ? 'IF' : config.combinator.toUpperCase()}
                      </span>
                    </div>

                    {/* Left Field Operand with Drop support */}
                    <div className="flex-1 min-w-[180px]">
                      <DroppableInput
                        type="text"
                        value={rule.field}
                        onValueChange={(val) => handleUpdateRule(rIdx, { field: val })}
                        placeholder="e.g. {{steps.step_1.output.status}} or trigger.user.email"
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      />
                    </div>

                    {/* Operator Dropdown */}
                    <div className="w-48 shrink-0">
                      <select
                        value={rule.operator}
                        onChange={(e) => handleUpdateRule(rIdx, { operator: e.target.value as ConditionOperator })}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
                      >
                        {Object.entries(OPERATOR_LABELS).map(([opKey, meta]) => (
                          <option key={opKey} value={opKey}>
                            {meta.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Right Value Operand (Hidden for unary operators) */}
                    {!opMeta.unary ? (
                      <div className="flex-1 min-w-[160px]">
                        <DroppableInput
                          type="text"
                          value={rule.value ?? ''}
                          onValueChange={(val) => handleUpdateRule(rIdx, { value: val })}
                          placeholder="Comparison value or {{data.pill}}"
                          className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>
                    ) : (
                      <div className="flex-1 min-w-[160px] flex items-center px-3 py-1.5 bg-slate-100/80 border border-dashed border-slate-300 rounded-lg text-slate-500 text-[11px] italic font-medium">
                        (Unary presence check)
                      </div>
                    )}

                    {/* Live Rule Status & Delete */}
                    <div className="flex items-center gap-1.5 shrink-0 justify-end">
                      {evalRes?.ready && (
                        <span 
                          className={`flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-md ${
                            evalRes.isMatch 
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                              : 'bg-rose-100 text-rose-800 border border-rose-300'
                          }`}
                          title={`Resolved Left: ${JSON.stringify(evalRes.resolvedLeft)}`}
                        >
                          {evalRes.isMatch ? <Check className="w-3 h-3 text-emerald-600" /> : <X className="w-3 h-3 text-rose-600" />}
                          {evalRes.isMatch ? 'TRUE' : 'FALSE'}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRemoveRule(rIdx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                        title="Remove Rule"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Live Resolved Details Breakdown */}
                  {evalRes?.ready && (
                    <div className="mt-1.5 pt-1.5 border-t border-slate-200/60 flex items-center gap-2 text-[10px] font-mono text-slate-500">
                      <span>Evaluated:</span>
                      <span className="bg-slate-200/80 px-1 py-0.2 rounded text-slate-800 max-w-[200px] truncate">
                        {evalRes.resolvedLeft !== undefined ? JSON.stringify(evalRes.resolvedLeft) : 'undefined'}
                      </span>
                      <span className="font-sans font-bold text-slate-600">{opMeta.label}</span>
                      {!opMeta.unary && (
                        <span className="bg-slate-200/80 px-1 py-0.2 rounded text-slate-800 max-w-[200px] truncate">
                          {evalRes.resolvedRight !== undefined ? JSON.stringify(evalRes.resolvedRight) : JSON.stringify(rule.value)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add Rule Button */}
          <div>
            <button
              type="button"
              onClick={handleAddRule}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Condition Rule
            </button>
          </div>

          {/* Outcomes Routing Configuration */}
          <div className="mt-4 pt-3 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Then Branch (True) */}
            <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>IF Condition is TRUE:</span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={config.thenAction || 'continue'}
                  onChange={(e) => updateConfig({ thenAction: e.target.value as any })}
                  className="w-full bg-white border border-emerald-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                >
                  <option value="continue">Continue to next step in workflow</option>
                  <option value="skip">Skip all downstream steps (Finish early)</option>
                  <option value="stop">Stop workflow and mark as Failed</option>
                  <option value="jump">Jump to specific downstream step</option>
                </select>
              </div>
              {config.thenAction === 'jump' && (
                <div className="pt-1">
                  <select
                    value={config.thenTargetStepId || ''}
                    onChange={(e) => updateConfig({ thenTargetStepId: e.target.value })}
                    className="w-full bg-white border border-emerald-300 rounded-lg px-2 py-1 text-xs text-slate-800 focus:outline-none"
                  >
                    <option value="">-- Select Target Step --</option>
                    {subsequentSteps.map(s => (
                      <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Else Branch (False) */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <CornerDownRight className="w-4 h-4 text-slate-500" />
                <span>ELSE (Condition is FALSE):</span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={config.elseAction || 'skip'}
                  onChange={(e) => updateConfig({ elseAction: e.target.value as any })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                >
                  <option value="skip">Skip downstream steps (Filter out / Do nothing)</option>
                  <option value="continue">Continue workflow anyway</option>
                  <option value="stop">Stop workflow and mark as Failed</option>
                  <option value="jump">Jump to specific downstream step</option>
                </select>
              </div>
              {config.elseAction === 'jump' && (
                <div className="pt-1">
                  <select
                    value={config.elseTargetStepId || ''}
                    onChange={(e) => updateConfig({ elseTargetStepId: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs text-slate-800 focus:outline-none"
                  >
                    <option value="">-- Select Target Step --</option>
                    {subsequentSteps.map(s => (
                      <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SWITCH MODE BUILDER */}
      {config.mode === 'switch' && (
        <div className="space-y-4 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div>
            <label className="text-slate-800 font-bold text-xs block mb-1">
              Field to Switch / Route on:
            </label>
            <DroppableInput
              type="text"
              value={config.switchField || ''}
              onValueChange={(val) => updateConfig({ switchField: val })}
              placeholder="e.g. {{trigger.event}} or {{steps.step_1.output.category}}"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
            />
          </div>

          {/* Cases List */}
          <div className="space-y-2.5">
            <label className="text-slate-700 font-bold text-xs block">Switch Cases:</label>
            {(config.cases || []).map((c, cIdx) => (
              <div key={c.id || cIdx} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-900 flex items-center justify-center text-[10px]">
                      {cIdx + 1}
                    </span>
                    Case #{cIdx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSwitchCase(cIdx)}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div>
                    <span className="text-[11px] text-slate-500 block mb-0.5">When value equals:</span>
                    <input
                      type="text"
                      value={c.value}
                      onChange={(e) => handleUpdateSwitchCase(cIdx, { value: e.target.value })}
                      placeholder="e.g. 'created', 'paid', 200"
                      className="w-full bg-white border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block mb-0.5">Action:</span>
                    <select
                      value={c.action || 'continue'}
                      onChange={(e) => handleUpdateSwitchCase(cIdx, { action: e.target.value as any })}
                      className="w-full bg-white border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800"
                    >
                      <option value="continue">Continue Flow</option>
                      <option value="skip">Skip Rest</option>
                      <option value="jump">Jump to Step</option>
                    </select>
                  </div>
                  {c.action === 'jump' && (
                    <div>
                      <span className="text-[11px] text-slate-500 block mb-0.5">Target Step:</span>
                      <select
                        value={c.targetStepId || ''}
                        onChange={(e) => handleUpdateSwitchCase(cIdx, { targetStepId: e.target.value })}
                        className="w-full bg-white border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800"
                      >
                        <option value="">-- Select Step --</option>
                        {subsequentSteps.map(s => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={handleAddSwitchCase}
              className="flex items-center gap-1 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-xl text-xs font-bold border border-amber-200 transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Case
            </button>
          </div>
        </div>
      )}

      {/* CODE / EXPRESSION MODE */}
      {config.mode === 'expression' && (
        <div className="space-y-2 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-1">
            <label className="text-slate-700 font-bold text-xs">JavaScript Boolean Expression:</label>
            <span className="text-[11px] text-slate-500">
              Available: <code className="text-indigo-600 font-bold">input</code>, <code className="text-amber-600 font-bold">steps</code>, <code className="text-emerald-600 font-bold">vars</code>
            </span>
          </div>
          <DroppableInput
            type="text"
            value={step.condition || ''}
            onValueChange={(val) => onChange({ condition: val })}
            placeholder="e.g. steps.step_1.output.length > 0 && input.force === true"
            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
          />
        </div>
      )}

      {/* Live Simulation Banner */}
      {overallEvaluation.isMatch !== null && (
        <div className={`p-3 rounded-xl border flex items-center justify-between ${
          overallEvaluation.isMatch 
            ? 'bg-emerald-50 border-emerald-300 text-emerald-900' 
            : 'bg-amber-50 border-amber-300 text-amber-900'
        }`}>
          <div className="flex items-center gap-2 text-xs font-bold">
            {overallEvaluation.isMatch ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span>Live Sample Evaluation: {overallEvaluation.text}</span>
          </div>
        </div>
      )}
    </div>
  );
}
