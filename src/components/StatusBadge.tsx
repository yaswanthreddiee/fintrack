import { cn } from '../utils/formatters';

type Variant = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'purple';

const VARIANT_CLASSES: Record<Variant, string> = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  info: 'bg-brand-50 text-brand-700 border-brand-200',
  neutral: 'bg-slate-100 text-slate-600 border-slate-200',
  purple: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};

const DOT_CLASSES: Record<Variant, string> = {
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-red-500',
  info: 'bg-brand-500',
  neutral: 'bg-slate-400',
  purple: 'bg-indigo-500',
};

export function mapStatusVariant(status: string): Variant {
  switch (status) {
    case 'Active':
    case 'ACTIVE':
    case 'APPROVED':
    case 'COMPLETED':
    case 'Verified':
    case 'Paid':
      return 'success';
    case 'Pending':
    case 'Pending Approval':
    case 'PENDING_APPROVAL':
    case 'Partially Paid':
    case 'Recorded':
      return 'warning';
    case 'Rejected':
    case 'REJECTED':
    case 'Overdue':
    case 'Blocked':
    case 'Disputed':
    case 'Suspended':
      return 'danger';
    case 'Expired':
    case 'EXPIRED':
    case 'Cancelled':
    case 'Inactive':
    case 'INACTIVE':
    case 'Closed':
    case 'Not Submitted':
    case 'Waived':
      return 'neutral';
    case 'Super Admin':
    case 'Admin':
      return 'purple';
    default:
      return 'info';
  }
}

interface StatusBadgeProps {
  status: string;
  variant?: Variant;
  showDot?: boolean;
  className?: string;
}

export function StatusBadge({ status, variant, showDot = true, className }: StatusBadgeProps) {
  const v = variant ?? mapStatusVariant(status);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        VARIANT_CLASSES[v],
        className
      )}
    >
      {showDot && <span className={cn('h-1.5 w-1.5 rounded-full', DOT_CLASSES[v])} />}
      {status}
    </span>
  );
}
