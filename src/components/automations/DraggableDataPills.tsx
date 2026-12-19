import React, { useState, useMemo } from 'react';
import { 
  GripVertical, ChevronRight, ChevronDown, Copy, Check, Layers, 
  ListTree, Braces, Hash, Type, ToggleLeft, Sparkles, Search, 
  Eye, CheckSquare, Plus, ArrowRight, CornerDownRight, HelpCircle
} from 'lucide-react';

export interface DataPillNode {
  id: string;
  key: string;
  path: string;
  stepId: string;
  stepName?: string;
  expression: string;
  shortExpression: string;
  type: 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null' | 'undefined';
  value: any;
  preview: string;
  itemCount?: number;
  keyCount?: number;
  children?: DataPillNode[];
}

/**
 * Recursively parses any JSON data structure into hierarchical pill nodes.
 */
export function parseDataToPillNodes(
  data: any,
  stepId: string,
  stepName?: string,
  currentPath = '',
  depth = 0,
  maxDepth = 6
): DataPillNode[] {
  if (depth > maxDepth) return [];

  const formatExpr = (p: string) => {
    if (stepId === 'trigger') {
      if (!p) return `{{trigger}}`;
      const cleanP = p.startsWith('[') ? p : `.${p}`;
      return `{{trigger${cleanP}}}`;
    }
    if (!p) return `{{steps.${stepId}.output}}`;
    const cleanP = p.startsWith('[') ? p : `.${p}`;
    return `{{steps.${stepId}.output${cleanP}}}`;
  };

  const formatShortExpr = (p: string) => {
    if (stepId === 'trigger') {
      if (!p) return `{{trigger}}`;
      const cleanP = p.startsWith('[') ? p : `.${p}`;
      return `{{trigger${cleanP}}}`;
    }
    if (!p) return `{{${stepId}.output}}`;
    const cleanP = p.startsWith('[') ? p : `.${p}`;
    return `{{${stepId}.output${cleanP}}}`;
  };

  if (data === null) {
    const key = currentPath ? currentPath.split('.').pop() || 'value' : 'output';
    return [{
      id: `${stepId}_${currentPath || 'root'}_null`,
      key,
      path: currentPath,
      stepId,
      stepName,
      expression: formatExpr(currentPath),
      shortExpression: formatShortExpr(currentPath),
      type: 'null',
      value: null,
      preview: 'null'
    }];
  }

  if (typeof data !== 'object') {
    const key = currentPath ? currentPath.split('.').pop() || 'value' : 'output';
    const type = typeof data as 'string' | 'number' | 'boolean';
    let preview = String(data);
    if (type === 'string') {
      preview = data.length > 30 ? `"${data.slice(0, 30)}..."` : `"${data}"`;
    }
    return [{
      id: `${stepId}_${currentPath || 'root'}_${key}`,
      key,
      path: currentPath,
      stepId,
      stepName,
      expression: formatExpr(currentPath),
      shortExpression: formatShortExpr(currentPath),
      type,
      value: data,
      preview
    }];
  }

  if (Array.isArray(data)) {
    const isRoot = currentPath === '';
    const key = isRoot ? 'output' : currentPath.split('.').pop() || 'array';
    
    // Parse children items
    const children: DataPillNode[] = [];
    data.slice(0, 50).forEach((item, idx) => {
      const childPath = isRoot ? `[${idx}]` : `${currentPath}[${idx}]`;
      const itemKey = `[${idx}]`;

      if (item === null || typeof item !== 'object') {
        const itemType = item === null ? 'null' : (typeof item as any);
        let preview = String(item);
        if (itemType === 'string') preview = item.length > 25 ? `"${item.slice(0, 25)}..."` : `"${item}"`;
        children.push({
          id: `${stepId}_${childPath}`,
          key: itemKey,
          path: childPath,
          stepId,
          stepName,
          expression: formatExpr(childPath),
          shortExpression: formatShortExpr(childPath),
          type: itemType,
          value: item,
          preview
        });
      } else if (Array.isArray(item)) {
        const nestedChildren = parseDataToPillNodes(item, stepId, stepName, childPath, depth + 1, maxDepth);
        children.push({
          id: `${stepId}_${childPath}`,
          key: itemKey,
          path: childPath,
          stepId,
          stepName,
          expression: formatExpr(childPath),
          shortExpression: formatShortExpr(childPath),
          type: 'array',
          value: item,
          itemCount: item.length,
          preview: `Array(${item.length})`,
          children: nestedChildren
        });
      } else {
        const nestedChildren = parseDataToPillNodes(item, stepId, stepName, childPath, depth + 1, maxDepth);
        const keysPreview = Object.keys(item).slice(0, 3).join(', ');
        children.push({
          id: `${stepId}_${childPath}`,
          key: itemKey,
          path: childPath,
          stepId,
          stepName,
          expression: formatExpr(childPath),
          shortExpression: formatShortExpr(childPath),
          type: 'object',
          value: item,
          keyCount: Object.keys(item).length,
          preview: `{ ${keysPreview}${Object.keys(item).length > 3 ? '...' : ''} }`,
          children: nestedChildren
        });
      }
    });

    // Preview summary for array
    let previewSummary = `Array(${data.length})`;
    if (data.length > 0 && typeof data[0] === 'string') {
      const sample = data.slice(0, 3).map(x => String(x)).join(', ');
      previewSummary = `[${sample}${data.length > 3 ? '...' : ''}]`;
    }

    const rootNode: DataPillNode = {
      id: `${stepId}_${currentPath || 'root'}`,
      key,
      path: currentPath,
      stepId,
      stepName,
      expression: formatExpr(currentPath),
      shortExpression: formatShortExpr(currentPath),
      type: 'array',
      value: data,
      itemCount: data.length,
      preview: previewSummary,
      children
    };

    return isRoot ? [rootNode] : [rootNode];
  }

  // Object
  const isRoot = currentPath === '';
  const entries = Object.entries(data);

  if (isRoot) {
    // Return nodes for each top-level key (e.g. cities, villages, user, status)
    return entries.map(([k, val]) => {
      const childPath = k;
      if (val === null || typeof val !== 'object') {
        const itemType = val === null ? 'null' : (typeof val as any);
        let preview = String(val);
        if (typeof val === 'string') preview = val.length > 25 ? `"${val.slice(0, 25)}..."` : `"${val}"`;
        return {
          id: `${stepId}_${childPath}`,
          key: k,
          path: childPath,
          stepId,
          stepName,
          expression: formatExpr(childPath),
          shortExpression: formatShortExpr(childPath),
          type: itemType,
          value: val,
          preview
        };
      } else if (Array.isArray(val)) {
        const nestedChildren = parseDataToPillNodes(val, stepId, stepName, childPath, depth + 1, maxDepth);
        let previewSummary = `Array(${val.length})`;
        if (val.length > 0 && typeof val[0] === 'string') {
          const sample = val.slice(0, 3).map(x => String(x)).join(', ');
          previewSummary = `[${sample}${val.length > 3 ? '...' : ''}]`;
        }
        return {
          id: `${stepId}_${childPath}`,
          key: k,
          path: childPath,
          stepId,
          stepName,
          expression: formatExpr(childPath),
          shortExpression: formatShortExpr(childPath),
          type: 'array',
          value: val,
          itemCount: val.length,
          preview: previewSummary,
          children: nestedChildren.length > 0 && nestedChildren[0].children ? nestedChildren[0].children : nestedChildren
        };
      } else {
        const nestedChildren = parseDataToPillNodes(val, stepId, stepName, childPath, depth + 1, maxDepth);
        const keysPreview = Object.keys(val).slice(0, 3).join(', ');
        return {
          id: `${stepId}_${childPath}`,
          key: k,
          path: childPath,
          stepId,
          stepName,
          expression: formatExpr(childPath),
          shortExpression: formatShortExpr(childPath),
          type: 'object',
          value: val,
          keyCount: Object.keys(val).length,
          preview: `{ ${keysPreview}${Object.keys(val).length > 3 ? '...' : ''} }`,
          children: nestedChildren
        };
      }
    });
  } else {
    // Nested object
    const key = currentPath.split('.').pop() || 'object';
    const children: DataPillNode[] = [];
    entries.forEach(([k, val]) => {
      const childPath = `${currentPath}.${k}`;
      const subNodes = parseDataToPillNodes(val, stepId, stepName, childPath, depth + 1, maxDepth);
      children.push(...subNodes);
    });

    const keysPreview = Object.keys(data).slice(0, 3).join(', ');
    return [{
      id: `${stepId}_${currentPath}`,
      key,
      path: currentPath,
      stepId,
      stepName,
      expression: formatExpr(currentPath),
      shortExpression: formatShortExpr(currentPath),
      type: 'object',
      value: data,
      keyCount: Object.keys(data).length,
      preview: `{ ${keysPreview}${Object.keys(data).length > 3 ? '...' : ''} }`,
      children
    }];
  }
}

