import React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/src/lib/utils';

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-5 border-b border-neutral-200">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-950">{title}</h1>
        {description && <p className="text-sm text-neutral-500 max-w-2xl">{description}</p>}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

export function NoticeBanner({
  tone = 'info',
  title,
  message,
  className,
}: {
  tone?: 'info' | 'success' | 'error';
  title?: string;
  message: string;
  className?: string;
}) {
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
        tone === 'error'
          ? 'border-neutral-900 bg-neutral-100 text-neutral-950'
          : tone === 'success'
            ? 'border-neutral-300 bg-neutral-50 text-neutral-950'
            : 'border-neutral-200 bg-white text-neutral-700',
        className,
      )}
    >
      <Icon className="h-4 w-4 mt-0.5 shrink-0 text-neutral-900" />
      <div className="space-y-0.5 leading-relaxed">
        {title && <p className="font-medium text-neutral-950">{title}</p>}
        <p className="text-neutral-600">{message}</p>
      </div>
    </div>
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
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-white px-6 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-700 mb-3">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-neutral-950">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-neutral-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function FormFieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs font-medium text-neutral-900 mt-1">{message}</p>;
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-24 w-full animate-pulse rounded-xl border border-neutral-200 bg-neutral-100/70"
        />
      ))}
    </div>
  );
}
