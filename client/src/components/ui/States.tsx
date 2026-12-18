import React from 'react';
import { LucideIcon } from 'lucide-react';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#D0D5DD] bg-white px-6 py-12 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-md border border-[#E6E8EC] bg-[#F6F7F9] text-[#4B5563]">
        <Icon className="h-[18px] w-[18px]" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[#111827]">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[#6B7280]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageLoader({ label = 'Loading workspace...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-[#6B7280]">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#0D7A5F] border-t-transparent" />
      <p className="mt-3 text-xs font-medium">{label}</p>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
      <span className="font-medium">{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-md border border-[#FCA5A5] bg-white px-2.5 py-1 text-xs font-medium text-[#991B1B] hover:bg-[#FEF2F2]"
        >
          Retry
        </button>
      )}
    </div>
  );
}

const AVATAR_TONES = [
  'bg-[#E6F4F0] text-[#0A634D] border-[#BDE4D9]',
  'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
  'bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]',
  'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  'bg-[#E0F2FE] text-[#075985] border-[#BAE6FD]',
];

export function Avatar({
  name,
  size = 'md',
  className = '',
}: {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const parts = (name || '?').trim().split(/\s+/);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : parts[0].slice(0, 2).toUpperCase();

  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_TONES.length;
  }

  const sizeMap = {
    xs: 'h-6 w-6 text-[10px]',
    sm: 'h-7 w-7 text-[11px]',
    md: 'h-8 w-8 text-xs',
    lg: 'h-10 w-10 text-sm',
  };

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-md border font-semibold ${AVATAR_TONES[Math.abs(hash)]} ${sizeMap[size]} ${className}`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
