import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, parseISO, isValid, differenceInCalendarDays } from 'date-fns';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(amount: number, currency = 'INR', symbol = '₹'): string {
  const rounded = roundCurrency(amount);
  const absFormatted = Math.abs(rounded).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return rounded < 0 ? `-${symbol}${absFormatted}` : `${symbol}${absFormatted}`;
}

export function formatNumber(value: number, decimals = 0): string {
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDate(dateStr?: string | null, pattern = 'dd MMM yyyy'): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, pattern);
}

export function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, 'dd MMM yyyy, hh:mm a');
}

export function daysUntil(dateStr?: string | null, referenceDate = new Date()): number | null {
  if (!dateStr) return null;
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return null;
  return differenceInCalendarDays(parsed, referenceDate);
}

export function isExpired(dateStr?: string | null, referenceDate = new Date()): boolean {
  const days = daysUntil(dateStr, referenceDate);
  return days !== null && days < 0;
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export function generateRef(prefix: string, seq: number, pad = 4): string {
  return `${prefix}-${String(seq).padStart(pad, '0')}`;
}

export function todayIsoDate(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function nowIso(): string {
  return new Date().toISOString();
}