/**
 * Returns color-coded badge classes for each data type.
 */
export function getTypeStyles(type: string) {
  switch (type) {
    case 'array':
      return {
        bg: 'bg-cyan-50',
        border: 'border-cyan-200 hover:border-cyan-400',
        text: 'text-cyan-900',
        badge: 'bg-cyan-100 text-cyan-800 border-cyan-200',
        glow: 'hover:shadow-cyan-500/10'
      };
    case 'object':
      return {
        bg: 'bg-purple-50',
        border: 'border-purple-200 hover:border-purple-400',
        text: 'text-purple-900',
        badge: 'bg-purple-100 text-purple-800 border-purple-200',
        glow: 'hover:shadow-purple-500/10'
      };
    case 'string':
      return {
        bg: 'bg-emerald-50',
        border: 'border-emerald-200 hover:border-emerald-400',
        text: 'text-emerald-900',
        badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        glow: 'hover:shadow-emerald-500/10'
      };
    case 'number':
      return {
        bg: 'bg-amber-50',
        border: 'border-amber-200 hover:border-amber-400',
        text: 'text-amber-900',
        badge: 'bg-amber-100 text-amber-800 border-amber-200',
        glow: 'hover:shadow-amber-500/10'
      };
    case 'boolean':
      return {
        bg: 'bg-indigo-50',
        border: 'border-indigo-200 hover:border-indigo-400',
        text: 'text-indigo-900',
        badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
        glow: 'hover:shadow-indigo-500/10'
      };
    default:
      return {
        bg: 'bg-slate-50',
        border: 'border-slate-200 hover:border-slate-400',
        text: 'text-slate-900',
        badge: 'bg-slate-100 text-slate-700 border-slate-200',
        glow: 'hover:shadow-slate-500/10'
      };
  }
}

