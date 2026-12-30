import { cn, formatPercentClean } from '../utils/formatters';

interface ChargePercentageDisplayProps {
  percentage: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  label?: string;
  className?: string;
}

export function ChargePercentageDisplay({
  percentage,
  size = 'md',
  label,
  className,
}: ChargePercentageDisplayProps) {
  return (
    <div className={cn('inline-flex flex-col', className)}>
      {label && (
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-0.5">
          {label}
        </span>
      )}
      <span
        className={cn(
          'tabular-nums font-bold tracking-tight text-brand-700',
          size === 'sm' && 'text-sm font-semibold',
          size === 'md' && 'text-lg',
          size === 'lg' && 'text-3xl leading-none',
          size === 'xl' && 'text-5xl leading-none'
        )}
      >
        {formatPercentClean(percentage)}
      </span>
    </div>
  );
}
