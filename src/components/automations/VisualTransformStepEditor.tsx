import React, { useState, useMemo, useEffect } from 'react';
import { 
  Wrench, Code2, Sparkles, Layers, FileText, Database, 
  ListFilter, Calendar, Calculator, Image as ImageIcon, 
  ArrowRight, CheckCircle2, Play, RefreshCw, Copy, Check,
  AlertCircle, Split, Plus, Trash2
} from 'lucide-react';
import { 
  AutomationStep, 
  VisualTransformConfig, 
  TransformCategory 
} from '../../types';
import { DraggableDataPill, parseDataToPillNodes, DroppableInput, DroppableTextarea } from './DraggableDataPills';
import { resolveContextValue } from './VisualConditionStepEditor';

interface VisualTransformStepEditorProps {
  step: AutomationStep;
  stepIndex: number;
  prevStepOutputs: { id: string; name: string; output: any }[];
  onChange: (partial: Partial<AutomationStep>) => void;
}

interface OperationMeta {
  id: string;
  name: string;
  description: string;
  category: TransformCategory;
  paramsSchema: {
    name: string;
    label: string;
    type: 'string' | 'number' | 'boolean' | 'textarea' | 'select' | 'kv_list';
    placeholder?: string;
    options?: { label: string; value: any }[];
    defaultValue?: any;
    description?: string;
  }[];
}

