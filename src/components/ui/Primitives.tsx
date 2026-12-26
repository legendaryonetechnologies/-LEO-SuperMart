import React, { useState } from 'react';
import { X, AlertTriangle, CheckCircle2, Info, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSuperMartStore } from '@/store/useSuperMartStore';

export function BrandLogo({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      {!imgError ? (
        <div
          className={cn(
            'shrink-0 rounded-lg overflow-hidden flex items-center justify-center bg-white border border-black/10',
            compact ? 'w-8 h-8 p-0.5' : 'w-9 h-9 p-1'
          )}
        >
          <img
            src="/logo.png"
            alt="Legendary One"
            className="w-full h-full object-contain"
            onError={() => setImgError(true)}
          />
        </div>
      ) : (
        <div
          className={cn(
            'shrink-0 rounded-lg flex items-center justify-center font-display font-extrabold text-white bg-fresh-red-600',
            compact ? 'w-8 h-8 text-xs' : 'w-9 h-9 text-sm'
          )}
        >
          LO
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className={cn('font-display font-extrabold tracking-tight truncate text-[15px]', light ? 'text-white' : 'text-forest-900 dark:text-white')}>
            LEO <span className={light ? 'text-red-300' : 'text-fresh-red-600'}>SuperMart</span>
          </div>
          <div className={cn('text-[10px] font-medium truncate', light ? 'text-emerald-200/80' : 'text-stone-500 dark:text-stone-400')}>
            Powered by Legendary One
          </div>
        </div>
      )}
    </div>
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'danger' | 'secondary' | 'ghost' | 'outline';
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: ButtonProps) {
  const variants = {
    primary: 'bg-forest-800 hover:bg-forest-900 text-white shadow-xs dark:bg-forest-600 dark:hover:bg-forest-500',
    danger: 'bg-fresh-red-600 hover:bg-fresh-red-700 text-white shadow-xs',
    secondary: 'bg-cream-dark hover:bg-[#e8e0d2] text-stone-800 dark:bg-stone-800 dark:hover:bg-stone-700 dark:text-stone-100',
    outline: 'border border-border-warm-strong hover:bg-cream-dark/70 text-stone-800 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800',
    ghost: 'hover:bg-stone-200/60 text-stone-700 dark:text-stone-300 dark:hover:bg-stone-800',
  };
  const sizes = {
    xs: 'px-2 py-1 text-xs rounded-md gap-1',
    sm: 'px-2.5 py-1.5 text-xs font-medium rounded-lg gap-1.5',
    md: 'px-3.5 py-2 text-sm font-medium rounded-lg gap-2',
    lg: 'px-4 py-2.5 text-sm font-semibold rounded-xl gap-2',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-forest-600/30 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        'bg-white dark:bg-[#19211d] border border-border-warm dark:border-stone-800 rounded-xl shadow-[0_1px_2px_rgba(20,64,38,0.04)]',
        className
      )}
    >
      {children}
    </div>
  );
}

export type BadgeTone = 'green' | 'red' | 'amber' | 'slate' | 'blue';
export function Badge({
  tone = 'slate',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  const tones = {
    green: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
    red: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/60',
    amber: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
    blue: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60',
    slate: 'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => {
  return (
    <input
      ref={ref}
      className={cn(
        'w-full px-3 py-1.5 text-sm rounded-lg border border-border-warm-strong bg-white dark:bg-[#131916] dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-forest-600/30 focus:border-forest-700',
        className
      )}
      {...props}
    />
  );
});
Input.displayName = 'Input';

export function Select({
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'w-full px-3 py-1.5 text-sm rounded-lg border border-border-warm-strong bg-white dark:bg-[#131916] dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-forest-600/30 focus:border-forest-700',
        className
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full px-3 py-1.5 text-sm rounded-lg border border-border-warm-strong bg-white dark:bg-[#131916] dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-forest-600/30 focus:border-forest-700',
        className
      )}
      {...props}
    />
  );
}

export function Field({
  label,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
        {label}
        {required && <span className="text-fresh-red-600 ml-0.5">*</span>}
      </span>
      {children}
      {error && <span className="block text-[11px] text-fresh-red-600 font-medium">{error}</span>}
      {!error && hint && <span className="block text-[11px] text-stone-400">{hint}</span>}
    </label>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = 'lg',
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  if (!open) return null;
  const maxW = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px] no-print">
      <div
        className={cn(
          'w-full bg-white dark:bg-[#19211d] border border-border-warm dark:border-stone-700 rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden',
          maxW[size]
        )}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border-warm dark:border-stone-800">
          <div>
            <h2 className="font-display font-bold text-base text-stone-900 dark:text-white">{title}</h2>
            {subtitle && <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-border-warm dark:border-stone-800 bg-cream/60 dark:bg-stone-900/40 flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} size="sm" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3 items-start">
        <div
          className={cn(
            'p-2 rounded-lg shrink-0',
            danger ? 'bg-red-50 text-fresh-red-600' : 'bg-amber-50 text-amber-700'
          )}
        >
          <AlertTriangle className="w-5 h-5" />
        </div>
        <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed">{message}</p>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-12 h-12 rounded-2xl bg-cream-dark dark:bg-stone-800 flex items-center justify-center text-stone-500 mb-3">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="font-display font-semibold text-sm text-stone-900 dark:text-white">{title}</h3>
      <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useSuperMartStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((t) => {
        const iconMap = {
          success: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />,
          error: <AlertCircle className="w-4 h-4 text-fresh-red-600 shrink-0 mt-0.5" />,
          warning: <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />,
          info: <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />,
        };
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-2.5 p-3 rounded-xl bg-white dark:bg-[#19211d] border border-border-warm-strong dark:border-stone-700 shadow-lg"
          >
            {iconMap[t.variant]}
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-stone-900 dark:text-white">{t.title}</div>
              {t.description && (
                <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">{t.description}</div>
              )}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="text-stone-400 hover:text-stone-700 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
