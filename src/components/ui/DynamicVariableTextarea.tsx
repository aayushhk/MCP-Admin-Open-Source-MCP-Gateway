import React, { useState, useRef, useEffect } from 'react';
import { useDynamicVariables } from '../../contexts/DynamicVariablesContext';

interface Props extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  value: string;
  onChange: (e: any) => void;
  wrapperClassName?: string;
  highlightClassName?: string;
  className?: string;
  placeholder?: string;
  spellCheck?: boolean;
}

export function DynamicVariableTextarea({ value, onChange, wrapperClassName = '', className = '', highlightClassName = '', ...props }: Props) {
  const { variables } = useDynamicVariables();
  const [showDropdown, setShowDropdown] = useState(false);
  const [filter, setFilter] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0 });
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const filteredVars = variables.filter(v => v.key.toLowerCase().includes(filter.toLowerCase()));

  // Reset active index when filter or suggestions change
  useEffect(() => {
    setActiveIndex(0);
  }, [filter, filteredVars.length]);

  const getCaretCoordinates = () => {
    // A simple approximation for dropdown positioning
    return { top: 20, left: 0 };
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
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
      if (overlayRef.current && textareaRef.current) {
        overlayRef.current.scrollTop = textareaRef.current.scrollTop;
        overlayRef.current.scrollLeft = textareaRef.current.scrollLeft;
      }
    }, 0);
  };

  const handleSelect = (key: string) => {
    if (!textareaRef.current) return;
    const val = textareaRef.current.value;
    const cursorPosition = textareaRef.current.selectionStart || 0;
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
        if (textareaRef.current) {
          const newPos = startIdx + key.length + 4;
          textareaRef.current.setSelectionRange(newPos, newPos);
          textareaRef.current.focus();
          if (overlayRef.current) {
            overlayRef.current.scrollTop = textareaRef.current.scrollTop;
            overlayRef.current.scrollLeft = textareaRef.current.scrollLeft;
          }
        }
      }, 0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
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
        return <span key={i} className={isDynamic ? "text-emerald-400 bg-emerald-500/20 px-0 rounded font-medium" : "text-slate-500"}>{part}</span>;
      }
      return <span key={i} className={highlightClassName || "text-slate-300"}>{part}</span>;
    });
  };

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (overlayRef.current) {
      overlayRef.current.scrollTop = e.currentTarget.scrollTop;
      overlayRef.current.scrollLeft = e.currentTarget.scrollLeft;
    }
  };

  return (
    <div className={`relative ${wrapperClassName}`}>
      {/* Background/Border container */}
      <div className={`absolute inset-0 pointer-events-none ${className}`} />

      {/* Overlay text */}
      <div 
        ref={overlayRef}
        className="absolute inset-0 pointer-events-none overflow-hidden whitespace-pre-wrap break-words bg-transparent p-4 text-sm font-mono"
        style={{ 
          color: 'transparent',
          zIndex: 5
        }}
      >
        {value ? highlightText(value) : <span className={highlightClassName || "text-slate-500"}>{props.placeholder}</span>}
      </div>

      {/* Real Textarea */}
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleInput}
        onKeyDown={handleKeyDown}
        onScroll={handleScroll}
        onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
        className="relative z-10 w-full h-full bg-transparent p-4 text-sm font-mono resize-none focus:outline-none"
        style={{ color: 'transparent', caretColor: highlightClassName ? 'white' : 'black' }}
        {...props}
      />
      {showDropdown && filteredVars.length > 0 && (
        <div 
          className="absolute z-50 bg-white border border-slate-200 shadow-lg rounded-md w-64 max-h-48 overflow-y-auto"
          style={{ top: '100%', left: 0, marginTop: '4px' }}
        >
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