const TRANSFORM_OPERATIONS: Record<TransformCategory, OperationMeta[]> = {
  text: [
    {
      id: 'template',
      name: 'Template / Interpolation',
      description: 'Create custom text inserting data pills e.g. "Hello {{trigger.name}}, order {{trigger.id}} is confirmed!"',
      category: 'text',
      paramsSchema: [
        { name: 'template', label: 'Text Template', type: 'textarea', placeholder: 'Hello {{trigger.name}}! Your status is {{steps.step_1.output.status}}.' }
      ]
    },
    {
      id: 'case_conversion',
      name: 'Change Letter Case',
      description: 'Convert text to UPPERCASE, lowercase, Title Case, or Capitalize',
      category: 'text',
      paramsSchema: [
        { name: 'value', label: 'Input Text', type: 'string', placeholder: '{{trigger.text}} or raw text' },
        { 
          name: 'targetCase', 
          label: 'Target Case', 
          type: 'select', 
          defaultValue: 'upper',
          options: [
            { label: 'UPPERCASE', value: 'upper' },
            { label: 'lowercase', value: 'lower' },
            { label: 'Title Case (Every Word)', value: 'title' },
            { label: 'Capitalize (First Letter)', value: 'capitalize' }
          ] 
        }
      ]
    },
    {
      id: 'replace',
      name: 'Replace Text / Regex',
      description: 'Find and replace matching text or patterns',
      category: 'text',
      paramsSchema: [
        { name: 'value', label: 'Input Text', type: 'string', placeholder: '{{trigger.body}}' },
        { name: 'find', label: 'Find String / Pattern', type: 'string', placeholder: 'draft' },
        { name: 'replaceWith', label: 'Replace With', type: 'string', placeholder: 'published' },
        { name: 'replaceAll', label: 'Replace All Occurrences', type: 'boolean', defaultValue: true }
      ]
    },
    {
      id: 'split',
      name: 'Split String & Pick Item',
      description: 'Split text by delimiter and extract a specific segment or all',
      category: 'text',
      paramsSchema: [
        { name: 'value', label: 'Input Text', type: 'string', placeholder: 'e.g. john.doe@example.com' },
        { name: 'delimiter', label: 'Delimiter', type: 'string', placeholder: '@', defaultValue: ',' },
        { 
          name: 'pickIndex', 
          label: 'Item to pick', 
          type: 'select', 
          defaultValue: '0',
          options: [
            { label: 'First Item (Index 0)', value: '0' },
            { label: 'Second Item (Index 1)', value: '1' },
            { label: 'Last Item', value: 'last' },
            { label: 'All Items (Return as Array)', value: 'all' }
          ]
        }
      ]
    },
    {
      id: 'substring',
      name: 'Substring / Truncate',
      description: 'Extract portion of string or truncate with ellipsis',
      category: 'text',
      paramsSchema: [
        { name: 'value', label: 'Input Text', type: 'string', placeholder: '{{trigger.description}}' },
        { name: 'start', label: 'Start Index', type: 'number', defaultValue: 0 },
        { name: 'length', label: 'Max Length', type: 'number', defaultValue: 100 },
        { name: 'addEllipsis', label: 'Add "..." if truncated', type: 'boolean', defaultValue: true }
      ]
    },
    {
      id: 'slugify',
      name: 'Slugify (URL Safe)',
      description: 'Convert any title or sentence into a URL-friendly slug (e.g. "My New Post" -> "my-new-post")',
      category: 'text',
      paramsSchema: [
        { name: 'value', label: 'Input Text', type: 'string', placeholder: '{{trigger.title}}' }
      ]
    },
    {
      id: 'base64_url',
      name: 'Base64 & URL Encode / Decode',
      description: 'Encode or decode strings to/from Base64 or URL component format',
      category: 'text',
      paramsSchema: [
        { name: 'value', label: 'Input String', type: 'string', placeholder: '{{trigger.content}}' },
        { 
          name: 'action', 
          label: 'Operation', 
          type: 'select', 
          defaultValue: 'base64_encode',
          options: [
            { label: 'Base64 Encode', value: 'base64_encode' },
            { label: 'Base64 Decode', value: 'base64_decode' },
            { label: 'URL Component Encode', value: 'url_encode' },
            { label: 'URL Component Decode', value: 'url_decode' }
          ]
        }
      ]
    }
  ],

  json: [
    {
      id: 'extract_field',
      name: 'Extract Nested Field',
      description: 'Extract a specific property path (e.g. user.profile.email) from previous step output',
      category: 'json',
      paramsSchema: [
        { name: 'field', label: 'Target Field Path', type: 'string', placeholder: '{{steps.step_1.output.user.email}} or user.email' }
      ]
    },
    {
      id: 'pick_keys',
      name: 'Pick Specific Keys',
      description: 'Filter object to include only specified keys',
      category: 'json',
      paramsSchema: [
        { name: 'object', label: 'Source Object / Variable', type: 'string', placeholder: '{{steps.step_1.output}}' },
        { name: 'keys', label: 'Keys to Keep (comma separated)', type: 'string', placeholder: 'id, name, email, status' }
      ]
    },
    {
      id: 'omit_keys',
      name: 'Omit Keys',
      description: 'Remove sensitive or large keys from an object',
      category: 'json',
      paramsSchema: [
        { name: 'object', label: 'Source Object', type: 'string', placeholder: '{{trigger}}' },
        { name: 'keys', label: 'Keys to Remove (comma separated)', type: 'string', placeholder: 'password, secretKey, rawHeaders' }
      ]
    },
    {
      id: 'merge_objects',
      name: 'Merge Objects',
      description: 'Combine multiple JSON objects into a single consolidated object',
      category: 'json',
      paramsSchema: [
        { name: 'object1', label: 'First Object', type: 'string', placeholder: '{{trigger}}' },
        { name: 'object2', label: 'Second Object', type: 'string', placeholder: '{{steps.step_1.output}}' }
      ]
    },
    {
      id: 'parse_stringify',
      name: 'Parse or Stringify JSON',
      description: 'Convert JSON string to structured object or serialize object to JSON string',
      category: 'json',
      paramsSchema: [
        { name: 'value', label: 'Source Value', type: 'string', placeholder: '{{trigger.rawPayload}}' },
        { 
          name: 'action', 
          label: 'Operation', 
          type: 'select', 
          defaultValue: 'parse',
          options: [
            { label: 'Parse JSON String -> Object', value: 'parse' },
            { label: 'Stringify Object -> JSON String (Pretty)', value: 'stringify_pretty' },
            { label: 'Stringify Object -> JSON String (Compact)', value: 'stringify_compact' }
          ]
        }
      ]
    }
  ],

  array: [
    {
      id: 'pluck_field',
      name: 'Pluck Field (Map List)',
      description: 'Extract a specific attribute from each object in an array (e.g. get list of all user emails)',
      category: 'array',
      paramsSchema: [
        { name: 'array', label: 'Source Array / List', type: 'string', placeholder: '{{steps.step_1.output.users}}' },
        { name: 'property', label: 'Property to Pluck', type: 'string', placeholder: 'email' }
      ]
    },
    {
      id: 'filter',
      name: 'Filter Array Items',
      description: 'Filter items in an array matching a specific condition',
      category: 'array',
      paramsSchema: [
        { name: 'array', label: 'Source Array', type: 'string', placeholder: '{{steps.step_1.output.items}}' },
        { name: 'filterKey', label: 'Item Property to Check', type: 'string', placeholder: 'status' },
        { 
          name: 'operator', 
          label: 'Condition', 
          type: 'select', 
          defaultValue: 'equals',
          options: [
            { label: 'Equals', value: 'equals' },
            { label: 'Not Equals', value: 'not_equals' },
            { label: 'Contains', value: 'contains' },
            { label: 'Greater Than', value: 'greater_than' },
            { label: 'Is Truthy / Exists', value: 'is_truthy' }
          ]
        },
        { name: 'compareValue', label: 'Value to Compare Against', type: 'string', placeholder: 'active' }
      ]
    },
    {
      id: 'sort',
      name: 'Sort Array',
      description: 'Sort list of items or objects in ascending or descending order',
      category: 'array',
      paramsSchema: [
        { name: 'array', label: 'Source Array', type: 'string', placeholder: '{{steps.step_1.output.rows}}' },
        { name: 'sortKey', label: 'Sort by Property (optional)', type: 'string', placeholder: 'createdAt or price' },
        { 
          name: 'direction', 
          label: 'Sort Direction', 
          type: 'select', 
          defaultValue: 'asc',
          options: [
            { label: 'Ascending (A-Z / 1-9)', value: 'asc' },
            { label: 'Descending (Z-A / 9-1)', value: 'desc' }
          ]
        }
      ]
    },
    {
      id: 'slice_limit',
      name: 'Limit & Slice Items',
      description: 'Take top N items, slice range, or grab latest items',
      category: 'array',
      paramsSchema: [
        { name: 'array', label: 'Source Array', type: 'string', placeholder: '{{steps.step_1.output.articles}}' },
        { name: 'limit', label: 'Number of Items (Limit)', type: 'number', defaultValue: 5 },
        { name: 'skip', label: 'Skip First N items', type: 'number', defaultValue: 0 }
      ]
    },
    {
      id: 'aggregate',
      name: 'Aggregate & Calculate',
      description: 'Sum, Average, Min, Max, or Count values in a list',
      category: 'array',
      paramsSchema: [
        { name: 'array', label: 'Source Array', type: 'string', placeholder: '{{steps.step_1.output.orders}}' },
        { name: 'property', label: 'Numeric Property (optional if array of numbers)', type: 'string', placeholder: 'amount' },
        { 
          name: 'operation', 
          label: 'Aggregation Type', 
          type: 'select', 
          defaultValue: 'sum',
          options: [
            { label: 'Sum', value: 'sum' },
            { label: 'Average', value: 'average' },
            { label: 'Count (Length)', value: 'count' },
            { label: 'Minimum', value: 'min' },
            { label: 'Maximum', value: 'max' }
          ]
        }
      ]
    },
    {
      id: 'join',
      name: 'Join Array to String',
      description: 'Combine list of items into a single string with a separator (e.g. comma or newline)',
      category: 'array',
      paramsSchema: [
        { name: 'array', label: 'Source Array', type: 'string', placeholder: '{{steps.step_1.output.tags}}' },
        { name: 'separator', label: 'Separator', type: 'string', defaultValue: ', ', placeholder: ', ' }
      ]
    },
    {
      id: 'deduplicate',
      name: 'Deduplicate (Unique Items)',
      description: 'Remove duplicate elements or deduplicate objects by key',
      category: 'array',
      paramsSchema: [
        { name: 'array', label: 'Source Array', type: 'string', placeholder: '{{steps.step_1.output.emails}}' },
        { name: 'uniqueKey', label: 'Unique Property (optional)', type: 'string', placeholder: 'id or email' }
      ]
    }
  ],

  date: [
    {
      id: 'now',
      name: 'Current Date & Timestamp',
      description: 'Generate timestamp of execution time in standard formats',
      category: 'date',
      paramsSchema: [
        { 
          name: 'format', 
          label: 'Format', 
          type: 'select', 
          defaultValue: 'iso',
          options: [
            { label: 'ISO-8601 (2026-08-29T12:00:00.000Z)', value: 'iso' },
            { label: 'Unix Timestamp Milliseconds', value: 'unix_ms' },
            { label: 'Unix Timestamp Seconds', value: 'unix_sec' },
            { label: 'Date only (YYYY-MM-DD)', value: 'date_only' },
            { label: 'Human Readable (MMM D, YYYY h:mm A)', value: 'human' }
          ]
        }
      ]
    },
    {
      id: 'format_date',
      name: 'Format Existing Date',
      description: 'Convert any date string or timestamp into a desired format',
      category: 'date',
      paramsSchema: [
        { name: 'date', label: 'Date Input', type: 'string', placeholder: '{{trigger.created_at}} or 2026-08-29' },
        { 
          name: 'format', 
          label: 'Output Format', 
          type: 'select', 
          defaultValue: 'human',
          options: [
            { label: 'Human Readable (MMM D, YYYY h:mm A)', value: 'human' },
            { label: 'Date only (YYYY-MM-DD)', value: 'date_only' },
            { label: 'Time only (HH:mm:ss)', value: 'time_only' },
            { label: 'ISO-8601', value: 'iso' },
            { label: 'Unix Seconds', value: 'unix_sec' }
          ]
        }
      ]
    },
    {
      id: 'add_subtract',
      name: 'Add / Subtract Time',
      description: 'Add or subtract minutes, hours, or days to a date',
      category: 'date',
      paramsSchema: [
        { name: 'date', label: 'Base Date (Leave empty for Now)', type: 'string', placeholder: '{{trigger.timestamp}} or now' },
        { name: 'amount', label: 'Amount (Negative to subtract)', type: 'number', defaultValue: 1 },
        { 
          name: 'unit', 
          label: 'Time Unit', 
          type: 'select', 
          defaultValue: 'days',
          options: [
            { label: 'Minutes', value: 'minutes' },
            { label: 'Hours', value: 'hours' },
            { label: 'Days', value: 'days' },
            { label: 'Weeks', value: 'weeks' },
            { label: 'Months', value: 'months' }
          ]
        }
      ]
    }
  ],

  math: [
    {
      id: 'calculate',
      name: 'Math Calculation',
      description: 'Compute mathematical expressions e.g. {{trigger.price}} * {{trigger.quantity}} * 1.1',
      category: 'math',
      paramsSchema: [
        { name: 'expression', label: 'Math Expression', type: 'string', placeholder: '{{trigger.subtotal}} * 1.18 + 5.00' }
      ]
    },
    {
      id: 'round',
      name: 'Round Number',
      description: 'Round number to decimal places, ceil, or floor',
      category: 'math',
      paramsSchema: [
        { name: 'number', label: 'Input Number', type: 'string', placeholder: '{{steps.step_1.output.total}}' },
        { name: 'decimals', label: 'Decimal Places', type: 'number', defaultValue: 2 },
        { 
          name: 'method', 
          label: 'Rounding Method', 
          type: 'select', 
          defaultValue: 'round',
          options: [
            { label: 'Standard Round', value: 'round' },
            { label: 'Ceil (Round Up)', value: 'ceil' },
            { label: 'Floor (Round Down)', value: 'floor' }
          ]
        }
      ]
    },
    {
      id: 'random',
      name: 'Random Generator',
      description: 'Generate random number in range or unique UUID',
      category: 'math',
      paramsSchema: [
        { 
          name: 'type', 
          label: 'Generation Type', 
          type: 'select', 
          defaultValue: 'range',
          options: [
            { label: 'Random Integer in Range', value: 'range' },
            { label: 'Random UUID / ID', value: 'uuid' }
          ]
        },
        { name: 'min', label: 'Minimum (if range)', type: 'number', defaultValue: 1 },
        { name: 'max', label: 'Maximum (if range)', type: 'number', defaultValue: 1000 }
      ]
    }
  ],

  image: [
    {
      id: 'to_data_uri',
      name: 'To Data URI (Base64)',
      description: 'Format Base64 string into browser-ready image data URI',
      category: 'image',
      paramsSchema: [
        { name: 'base64', label: 'Base64 Content / URL', type: 'string', placeholder: '{{steps.step_1.output.image}}' },
        { name: 'mimeType', label: 'MIME Type', type: 'string', defaultValue: 'image/png', placeholder: 'image/png or image/jpeg' }
      ]
    },
    {
      id: 'parse_file_url',
      name: 'Parse File / Image URL',
      description: 'Extract file name, extension, and mime from URL',
      category: 'image',
      paramsSchema: [
        { name: 'url', label: 'File / Image URL', type: 'string', placeholder: 'https://example.com/assets/report.pdf' }
      ]
    }
  ],

  code: []
};

