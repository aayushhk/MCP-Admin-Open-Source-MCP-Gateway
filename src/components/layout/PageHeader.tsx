import React from 'react';
import { ChevronRight } from 'lucide-react';

interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface PageHeaderProps {
  title: string;
  description?: string;
  badge?: string | number;
  badgeVariant?: 'brand' | 'success' | 'warning' | 'neutral' | 'error';
  icon?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  children?: React.ReactNode;
}

export function PageHeader({ 
  title, 
  description, 
  badge, 
  badgeVariant = 'brand',
  icon,
  breadcrumbs,
  actions, 
  children 
}: PageHeaderProps) {
  let badgeClasses = 'bg-indigo-50 text-indigo-700 border-indigo-200/80';
  if (badgeVariant === 'success') {
    badgeClasses = 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
  } else if (badgeVariant === 'warning') {
    badgeClasses = 'bg-amber-50 text-amber-800 border-amber-200/80';
  } else if (badgeVariant === 'error') {
    badgeClasses = 'bg-rose-50 text-rose-700 border-rose-200/80';
  } else if (badgeVariant === 'neutral') {
    badgeClasses = 'bg-slate-100 text-slate-700 border-slate-200';
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200/80 mb-6">
      <div className="min-w-0 flex-1">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav className="flex items-center gap-1.5 text-xs text-slate-500 mb-2 font-medium">
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                {crumb.onClick ? (
                  <button 
                    type="button"
                    onClick={crumb.onClick}
                    className="hover:text-indigo-600 transition-colors cursor-pointer"
                  >
                    {crumb.label}
                  </button>
                ) : (
                  <span className={idx === breadcrumbs.length - 1 ? 'text-slate-900 font-semibold' : ''}>
                    {crumb.label}
                  </span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-3 flex-wrap">
          {icon && (
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0 shadow-2xs">
              {icon}
            </div>
          )}
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 leading-tight">
              {title}
            </h1>
            {badge !== undefined && (
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-md border font-mono tabular-nums ${badgeClasses}`}>
                {badge}
              </span>
            )}
          </div>
        </div>
        {description && (
          <p className="text-sm text-slate-600 mt-1.5 max-w-3xl leading-relaxed">
            {description}
          </p>
        )}
        {children}
      </div>
      {actions && (
        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

