import React from 'react';
import { FollowUpChannel, LeadStatus, PriorityLevel, RadarCategory } from '../../types';
import { RADAR_CATEGORY_LABELS, STATUS_LABELS } from '../../utils/format';

export type BadgeTone = 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'purple';

export function Badge({
  children,
  tone = 'neutral',
  dot = false,
  className = '',
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral: 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]',
    green: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
    amber: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
    red: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
    blue: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
    purple: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
  };

  const dotColors: Record<BadgeTone, string> = {
    neutral: 'bg-[#6B7280]',
    green: 'bg-[#0D7A5F]',
    amber: 'bg-[#D97706]',
    red: 'bg-[#DC2626]',
    blue: 'bg-[#2563EB]',
    purple: 'bg-[#7C3AED]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 ${tones[tone]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotColors[tone]}`} />}
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: LeadStatus }) {
  const map: Record<LeadStatus, BadgeTone> = {
    new: 'blue',
    contacted: 'purple',
    interested: 'amber',
    on_hold: 'neutral',
    converted: 'green',
    lost: 'red',
  };
  return (
    <Badge tone={map[status]} dot>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

export function PriorityBadge({ level, score }: { level: PriorityLevel; score?: number }) {
  const map: Record<PriorityLevel, BadgeTone> = {
    high: 'red',
    medium: 'amber',
    low: 'neutral',
  };
  const label = level.charAt(0).toUpperCase() + level.slice(1);
  return (
    <Badge tone={map[level]} className="font-mono tabular-nums">
      {label}
      {score !== undefined ? ` · ${score}` : ''}
    </Badge>
  );
}

export function PriorityMeter({ level, score }: { level: PriorityLevel; score: number }) {
  const barColor =
    level === 'high' ? 'bg-[#DC2626]' : level === 'medium' ? 'bg-[#D97706]' : 'bg-[#9CA3AF]';
  const textColor =
    level === 'high' ? 'text-[#991B1B]' : level === 'medium' ? 'text-[#92400E]' : 'text-[#4B5563]';

  return (
    <div className="inline-flex items-center gap-2">
      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#E5E7EB]">
        <div
          className={`h-full rounded-full ${barColor}`}
          style={{ width: `${Math.max(4, Math.min(100, score))}%` }}
        />
      </div>
      <span className={`font-mono text-[11px] font-semibold tabular-nums ${textColor}`}>
        {score}
      </span>
    </div>
  );
}

export function RadarCategoryBadge({ category }: { category: RadarCategory }) {
  const map: Record<RadarCategory, BadgeTone> = {
    overdue_follow_up: 'red',
    stale_lead: 'amber',
    upcoming_follow_up: 'green',
  };
  return (
    <Badge tone={map[category]} dot>
      {RADAR_CATEGORY_LABELS[category]}
    </Badge>
  );
}

export function ChannelTag({ channel }: { channel: FollowUpChannel | string }) {
  const labels: Record<string, string> = {
    whatsapp: 'WhatsApp',
    email: 'Email',
    call: 'Call',
    meeting: 'Meeting',
    note: 'Note',
    other: 'Other',
  };
  return (
    <span className="inline-flex items-center rounded border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-[#4B5563]">
      {labels[channel] || channel}
    </span>
  );
}

export function DemoBadge() {
  return (
    <span className="inline-flex items-center rounded border border-[#D0D5DD] bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#6B7280]">
      Sample
    </span>
  );
}
