import React from 'react';

interface MetricCardProps {
  label: string;
  value: string | number;
  icon: React.ElementType;
  iconColor?: 'brand' | 'success' | 'warning' | 'error' | 'neutral';
  subtext?: string;
}

export function MetricCard({ 
  label, 
  value, 
  icon: Icon, 
  iconColor = 'brand', 
  subtext 
}: MetricCardProps) {
  let iconBg = 'bg-indigo-50 text-indigo-600 border-indigo-100/80';
  if (iconColor === 'success') iconBg = 'bg-emerald-50 text-emerald-600 border-emerald-100/80';
  if (iconColor === 'warning') iconBg = 'bg-amber-50 text-amber-600 border-amber-100/80';
  if (iconColor === 'error') iconBg = 'bg-rose-50 text-rose-600 border-rose-100/80';
  if (iconColor === 'neutral') iconBg = 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-3.5 hover:border-slate-300 transition-colors">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border ${iconBg}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0 flex-1">
        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block truncate">
          {label}
        </span>
        <div className="text-xl font-bold text-slate-900 leading-tight mt-0.5">
          {value}
        </div>
        {subtext && (
          <div className="text-xs text-slate-500 mt-0.5 truncate">
            {subtext}
          </div>
        )}
      </div>
    </div>
  );
}
