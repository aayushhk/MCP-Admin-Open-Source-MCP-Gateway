import React, { useState, useRef, useEffect } from 'react';
import { useDynamicVariables } from '../../contexts/DynamicVariablesContext';

interface Props extends React.InputHTMLAttributes<HTMLInputElement> {
  value: string;
  onChange: (e: any) => void;
  wrapperClassName?: string;
  className?: string;
  placeholder?: string;
}

export function DynamicVariableInput({ value, onChange, wrapperClassName = '', className = '', ...props }: Props) {
  const { variables } = useDynamicVariables();
  const [showDropdown, setShowDropdown] = useState(false);
  const [filter, setFilter] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const filteredVars = variables.filter(v => v.key.toLowerCase().includes(filter.toLowerCase()));

  // Reset active index when filter or suggestions change
  useEffect(() => {
    setActiveIndex(0);
  }, [filter, filteredVars.length]);

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    onChange(e);

    const cursorPosition = e.target.selectionStart || 0;
    const textBeforeCursor = val.slice(0, cursorPosition);
    const match = textBeforeCursor.match(/\{\{([a-zA-Z0-9_-]*)$/);

    if (match) {
      setFilter(match[1]);
      setShowDropdown(true);
    } else {
      setShowDropdown(false);
    }

    setTimeout(() => {
      if (overlayRef.current && inputRef.current) {
        overlayRef.current.scrollLeft = inputRef.current.scrollLeft;
      }
    }, 0);
  };

  const handleSelect = (key: string) => {
    if (!inputRef.current) return;
    const val = inputRef.current.value;
    const cursorPosition = inputRef.current.selectionStart || 0;
    const textBeforeCursor = val.slice(0, cursorPosition);
    const textAfterCursor = val.slice(cursorPosition);
    const match = textBeforeCursor.match(/\{\{([a-zA-Z0-9_-]*)$/);
    if (match) {
      const startIdx = match.index!;
      const newValue = val.slice(0, startIdx) + '{{' + key + '}}' + textAfterCursor;
      
      const newEvent = {
        target: { value: newValue }
      };
      onChange(newEvent as any);
      setShowDropdown(false);
      
      setTimeout(() => {
        if (inputRef.current) {
          const newPos = startIdx + key.length + 4;
          inputRef.current.setSelectionRange(newPos, newPos);
          inputRef.current.focus();
          if (overlayRef.current) {
            overlayRef.current.scrollLeft = inputRef.current.scrollLeft;
          }
        }
      }, 0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showDropdown && filteredVars.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex(prev => (prev + 1) % filteredVars.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex(prev => (prev - 1 + filteredVars.length) % filteredVars.length);
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        handleSelect(filteredVars[activeIndex].key);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setShowDropdown(false);
      }
    }
  };

  const highlightText = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(\{\{[a-zA-Z0-9_.-]+\}\})/g);
    return parts.map((part, i) => {
      if (part.startsWith('{{') && part.endsWith('}}')) {
        const innerKey = part.slice(2, -2);
        const isDynamic = variables.some(v => v.key === innerKey);
        return <span key={i} className={isDynamic ? "text-emerald-600 bg-emerald-50 rounded-sm font-medium px-0" : "text-slate-400"}>{part}</span>;
      }
      return <span key={i} className="text-slate-700">{part}</span>;
    });
  };

  const handleScroll = (e: React.UIEvent<HTMLInputElement>) => {
    if (overlayRef.current) {
      overlayRef.current.scrollLeft = e.currentTarget.scrollLeft;
    }
  };

  return (
    <div className={`relative flex items-center ${wrapperClassName}`}>
      {/* Background/Border container */}
      <div className={`absolute inset-0 pointer-events-none ${className}`} />
      
      {/* Overlay text */}
      <div 
        ref={overlayRef}
        className="absolute inset-x-4 inset-y-2 pointer-events-none flex items-center overflow-hidden whitespace-pre bg-transparent text-sm font-mono"
        style={{ 
          color: 'transparent',
          zIndex: 5
        }}
      >
        {value ? highlightText(value) : <span className="text-slate-400">{props.placeholder}</span>}
      </div>

      {/* Real Input */}
      <input
        ref={inputRef}
        value={value}
        onChange={handleInput}
        onKeyDown={handleKeyDown}
        onScroll={handleScroll}
        onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
        placeholder={props.placeholder}
        className="relative z-10 w-full bg-transparent px-4 py-2 text-sm font-mono focus:outline-none"
        style={{ color: 'transparent', caretColor: 'black' }}
        {...props}
      />
      {showDropdown && filteredVars.length > 0 && (
        <div className="absolute z-50 top-full left-0 mt-1 bg-white border border-slate-200 shadow-lg rounded-md w-full max-h-48 overflow-y-auto">
          {filteredVars.map((v, idx) => (
            <button
              key={v.id}
              className={`w-full text-left px-3 py-2 text-sm border-b border-slate-50 last:border-0 ${idx === activeIndex ? 'bg-slate-100 font-medium' : 'hover:bg-slate-50'}`}
              onClick={() => handleSelect(v.key)}
              onMouseDown={(e) => e.preventDefault()}
            >
              <span className="font-medium text-slate-700">{v.key}</span>
              <span className="text-slate-400 ml-2 text-xs">{v.type}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
