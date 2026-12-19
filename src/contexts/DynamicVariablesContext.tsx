import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';

export type DynamicVariableType = 'string' | 'number' | 'boolean' | 'enum' | 'int' | 'bool';

export interface DynamicVariable {
  id: string;
  key: string;
  value: string;
  type: DynamicVariableType;
  description?: string;
  options?: string[];
}

interface DynamicVariablesContextType {
  variables: DynamicVariable[];
  addVariable: () => void;
  updateVariable: (id: string, updates: Partial<DynamicVariable>) => void;
  removeVariable: (id: string) => void;
  replaceVariables: (text: string) => string;
  upsertVariable: (key: string, value: string, isFromScan?: boolean, description?: string, type?: DynamicVariableType, options?: string[]) => void;
  clearVariables: () => void;
  scanAutomationsVariables: () => Promise<void>;
}

const DynamicVariablesContext = createContext<DynamicVariablesContextType | undefined>(undefined);

export function DynamicVariablesProvider({ children }: { children: React.ReactNode }) {
  const [variables, setVariables] = useState<DynamicVariable[]>([]);
  const [loading, setLoading] = useState(true);
  const pendingUpsertsRef = useRef<Set<string>>(new Set());
  const debouncePutTimersRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  const fetchVariables = async () => {
    const token = localStorage.getItem('githubToken') || localStorage.getItem('token') || '';
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/dynamic-variables', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        const safeData = Array.isArray(data) ? data.filter((v: any) => 
          v && v.key && 
          !v.key.startsWith('_') && 
          !v.key.startsWith('_ap_') && 
          !v.key.toLowerCase().includes('lastpoll') &&
          !v.key.toLowerCase().includes('poll')
        ) : [];
        setVariables(safeData);
      }
    } catch (err) {
      console.warn('Could not fetch dynamic variables:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVariables();
  }, []);

  const addVariable = useCallback(async () => {
    let index = variables.length + 1;
    while (variables.some(v => v.key.toLowerCase() === `var_${index}`)) {
      index++;
    }
    const newVar = {
      key: `var_${index}`,
      value: '',
      type: 'string' as const,
      description: '',
      options: []
    };
    try {
      const res = await fetch('/api/dynamic-variables', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
           'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` 
        },
        body: JSON.stringify(newVar)
      });
      if (res.ok) {
        const { id } = await res.json();
        setVariables(prev => [...prev, { ...newVar, id }]);
      } else {
        console.error('Failed to add variable, status:', res.status);
      }
    } catch (err) {
      console.error('Failed to add variable:', err);
    }
  }, [variables]);

  const updateVariable = useCallback(async (id: string, updates: Partial<DynamicVariable>) => {
    // Update local state immediately for UI responsiveness
    setVariables(prev => prev.map(v => v.id === id ? { ...v, ...updates } : v));

    // Debounce network PUT to avoid per-character network spam
    const existingTimer = debouncePutTimersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const timer = setTimeout(async () => {
      debouncePutTimersRef.current.delete(id);
      setVariables(currentVars => {
        const variable = currentVars.find(v => v.id === id);
        if (variable) {
          fetch(`/api/dynamic-variables/${id}`, {
            method: 'PUT',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` 
            },
            body: JSON.stringify({
              key: variable.key,
              value: variable.value,
              type: variable.type,
              description: variable.description ?? '',
              options: variable.options || []
            })
          }).catch(err => console.error('Failed to update variable:', err));
        }
        return currentVars;
      });
    }, 400);

    debouncePutTimersRef.current.set(id, timer);
  }, []);

  const removeVariable = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/dynamic-variables/${id}`, {
        method: 'DELETE',
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      if (res.ok) {
        setVariables(prev => prev.filter(v => v.id !== id));
      } else {
        console.error('Failed to remove variable, status:', res.status);
      }
    } catch (err) {
      console.error('Failed to remove variable:', err);
    }
  }, []);

  const replaceVariables = useCallback((text: string) => {
    if (!text || typeof text !== 'string') return text;
    let replaced = text;
    variables.forEach(v => {
      if (!v.key) return;
      // Replaces strictly {{key}} and {{ key }} with value
      const escapedKey = v.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\{\\{\\s*${escapedKey}\\s*\\}\\}`, 'g');
      replaced = replaced.replace(regex, v.value);
    });
    return replaced;
  }, [variables]);

  const upsertVariable = useCallback(async (key: string, value: string, isFromScan = false, description?: string, type?: DynamicVariableType, options?: string[]) => {
    if (!key) return;
    const cleanKey = key.trim().replace(/^\{\{\s*|\s*\}\}$/g, '').trim();
    if (
      !cleanKey || 
      cleanKey.length < 2 || 
      cleanKey.toLowerCase() === 'id' || 
      cleanKey.startsWith('_') || 
      cleanKey.startsWith('_ap_') || 
      cleanKey.toLowerCase().includes('lastpoll') ||
      cleanKey.toLowerCase().includes('poll')
    ) {
      return;
    }
    const keyLower = cleanKey.toLowerCase();
    
    const existing = variables.find(v => v.key.toLowerCase() === keyLower);
    if (existing) {
      const valueMatches = existing.value === value;
      const descMatches = description === undefined || (existing.description || '') === (description || '');
      const typeMatches = type === undefined || existing.type === type;
      const optionsMatches = options === undefined || JSON.stringify(existing.options || []) === JSON.stringify(options || []);
      if (valueMatches && descMatches && typeMatches && optionsMatches) return; // No change
      if (isFromScan && !value && existing.value) {
         const updates: Partial<DynamicVariable> = {};
         if (description && existing.description !== description) updates.description = description;
         if (type && existing.type !== type) updates.type = type;
         if (options && JSON.stringify(existing.options || []) !== JSON.stringify(options)) updates.options = options;
         if (Object.keys(updates).length > 0) {
           await updateVariable(existing.id, updates);
         }
         return; // don't overwrite with empty string during auto-scan
      }
      const updates: Partial<DynamicVariable> = { value };
      if (description !== undefined) updates.description = description;
      if (type !== undefined) updates.type = type;
      if (options !== undefined) updates.options = options;
      await updateVariable(existing.id, updates);
    } else {
      // Prevent concurrent/duplicate inserts for the same key
      if (pendingUpsertsRef.current.has(keyLower)) {
        return;
      }
      pendingUpsertsRef.current.add(keyLower);

      let inferredType: DynamicVariableType = type || 'string';
      if (!type) {
        if (options && options.length > 0) {
          inferredType = 'enum';
        } else if (value.trim() !== '' && !isNaN(Number(value))) {
          inferredType = 'number';
        } else if (value.toLowerCase() === 'true' || value.toLowerCase() === 'false') {
          inferredType = 'boolean';
        }
      }

      const newVar = {
        key: cleanKey,
        value,
        type: inferredType,
        description: description || '',
        options: options || []
      };
      try {
        const res = await fetch('/api/dynamic-variables', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
             'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` 
          },
          body: JSON.stringify(newVar)
        });
        if (res.ok) {
          const { id } = await res.json();
          setVariables(prev => {
            if (prev.some(v => v.key.toLowerCase() === keyLower)) {
              return prev;
            }
            return [...prev, { ...newVar, id }];
          });
        }
      } catch (err) {
        console.error('Failed to upsert variable:', err);
      } finally {
        pendingUpsertsRef.current.delete(keyLower);
      }
    }
  }, [variables, updateVariable]);

  const clearVariables = useCallback(async () => {
    try {
      const res = await fetch('/api/dynamic-variables', {
        method: 'DELETE',
        headers: {  'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}` }
      });
      if (res.ok) {
        setVariables([]);
      }
    } catch (err) {
      console.error('Failed to clear variables:', err);
    }
  }, []);

  const scanAutomationsVariables = useCallback(async () => {
    try {
      const res = await fetch('/api/dynamic-variables/scan-automations', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('githubToken') || localStorage.getItem('token') || ''}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setVariables(data);
        }
      }
    } catch (err) {
      console.error('Failed to scan automation variables:', err);
    }
  }, []);

  return (
    <DynamicVariablesContext.Provider value={{ variables, addVariable, updateVariable, removeVariable, replaceVariables, upsertVariable, clearVariables, scanAutomationsVariables }}>
      {children}
    </DynamicVariablesContext.Provider>
  );
}

export function useDynamicVariables() {
  const context = useContext(DynamicVariablesContext);
  if (!context) {
    throw new Error('useDynamicVariables must be used within a DynamicVariablesProvider');
  }
  return context;
}
