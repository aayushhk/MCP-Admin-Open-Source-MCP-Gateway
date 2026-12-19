import React, { useState } from 'react';
import { Plus, X, Tag } from 'lucide-react';

interface EnumOptionsEditorProps {
  options: string[];
  onChange: (options: string[]) => void;
  disabled?: boolean;
  placeholder?: string;
  theme?: 'light' | 'dark';
}

export function EnumOptionsEditor({
  options = [],
  onChange,
  disabled = false,
  placeholder = 'Type an option and press Enter or comma...',
  theme = 'light'
}: EnumOptionsEditorProps) {
  const [inputVal, setInputVal] = useState('');

  const addOptionFromText = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    
    // Support multiple comma-separated items if pasted or typed
    const newItems = trimmed
      .split(',')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !options.includes(s));

    if (newItems.length > 0) {
      onChange([...options, ...newItems]);
    }
    setInputVal('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addOptionFromText(inputVal);
    } else if (e.key === ',') {
      e.preventDefault();
      addOptionFromText(inputVal);
    } else if (e.key === 'Backspace' && inputVal === '' && options.length > 0) {
      e.preventDefault();
      // Remove last option
      onChange(options.slice(0, -1));
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val.includes(',')) {
      addOptionFromText(val);
    } else {
      setInputVal(val);
    }
  };

  const removeOption = (indexToRemove: number) => {
    onChange(options.filter((_, idx) => idx !== indexToRemove));
  };

  const isDark = theme === 'dark';

  return (
    <div className="space-y-2">
      {/* Input row with explicit Add button */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            disabled={disabled}
            value={inputVal}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className={`w-full rounded-lg px-3 py-2 text-xs font-mono placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs ${
              isDark 
                ? 'bg-[#0A0C12] border border-zinc-700/80 text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500' 
                : 'bg-white border border-slate-300 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500'
            }`}
          />
        </div>
        <button
          type="button"
          disabled={disabled || !inputVal.trim()}
          onClick={() => addOptionFromText(inputVal)}
          className={`px-3 py-2 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer ${
            isDark
              ? 'bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-600 disabled:cursor-not-allowed'
              : 'bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Option</span>
        </button>
      </div>

      {/* Chips / Pills Display */}
      {options && options.length > 0 ? (
        <div className={`flex flex-wrap gap-1.5 pt-1 max-h-36 overflow-y-auto p-1.5 rounded-lg border ${
          isDark 
            ? 'bg-[#0D0F18] border-zinc-800' 
            : 'bg-slate-50/80 border-slate-200/80'
        }`}>
          {options.map((opt, idx) => (
            <span
              key={`${opt}-${idx}`}
              className={`group inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-mono shadow-2xs transition-colors max-w-full border ${
                isDark
                  ? 'bg-[#181B26] text-indigo-200 border-indigo-500/30 hover:border-indigo-400/50'
                  : 'bg-white text-indigo-900 border-indigo-200/90 hover:border-indigo-300'
              }`}
              title={opt}
            >
              <Tag className={`w-3 h-3 shrink-0 ${isDark ? 'text-indigo-400' : 'text-indigo-500'}`} />
              <span className="truncate max-w-[280px] break-all">{opt}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => removeOption(idx)}
                  className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ml-0.5 ${
                    isDark
                      ? 'text-zinc-400 hover:text-rose-400 hover:bg-rose-950/40'
                      : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                  }`}
                  title="Remove option"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      ) : (
        <p className={`text-[11px] rounded px-2.5 py-1.5 font-medium border ${
          isDark
            ? 'text-amber-300 bg-amber-950/20 border-amber-500/30'
            : 'text-amber-600 bg-amber-50/70 border-amber-200/60'
        }`}>
          No choices added yet. Type an option above and press Enter, comma, or "Add Option" to define choices for the LLM.
        </p>
      )}
    </div>
  );
}