/**
 * Single Draggable Data Pill (with recursive expansion if Array or Object).
 */
export interface DraggableDataPillProps {
  pill: DataPillNode;
  onInsert?: (expression: string) => void;
  defaultExpanded?: boolean;
  compact?: boolean;
  level?: number;
}

export function DraggableDataPill({
  pill,
  onInsert,
  defaultExpanded = false,
  compact = false,
  level = 0
}: DraggableDataPillProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [copied, setCopied] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const hasChildren = Boolean(pill.children && pill.children.length > 0);
  const styles = getTypeStyles(pill.type);

  const handleDragStart = (e: React.DragEvent) => {
    setIsDragging(true);
    e.dataTransfer.setData('text/plain', pill.expression);
    e.dataTransfer.setData('application/json', JSON.stringify({
      expression: pill.expression,
      shortExpression: pill.shortExpression,
      path: pill.path,
      stepId: pill.stepId,
      type: pill.type,
      key: pill.key,
      value: pill.value
    }));
    e.dataTransfer.effectAllowed = 'copyMove';

    // Set custom drag preview text if supported
    try {
      const dragGhost = document.createElement('div');
      dragGhost.className = 'fixed -top-96 bg-slate-900 text-cyan-300 font-mono text-xs px-2.5 py-1 rounded-lg shadow-xl border border-cyan-400 z-50 pointer-events-none';
      dragGhost.textContent = pill.expression;
      document.body.appendChild(dragGhost);
      e.dataTransfer.setDragImage(dragGhost, 10, 10);
      setTimeout(() => document.body.removeChild(dragGhost), 0);
    } catch {}
  };

  const handleDragEnd = () => {
    setIsDragging(false);
  };

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(pill.expression);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleInsertClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onInsert) {
      onInsert(pill.expression);
    } else {
      handleCopy(e);
    }
  };

  return (
    <div className={`flex flex-col select-none transition-all ${level > 0 ? 'ml-3 mt-1.5' : ''}`}>
      {/* Pill Container */}
      <div
        draggable
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onClick={() => {
          if (hasChildren) {
            setIsExpanded(!isExpanded);
          } else if (onInsert) {
            onInsert(pill.expression);
          }
        }}
        title={`Drag into any input, or click to ${hasChildren ? 'expand' : 'insert'}: ${pill.expression}`}
        className={`group relative inline-flex items-center gap-1.5 px-2 py-1 rounded-xl border transition-all cursor-grab active:cursor-grabbing shadow-2xs max-w-full min-w-0 ${styles.bg} ${styles.border} ${styles.glow} ${
          isDragging ? 'opacity-40 scale-95 ring-2 ring-cyan-500' : 'hover:scale-[1.01]'
        }`}
      >
        {/* Drag Handle Icon */}
        <div className="flex items-center text-slate-400 group-hover:text-slate-700 cursor-grab shrink-0">
          <GripVertical className="w-3 h-3 -mr-0.5" />
        </div>

        {/* Type Badge */}
        <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border font-mono shrink-0 ${styles.badge}`}>
          {pill.type === 'array' ? `List[${pill.itemCount ?? pill.children?.length ?? 0}]` : pill.type === 'object' ? `{ }` : pill.type}
        </span>

        {/* Key Label */}
        <span className="text-xs font-bold font-mono text-slate-900 group-hover:text-cyan-700 transition-colors shrink-0 truncate max-w-[130px]">
          {pill.key}
        </span>

        {/* Value Preview (if not expanded container) */}
        {pill.preview && (
          <span className="text-[11px] text-slate-500 font-mono truncate min-w-0 max-w-[110px] sm:max-w-[160px]" title={String(pill.value)}>
            {pill.preview}
          </span>
        )}

        {/* Actions Cluster */}
        <div className="flex items-center gap-1 ml-auto pl-1 shrink-0">
          {/* Quick Insert / Copy button */}
          <button
            type="button"
            onClick={handleInsertClick}
            className="p-0.5 rounded text-slate-400 hover:text-cyan-700 hover:bg-white/80 transition-colors"
            title={onInsert ? `Insert ${pill.expression}` : `Copy ${pill.expression}`}
          >
            {copied ? (
              <Check className="w-3 h-3 text-emerald-600" />
            ) : onInsert ? (
              <Plus className="w-3 h-3 text-slate-500 hover:text-cyan-700" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
          </button>

          {/* Expand / Collapse Chevron if it has children */}
          {hasChildren && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded(!isExpanded);
              }}
              className={`p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-white/80 transition-transform ${
                isExpanded ? 'rotate-90 text-cyan-700' : ''
              }`}
              title={isExpanded ? 'Collapse nested items' : `Expand ${pill.children?.length} item(s)`}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Expanded Children Tree */}
      {hasChildren && isExpanded && (
        <div className="relative pl-3.5 pt-1 space-y-1 border-l-2 border-slate-200/80 ml-2 animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono pb-0.5">
            <span>
              {pill.type === 'array' ? `${pill.children?.length} item${pill.children?.length === 1 ? '' : 's'} inside ${pill.key}` : `properties of ${pill.key}`}:
            </span>
            <span className="text-slate-400 italic">drag any item below ↴</span>
          </div>
          {pill.children?.map((child) => (
            <DraggableDataPill
              key={child.id}
              pill={child}
              onInsert={onInsert}
              level={level + 1}
              compact={compact}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Full Hierarchical Data Pills Explorer & Inspector.
 */
export interface DataPillTreeProps {
  data: any;
  stepId: string;
  stepName?: string;
  onInsert?: (expression: string) => void;
  title?: string;
  maxInitialExpandLevel?: number;
}

export function DataPillTree({
  data,
  stepId,
  stepName,
  onInsert,
  title,
  maxInitialExpandLevel = 1
}: DataPillTreeProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandAll, setExpandAll] = useState(false);

  const pills = useMemo(() => {
    if (data === undefined) return [];
    return parseDataToPillNodes(data, stepId, stepName);
  }, [data, stepId, stepName]);

  const filteredPills = useMemo(() => {
    if (!searchTerm.trim()) return pills;
    const term = searchTerm.toLowerCase();

    function filterNode(node: DataPillNode): DataPillNode | null {
      const match = node.key.toLowerCase().includes(term) ||
                    node.path.toLowerCase().includes(term) ||
                    String(node.value).toLowerCase().includes(term) ||
                    node.expression.toLowerCase().includes(term);

      if (node.children) {
        const filteredChildren = node.children
          .map(filterNode)
          .filter(Boolean) as DataPillNode[];

        if (match || filteredChildren.length > 0) {
          return {
            ...node,
            children: filteredChildren.length > 0 ? filteredChildren : node.children
          };
        }
      }

      return match ? node : null;
    }

    return pills.map(filterNode).filter(Boolean) as DataPillNode[];
  }, [pills, searchTerm]);

  if (pills.length === 0) {
    return (
      <div className="py-2.5 px-3 text-center text-[11px] text-slate-400 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
        No output data available yet. Test this step to view variables.
      </div>
    );
  }

  const hasExpandableChildren = pills.some(p => p.children && p.children.length > 0);

  return (
    <div className="space-y-2 w-full min-w-0">
      {/* Header controls only if title or expandable nodes exist */}
      {(title || hasExpandableChildren) && (
        <div className="flex items-center justify-between gap-2 pb-1 text-xs">
          {title && (
            <span className="font-bold text-slate-800 truncate">
              {title}
            </span>
          )}
          {hasExpandableChildren && (
            <button
              type="button"
              onClick={() => setExpandAll(!expandAll)}
              className="text-[10px] font-semibold text-slate-500 hover:text-indigo-600 px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-50 transition-colors ml-auto cursor-pointer"
            >
              {expandAll ? 'Collapse All' : 'Expand All'}
            </button>
          )}
        </div>
      )}

      {/* Pill Tree list */}
      <div className="flex flex-wrap gap-1.5 w-full min-w-0 max-h-80 overflow-y-auto pr-0.5">
        {filteredPills.map((pill) => (
          <DraggableDataPill
            key={pill.id}
            pill={pill}
            onInsert={onInsert}
            defaultExpanded={expandAll}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Compact Step Data Pills Bar:
 * Placed in the variables sidebar or step inspection panel.
 * Renders top-level grouped pills with drag capability.
 */
export interface StepDataPillsBarProps {
  stepId: string;
  stepName?: string;
  resultData?: any;
  onInsertPill?: (expression: string) => void;
  onGenerateSample?: () => void;
}

export function StepDataPillsBar({
  stepId,
  stepName,
  resultData,
  onInsertPill,
}: StepDataPillsBarProps) {
  const pills = useMemo(() => {
    if (!resultData) return [];
    return parseDataToPillNodes(resultData, stepId, stepName);
  }, [resultData, stepId, stepName]);

  if (!resultData || pills.length === 0) {
    return (
      <div className="py-2 px-1 text-[11px] text-slate-400 italic">
        No output data yet — run step test to view variables
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full min-w-0 animate-in fade-in slide-in-from-top-1 duration-200">
      <DataPillTree
        data={resultData}
        stepId={stepId}
        stepName={stepName}
        onInsert={onInsertPill}
      />
    </div>
  );
}

/**
 * Droppable Input Component:
 * Replaces standard text inputs, automatically accepting dropped data pills
 * and providing visual drag-over feedback and click-to-insert pill helpers.
 */
export interface DroppableInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  onValueChange: (val: string) => void;
  availablePills?: DataPillNode[];
  label?: string;
  fieldId?: string;
}

export function DroppableInput({
  value = '',
  onValueChange,
  availablePills = [],
  className = '',
  placeholder,
  ...props
}: DroppableInputProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [showPillPicker, setShowPillPicker] = useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const droppedText = e.dataTransfer.getData('text/plain');
    if (!droppedText) return;

    const input = inputRef.current;
    if (input && typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const current = String(value || '');
      const nextVal = current.substring(0, start) + droppedText + current.substring(end);
      onValueChange(nextVal);
    } else {
      const current = String(value || '');
      const nextVal = current ? `${current} ${droppedText}` : droppedText;
      onValueChange(nextVal);
    }
  };

  const insertPill = (expr: string) => {
    const current = String(value || '');
    const nextVal = current ? `${current} ${expr}` : expr;
    onValueChange(nextVal);
    setShowPillPicker(false);
  };

  return (
    <div className="relative w-full">
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        placeholder={placeholder || 'Enter value or drag & drop data pills here...'}
        className={`w-full transition-all ${className} ${
          isDragOver 
            ? 'border-cyan-500 bg-cyan-50/40 ring-2 ring-cyan-400/40 shadow-inner' 
            : ''
        }`}
        {...props}
      />

      {isDragOver && (
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[10px] font-bold text-cyan-700 bg-cyan-100 border border-cyan-300 px-1.5 py-0.5 rounded shadow-xs pointer-events-none animate-pulse">
          <Sparkles className="w-3 h-3 text-cyan-600" />
          <span>Drop to insert pill</span>
        </div>
      )}
    </div>
  );
}

/**
 * Droppable Textarea Component:
 * Replaces standard textareas, supporting drag-and-drop of data pills at cursor position.
 */
export interface DroppableTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  onValueChange: (val: string) => void;
  availablePills?: DataPillNode[];
}

export function DroppableTextarea({
  value = '',
  onValueChange,
  availablePills = [],
  className = '',
  placeholder,
  ...props
}: DroppableTextareaProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const droppedText = e.dataTransfer.getData('text/plain');
    if (!droppedText) return;

    const textarea = textareaRef.current;
    if (textarea && typeof textarea.selectionStart === 'number' && typeof textarea.selectionEnd === 'number') {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const current = String(value || '');
      const nextVal = current.substring(0, start) + droppedText + current.substring(end);
      onValueChange(nextVal);
    } else {
      const current = String(value || '');
      const nextVal = current ? `${current} ${droppedText}` : droppedText;
      onValueChange(nextVal);
    }
  };

  return (
    <div className="relative w-full">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        placeholder={placeholder || 'Enter value, JSON, or drag & drop data pills here...'}
        className={`w-full transition-all ${className} ${
          isDragOver 
            ? 'border-cyan-500 bg-cyan-50/40 ring-2 ring-cyan-400/40 shadow-inner' 
            : ''
        }`}
        {...props}
      />

      {isDragOver && (
        <div className="absolute right-3 top-3 flex items-center gap-1 text-[10px] font-bold text-cyan-700 bg-cyan-100 border border-cyan-300 px-2 py-0.5 rounded shadow-xs pointer-events-none animate-pulse">
          <Sparkles className="w-3 h-3 text-cyan-600" />
          <span>Drop to insert pill</span>
        </div>
      )}
    </div>
  );
}