// Pure client-side execution evaluator for visual transforms
export function executeVisualTransform(
  config: VisualTransformConfig, 
  contextMap: Record<string, any>
): any {
  if (config.mode === 'code') return null;

  const { category, operation, params = {} } = config;

  // Resolve parameter values
  const resolveParam = (val: any): any => {
    if (val === undefined || val === null) return val;
    if (typeof val === 'string') {
      const match = val.trim().match(/^\{\{\s*([^}]+)\s*\}\}$/);
      if (match) {
        return resolveContextValue(match[1], contextMap);
      }
      return val.replace(/\{\{\s*([^}]+)\s*\}\}/g, (_, expr) => {
        const res = resolveContextValue(expr, contextMap);
        return res !== undefined && res !== null ? (typeof res === 'object' ? JSON.stringify(res) : String(res)) : '';
      });
    }
    return val;
  };

  try {
    switch (category) {
      case 'text': {
        if (operation === 'template') {
          return resolveParam(params.template || '');
        }
        if (operation === 'case_conversion') {
          const str = String(resolveParam(params.value) || '');
          const target = params.targetCase || 'upper';
          if (target === 'upper') return str.toUpperCase();
          if (target === 'lower') return str.toLowerCase();
          if (target === 'capitalize') return str.charAt(0).toUpperCase() + str.slice(1);
          if (target === 'title') {
            return str.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase());
          }
          return str;
        }
        if (operation === 'replace') {
          const str = String(resolveParam(params.value) || '');
          const find = String(params.find || '');
          const replaceWith = String(params.replaceWith || '');
          if (!find) return str;
          if (params.replaceAll !== false) {
            return str.split(find).join(replaceWith);
          }
          return str.replace(find, replaceWith);
        }
        if (operation === 'split') {
          const str = String(resolveParam(params.value) || '');
          const delim = params.delimiter !== undefined ? params.delimiter : ',';
          const parts = str.split(delim);
          const pick = params.pickIndex || '0';
          if (pick === 'all') return parts;
          if (pick === 'last') return parts[parts.length - 1] || '';
          const idx = parseInt(pick, 10);
          return parts[idx] || '';
        }
        if (operation === 'substring') {
          const str = String(resolveParam(params.value) || '');
          const start = Number(params.start) || 0;
          const length = Number(params.length) || str.length;
          let sub = str.substr(start, length);
          if (params.addEllipsis && str.length > start + length) {
            sub += '...';
          }
          return sub;
        }
        if (operation === 'slugify') {
          const str = String(resolveParam(params.value) || '');
          return str
            .toLowerCase()
            .trim()
            .replace(/[^\w\s-]/g, '')
            .replace(/[\s_-]+/g, '-')
            .replace(/^-+|-+$/g, '');
        }
        if (operation === 'base64_url') {
          const str = String(resolveParam(params.value) || '');
          const action = params.action || 'base64_encode';
          if (action === 'base64_encode') {
            try { return btoa(unescape(encodeURIComponent(str))); } catch (e) { return str; }
          }
          if (action === 'base64_decode') {
            try { return decodeURIComponent(escape(atob(str))); } catch (e) { return str; }
          }
          if (action === 'url_encode') return encodeURIComponent(str);
          if (action === 'url_decode') return decodeURIComponent(str);
          return str;
        }
        break;
      }

      case 'json': {
        if (operation === 'extract_field') {
          return resolveParam(params.field);
        }
        if (operation === 'pick_keys') {
          const obj = resolveParam(params.object);
          if (!obj || typeof obj !== 'object') return {};
          const keys = String(params.keys || '').split(',').map(k => k.trim()).filter(Boolean);
          const res: any = {};
          for (const k of keys) {
            if (k in obj) res[k] = obj[k];
          }
          return res;
        }
        if (operation === 'omit_keys') {
          const obj = resolveParam(params.object);
          if (!obj || typeof obj !== 'object') return {};
          const keys = new Set(String(params.keys || '').split(',').map(k => k.trim()).filter(Boolean));
          const res: any = {};
          for (const [k, v] of Object.entries(obj)) {
            if (!keys.has(k)) res[k] = v;
          }
          return res;
        }
        if (operation === 'merge_objects') {
          const obj1 = resolveParam(params.object1) || {};
          const obj2 = resolveParam(params.object2) || {};
          return { ...(typeof obj1 === 'object' ? obj1 : {}), ...(typeof obj2 === 'object' ? obj2 : {}) };
        }
        if (operation === 'parse_stringify') {
          const val = resolveParam(params.value);
          const action = params.action || 'parse';
          if (action === 'parse') {
            try { return typeof val === 'string' ? JSON.parse(val) : val; } catch (e) { return val; }
          }
          if (action === 'stringify_pretty') {
            return JSON.stringify(val, null, 2);
          }
          return JSON.stringify(val);
        }
        break;
      }

      case 'array': {
        let arr = resolveParam(params.array);
        if (typeof arr === 'string' && arr.startsWith('[')) {
          try { arr = JSON.parse(arr); } catch (e) {}
        }
        if (!Array.isArray(arr)) arr = [];

        if (operation === 'pluck_field') {
          const prop = params.property;
          if (!prop) return arr;
          return arr.map(item => item && typeof item === 'object' ? item[prop] : item);
        }
        if (operation === 'filter') {
          const key = params.filterKey;
          const op = params.operator || 'equals';
          const compareVal = params.compareValue;
          return arr.filter(item => {
            const val = key && typeof item === 'object' ? item[key] : item;
            if (op === 'equals') return String(val).toLowerCase() === String(compareVal).toLowerCase();
            if (op === 'not_equals') return String(val).toLowerCase() !== String(compareVal).toLowerCase();
            if (op === 'contains') return String(val).toLowerCase().includes(String(compareVal).toLowerCase());
            if (op === 'greater_than') return Number(val) > Number(compareVal);
            if (op === 'is_truthy') return Boolean(val);
            return true;
          });
        }
        if (operation === 'sort') {
          const key = params.sortKey;
          const dir = params.direction || 'asc';
          const sorted = [...arr].sort((a, b) => {
            const valA = key && typeof a === 'object' ? a[key] : a;
            const valB = key && typeof b === 'object' ? b[key] : b;
            if (typeof valA === 'number' && typeof valB === 'number') {
              return dir === 'asc' ? valA - valB : valB - valA;
            }
            return dir === 'asc' 
              ? String(valA).localeCompare(String(valB))
              : String(valB).localeCompare(String(valA));
          });
          return sorted;
        }
        if (operation === 'slice_limit') {
          const skip = Number(params.skip) || 0;
          const limit = Number(params.limit) || 5;
          return arr.slice(skip, skip + limit);
        }
        if (operation === 'aggregate') {
          const key = params.property;
          const op = params.operation || 'sum';
          const nums = arr.map(item => {
            const v = key && typeof item === 'object' ? item[key] : item;
            return Number(v) || 0;
          });
          if (op === 'count') return arr.length;
          if (nums.length === 0) return 0;
          if (op === 'sum') return nums.reduce((a, b) => a + b, 0);
          if (op === 'average') return nums.reduce((a, b) => a + b, 0) / nums.length;
          if (op === 'min') return Math.min(...nums);
          if (op === 'max') return Math.max(...nums);
          return 0;
        }
        if (operation === 'join') {
          const sep = params.separator !== undefined ? params.separator : ', ';
          return arr.join(sep);
        }
        if (operation === 'deduplicate') {
          const key = params.uniqueKey;
          if (key) {
            const seen = new Set();
            return arr.filter(item => {
              const v = typeof item === 'object' && item ? item[key] : item;
              if (seen.has(v)) return false;
              seen.add(v);
              return true;
            });
          }
          return Array.from(new Set(arr));
        }
        break;
      }

      case 'date': {
        if (operation === 'now') {
          const d = new Date();
          const fmt = params.format || 'iso';
          if (fmt === 'unix_ms') return d.getTime();
          if (fmt === 'unix_sec') return Math.floor(d.getTime() / 1000);
          if (fmt === 'date_only') return d.toISOString().split('T')[0];
          if (fmt === 'human') return d.toLocaleString();
          return d.toISOString();
        }
        if (operation === 'format_date') {
          const raw = resolveParam(params.date) || new Date();
          const d = new Date(raw);
          if (isNaN(d.getTime())) return String(raw);
          const fmt = params.format || 'human';
          if (fmt === 'human') return d.toLocaleString();
          if (fmt === 'date_only') return d.toISOString().split('T')[0];
          if (fmt === 'time_only') return d.toTimeString().split(' ')[0];
          if (fmt === 'unix_sec') return Math.floor(d.getTime() / 1000);
          return d.toISOString();
        }
        if (operation === 'add_subtract') {
          const raw = resolveParam(params.date);
          const d = raw ? new Date(raw) : new Date();
          const amount = Number(params.amount) || 0;
          const unit = params.unit || 'days';
          if (unit === 'minutes') d.setMinutes(d.getMinutes() + amount);
          else if (unit === 'hours') d.setHours(d.getHours() + amount);
          else if (unit === 'days') d.setDate(d.getDate() + amount);
          else if (unit === 'weeks') d.setDate(d.getDate() + amount * 7);
          else if (unit === 'months') d.setMonth(d.getMonth() + amount);
          return d.toISOString();
        }
        break;
      }

      case 'math': {
        if (operation === 'calculate') {
          const expr = resolveParam(params.expression || '');
          try {
            // Clean math expression
            const sanitized = String(expr).replace(/[^0-9+\-*/().% ]/g, '');
            const fn = new Function(`return (${sanitized});`);
            return fn();
          } catch (e) {
            return expr;
          }
        }
        if (operation === 'round') {
          const num = Number(resolveParam(params.number)) || 0;
          const decimals = Number(params.decimals) || 0;
          const method = params.method || 'round';
          const factor = Math.pow(10, decimals);
          if (method === 'ceil') return Math.ceil(num * factor) / factor;
          if (method === 'floor') return Math.floor(num * factor) / factor;
          return Math.round(num * factor) / factor;
        }
        if (operation === 'random') {
          const type = params.type || 'range';
          if (type === 'uuid') {
            return 'xxxx-xxxx-4xxx-yxxx-xxxx'.replace(/[xy]/g, (c) => {
              const r = Math.random() * 16 | 0;
              const v = c === 'x' ? r : (r & 0x3 | 0x8);
              return v.toString(16);
            });
          }
          const min = Number(params.min) || 1;
          const max = Number(params.max) || 100;
          return Math.floor(Math.random() * (max - min + 1)) + min;
        }
        break;
      }

      case 'image': {
        if (operation === 'to_data_uri') {
          const b64 = String(resolveParam(params.base64) || '').replace(/^data:[^;]+;base64,/, '');
          const mime = params.mimeType || 'image/png';
          return `data:${mime};base64,${b64}`;
        }
        if (operation === 'parse_file_url') {
          const urlStr = String(resolveParam(params.url) || '');
          try {
            const u = new URL(urlStr);
            const pathname = u.pathname;
            const filename = pathname.substring(pathname.lastIndexOf('/') + 1);
            const ext = filename.includes('.') ? filename.substring(filename.lastIndexOf('.') + 1) : '';
            return {
              url: urlStr,
              filename,
              extension: ext,
              hostname: u.hostname
            };
          } catch (e) {
            return { url: urlStr };
          }
        }
        break;
      }
    }
  } catch (err: any) {
    return { error: err.message };
  }

  return null;
}

