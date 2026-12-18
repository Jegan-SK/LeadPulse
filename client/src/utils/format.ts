import { LeadStatus, RadarCategory } from '../types';

export function formatCurrency(amount: number, currency = 'USD'): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 0,
    }).format(amount || 0);
  } catch {
    return `${currency} ${Math.round(amount || 0).toLocaleString()}`;
  }
}

export function formatDateTime(iso: string | null | undefined, timezone?: string): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      ...(timezone ? { timeZone: timezone } : {}),
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const diffMs = Date.now() - new Date(iso).getTime();
  const absMs = Math.abs(diffMs);
  const mins = Math.floor(absMs / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);

  const label =
    days > 0 ? `${days}d` : hours > 0 ? `${hours}h` : `${Math.max(1, mins)}m`;
  return diffMs >= 0 ? `${label} ago` : `in ${label}`;
}

export function formatToLocalDatetimeInput(iso?: string): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 24 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  interested: 'Interested',
  on_hold: 'On Hold',
  converted: 'Converted',
  lost: 'Lost',
};

export const RADAR_CATEGORY_LABELS: Record<RadarCategory, string> = {
  overdue_follow_up: 'Overdue Follow-up',
  stale_lead: 'Stale Lead',
  upcoming_follow_up: 'Upcoming Follow-up',
};

export const ACTION_LABELS: Record<string, string> = {
  send_follow_up: 'Send Follow-up',
  answer_question: 'Answer Question',
  schedule_demo: 'Schedule Demo',
  send_pricing: 'Send Pricing',
  request_clarification: 'Request Clarification',
  close_or_archive: 'Close or Archive',
  collect_initial_details: 'Collect Initial Details',
};
