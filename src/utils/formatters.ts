import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatCompactCurrency(amount: number): string {
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`;
  }
  if (amount >= 1000) {
    return `₹${(amount / 1000).toFixed(1)}K`;
  }
  return `₹${amount.toFixed(0)}`;
}

export function formatPercentage(value: number): string {
  return `${Number(value).toFixed(value % 1 === 0 ? 1 : 2).replace(/\.?0+$/, (m) => (m === '.00' ? '.0' : ''))}%`;
}

export function formatPercentClean(value: number): string {
  // 1.5 -> "1.5%", 2 -> "2%", 1.75 -> "1.75%"
  const rounded = Math.round(value * 100) / 100;
  return `${rounded}%`;
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function calculateCharge(amount: number, percentage: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(percentage)) return 0;
  return Math.round(((amount * percentage) / 100) * 100) / 100;
}

export function maskCardLastFour(lastFour: string): string {
  const clean = lastFour.replace(/\D/g, '').slice(-4).padStart(4, '0');
  return `•••• •••• •••• ${clean}`;
}

export function maskAccountLastFour(lastFour: string): string {
  const clean = lastFour.replace(/\D/g, '').slice(-4).padStart(4, '0');
  return `XXXXXXXX${clean}`;
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function currentTimeHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