export function VisualTransformStepEditor({
  step,
  stepIndex,
  prevStepOutputs,
  onChange
}: VisualTransformStepEditorProps) {
  // Ensure default transform config
  const config: VisualTransformConfig = useMemo(() => {
    if (step.transformConfig) return step.transformConfig;
    return {
      mode: 'visual',
      category: 'text',
      operation: 'template',
      params: {
        template: '{{trigger.event}}'
      }
    };
  }, [step.transformConfig]);

  const [copiedResult, setCopiedResult] = useState(false);

  const updateConfig = (partial: Partial<VisualTransformConfig>) => {
    const updated: VisualTransformConfig = { ...config, ...partial };
    
    // Auto-generate JS code for backend / code execution fallback
    let generatedJsCode = step.code || 'return steps;';
    if (updated.mode === 'visual') {
      generatedJsCode = `// Generated visual transform for ${updated.category}:${updated.operation}\nconst transformConfig = ${JSON.stringify(updated)};\nreturn executeVisualTransform(transformConfig, { input, steps, vars, secrets, env });`;
    }

    onChange({
      transformConfig: updated,
      code: updated.mode === 'code' ? (step.code || 'return steps;') : generatedJsCode
    });
  };

  // Build context for live preview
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

  // Live computed transform result
  const liveResult = useMemo(() => {
    if (config.mode === 'code') {
      try {
        const code = step.code || 'return steps;';
        const fn = new Function('input', 'steps', 'vars', 'secrets', 'env', `
          try {
            ${code.includes('return') ? code : 'return (' + code + ')'}
          } catch(e) {
            return { error: e.message };
          }
        `);
        return fn(previewContext.trigger, previewContext.steps, {}, {}, {});
      } catch (err: any) {
        return { error: err.message };
      }
    } else {
      return executeVisualTransform(config, previewContext);
    }
  }, [config, step.code, previewContext]);

  const currentCategoryOps = TRANSFORM_OPERATIONS[config.category] || [];
  const currentOp = currentCategoryOps.find(o => o.id === config.operation) || currentCategoryOps[0];

  const handleSelectCategory = (cat: TransformCategory) => {
    const ops = TRANSFORM_OPERATIONS[cat] || [];
    const firstOp = ops[0];
    const defaultParams: Record<string, any> = {};
    if (firstOp) {
      for (const p of firstOp.paramsSchema) {
        if (p.defaultValue !== undefined) defaultParams[p.name] = p.defaultValue;
      }
    }
    updateConfig({
      category: cat,
      operation: firstOp?.id || '',
      params: defaultParams
    });
  };

  const handleSelectOperation = (opId: string) => {
    const op = currentCategoryOps.find(o => o.id === opId);
    const defaultParams: Record<string, any> = {};
    if (op) {
      for (const p of op.paramsSchema) {
        if (p.defaultValue !== undefined) defaultParams[p.name] = p.defaultValue;
      }
    }
    updateConfig({
      operation: opId,
      params: defaultParams
    });
  };

  const handleParamChange = (paramName: string, value: any) => {
    updateConfig({
      params: {
        ...(config.params || {}),
        [paramName]: value
      }
    });
  };

  const handleCopyResult = () => {
    navigator.clipboard.writeText(typeof liveResult === 'object' ? JSON.stringify(liveResult, null, 2) : String(liveResult));
    setCopiedResult(true);
    setTimeout(() => setCopiedResult(false), 2000);
  };

  const CATEGORY_TABS: { id: TransformCategory; label: string; icon: any }[] = [
    { id: 'text', label: 'Text', icon: FileText },
    { id: 'json', label: 'JSON & Object', icon: Database },
    { id: 'array', label: 'List & Array', icon: ListFilter },
    { id: 'date', label: 'Date & Time', icon: Calendar },
    { id: 'math', label: 'Math & Calc', icon: Calculator },
    { id: 'image', label: 'Image & File', icon: ImageIcon }
  ];

  return (
    <div className="space-y-4">
      {/* Header Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-gradient-to-r from-cyan-50 to-indigo-50/50 border border-cyan-200/80 rounded-2xl">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-600 text-white flex items-center justify-center shadow-xs font-bold">
            <Wrench className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-cyan-950 flex items-center gap-1.5">
              Data Transform & Core Helpers
              <span className="text-[10px] font-mono bg-cyan-200/70 text-cyan-900 px-1.5 py-0.5 rounded font-bold">n8n Style</span>
            </h4>
            <p className="text-[11px] text-cyan-800/80">Transform, filter, format, map, and manipulate data with visual no-code helpers or custom code.</p>
          </div>
        </div>

        {/* Visual vs Code Tab Switcher */}
        <div className="flex items-center gap-1 bg-white/80 p-1 rounded-xl border border-cyan-200 shadow-xs">
          <button
            type="button"
            onClick={() => updateConfig({ mode: 'visual' })}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              config.mode === 'visual'
                ? 'bg-cyan-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Visual Helpers
          </button>
          <button
            type="button"
            onClick={() => updateConfig({ mode: 'code' })}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              config.mode === 'code'
                ? 'bg-cyan-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            Custom JavaScript
          </button>
        </div>
      </div>

      {config.mode === 'visual' && (
        <div className="space-y-4 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          {/* Category Tabs */}
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">Helper Category</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              {CATEGORY_TABS.map(tab => {
                const Icon = tab.icon;
                const isSelected = config.category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectCategory(tab.id)}
                    className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-50 border-cyan-500 text-cyan-900 ring-2 ring-cyan-500/20 font-bold shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:border-slate-300'
                    }`}
                  >
                    <Icon className={`w-4 h-4 mb-1 ${isSelected ? 'text-cyan-600' : 'text-slate-500'}`} />
                    <span className="text-xs">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Operation Selector */}
          <div>
            <label className="text-slate-800 font-bold text-xs block mb-1">
              Select Operation:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {currentCategoryOps.map(op => {
                const isSelected = config.operation === op.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => handleSelectOperation(op.id)}
                    className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/70 border-indigo-500 text-indigo-950 ring-2 ring-indigo-500/20 font-bold'
                        : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">{op.name}</div>
                    <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 font-normal leading-tight">
                      {op.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Operation Form Inputs */}
          {currentOp && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="text-xs font-bold text-slate-800 border-b border-slate-200 pb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-600" />
                <span>Configure {currentOp.name}:</span>
              </div>

              <div className="space-y-3">
                {currentOp.paramsSchema.map(param => {
                  const val = config.params?.[param.name] ?? param.defaultValue ?? '';

                  return (
                    <div key={param.name}>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">{param.label}</label>
                        {param.description && (
                          <span className="text-[11px] text-slate-400">{param.description}</span>
                        )}
                      </div>

                      {param.type === 'textarea' ? (
                        <DroppableTextarea
                          value={val}
                          onValueChange={(newVal) => handleParamChange(param.name, newVal)}
                          placeholder={param.placeholder}
                          rows={3}
                          className="w-full bg-white border border-slate-300 rounded-lg p-2.5 font-mono text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                        />
                      ) : param.type === 'select' ? (
                        <select
                          value={val}
                          onChange={(e) => handleParamChange(param.name, e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer"
                        >
                          {(param.options || []).map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      ) : param.type === 'boolean' ? (
                        <label className="flex items-center gap-2 text-xs text-slate-800 font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) => handleParamChange(param.name, e.target.checked)}
                            className="rounded text-cyan-600 focus:ring-cyan-500"
                          />
                          <span>{param.label}</span>
                        </label>
                      ) : (
                        <DroppableInput
                          type={param.type === 'number' ? 'number' : 'text'}
                          value={val}
                          onValueChange={(newVal) => handleParamChange(param.name, param.type === 'number' ? Number(newVal) : newVal)}
                          placeholder={param.placeholder}
                          className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* CUSTOM CODE MODE */}
      {config.mode === 'code' && (
        <div className="space-y-2 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-1">
            <label className="text-slate-800 font-bold text-xs">JavaScript Expression / Function Body:</label>
            <span className="text-[11px] text-slate-500">
              Available: <code className="text-cyan-700 font-bold">input</code>, <code className="text-indigo-700 font-bold">steps</code>, <code className="text-emerald-700 font-bold">vars</code>
            </span>
          </div>
          <DroppableTextarea
            value={step.code || ''}
            onValueChange={(val) => onChange({ code: val })}
            placeholder="// Return transformed object, array, or string:\nreturn steps.step_1.output.items.map(item => ({\n  id: item.id,\n  title: item.title.toUpperCase(),\n  active: true\n}));"
            rows={6}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 font-mono text-xs text-emerald-300 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
            spellCheck={false}
          />
        </div>
      )}

      {/* Real-time Live Result Preview Box */}
      <div className="p-3 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 space-y-2 shadow-inner">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="flex items-center gap-1.5 text-cyan-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Live Evaluated Transform Output Preview:</span>
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
              Type: {Array.isArray(liveResult) ? `Array (${liveResult.length})` : typeof liveResult}
            </span>
            <button
              type="button"
              onClick={handleCopyResult}
              className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-all cursor-pointer"
              title="Copy Output"
            >
              {copiedResult ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <pre className="text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-36 bg-slate-950/80 p-2.5 rounded-lg border border-slate-800">
          {liveResult !== undefined ? JSON.stringify(liveResult, null, 2) : 'undefined'}
        </pre>
      </div>
    </div>
  );
}
