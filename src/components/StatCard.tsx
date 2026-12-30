import type { LucideIcon } from 'lucide-react';
import { cn } from '../utils/formatters';

interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  tone?: 'brand' | 'emerald' | 'amber' | 'red' | 'slate';
  onClick?: () => void;
}

const TONE_CLASSES = {
  brand: 'bg-brand-50 text-brand-600 border-brand-100',
  emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  amber: 'bg-amber-50 text-amber-600 border-amber-100',
  red: 'bg-red-50 text-red-600 border-red-100',
  slate: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function StatCard({ label, value, subtext, icon: Icon, tone = 'brand', onClick }: StatCardProps) {
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'ft-card p-4 text-left transition-all w-full',
        onClick && 'hover:border-brand-300 hover:shadow-sm cursor-pointer'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
          {subtext && <p className="mt-1 text-xs text-slate-500 truncate">{subtext}</p>}
        </div>
        <div className={cn('rounded-lg border p-2.5 shrink-0', TONE_CLASSES[tone])}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </Wrapper>
  );
}
