import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarClock, CheckCircle2, Clock, Search } from 'lucide-react';
import { api, ApiError } from '../services/api';
import { PriorityLevel, RadarCategory, RadarResponse } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatDateTime, formatRelativeTime } from '../utils/format';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import {
  ChannelTag,
  DemoBadge,
  PriorityMeter,
  RadarCategoryBadge,
  StatusBadge,
} from '../components/ui/Badge';
import { Avatar, EmptyState, ErrorBanner, PageLoader } from '../components/ui/States';
import { CompleteFollowUpModal } from '../components/CompleteFollowUpModal';

const ACTION_TEXT: Record<string, string> = {
  complete_or_reschedule: 'Complete or reschedule overdue task',
  analyze_and_schedule: 'Analyze enquiry & schedule follow-up',
  prepare_follow_up: 'Prepare contextual message',
};

export function RadarPage() {
  const { business } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [category, setCategory] = useState<'all' | RadarCategory>(
    (searchParams.get('category') as RadarCategory) || 'all'
  );
  const [priority, setPriority] = useState<'all' | PriorityLevel>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'priority' | 'waiting' | 'deadline' | 'name'>('priority');

  const [data, setData] = useState<RadarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [completeModal, setCompleteModal] = useState<{ id: string; title: string } | null>(null);

  const loadRadar = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.radar.get({
        category,
        priority,
        search: search.trim(),
        sort,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load Follow-up Radar.');
    } finally {
      setLoading(false);
    }
  }, [category, priority, search, sort]);

  useEffect(() => {
    const t = setTimeout(loadRadar, 120);
    return () => clearTimeout(t);
  }, [loadRadar]);

  const selectCategory = (cat: 'all' | RadarCategory) => {
    setCategory(cat);
    if (cat === 'all') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', cat);
    }
    setSearchParams(searchParams, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B7280]">
        <span>
          Attention queue computed in{' '}
          <strong className="font-mono text-[#111827]">{business?.timezone}</strong> · Stale
          threshold: <strong className="font-mono text-[#111827]">{business?.follow_up_interval_days}d</strong>.
          Converted, lost, on-hold, and archived leads are excluded.
        </span>
      </div>

      {/* Unified 4-segment urgency filter rail */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-lg border border-[#E6E8EC] bg-[#E6E8EC] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <RadarTabCell
            active={category === 'all'}
            label="All Radar Alerts"
            count={data.summary.total}
            hint="Unique active leads"
            onClick={() => selectCategory('all')}
          />
          <RadarTabCell
            active={category === 'overdue_follow_up'}
            label="Overdue Follow-ups"
            count={data.summary.overdue_follow_up}
            hint="Missed deadlines"
            tone="red"
            onClick={() => selectCategory('overdue_follow_up')}
          />
          <RadarTabCell
            active={category === 'stale_lead'}
            label="Stale Leads"
            count={data.summary.stale_lead}
            hint="No reply or planned task"
            tone="amber"
            onClick={() => selectCategory('stale_lead')}
          />
          <RadarTabCell
            active={category === 'upcoming_follow_up'}
            label="Upcoming Follow-ups"
            count={data.summary.upcoming_follow_up}
            hint={`Within ${business?.upcoming_window_days ?? 3}d window`}
            tone="green"
            onClick={() => selectCategory('upcoming_follow_up')}
          />
        </div>
      )}

      {/* Filter & Sort Bar */}
      <Card className="p-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#9CA3AF]" />
            <input
              type="text"
              placeholder="Search customer, service, or attention reason..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-md border border-[#D0D5DD] bg-white pl-8 pr-3 py-1.5 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0D7A5F] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap gap-2 shrink-0">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'all' | PriorityLevel)}
              aria-label="Filter by priority"
              className="whitespace-nowrap rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#374151] focus:border-[#0D7A5F] focus:outline-none"
            >
              <option value="all">All Priorities</option>
              <option value="high">High (70–100)</option>
              <option value="medium">Medium (40–69)</option>
              <option value="low">Low (0–39)</option>
            </select>

            <select
              value={sort}
              onChange={(e) =>
                setSort(e.target.value as 'priority' | 'waiting' | 'deadline' | 'name')
              }
              aria-label="Sort radar entries"
              className="whitespace-nowrap rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#374151] focus:border-[#0D7A5F] focus:outline-none"
            >
              <option value="priority">Sort: Priority Score</option>
              <option value="waiting">Sort: Longest Waiting</option>
              <option value="deadline">Sort: Earliest Deadline</option>
              <option value="name">Sort: Customer Name</option>
            </select>
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={loadRadar} />}

      {loading ? (
        <PageLoader label="Scanning enquiries for follow-up gaps..." />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No leads match this radar view"
          description="Every active enquiry in this filter is on schedule."
          action={
            category !== 'all' || priority !== 'all' || search ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  selectCategory('all');
                  setPriority('all');
                  setSearch('');
                }}
              >
                Clear Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-[#E6E8EC]">
            {data.items.map((item) => {
              const stripe =
                item.category === 'overdue_follow_up'
                  ? 'border-l-[#DC2626]'
                  : item.category === 'stale_lead'
                    ? 'border-l-[#D97706]'
                    : 'border-l-[#0D7A5F]';

              return (
                <div
                  key={item.lead_id}
                  className={`border-l-[3px] ${stripe} px-5 py-4 hover:bg-[#F9FAFB] transition-colors`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <Avatar name={item.customer_name} size="md" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/leads/${item.lead_id}`}
                            className="text-sm font-semibold text-[#111827] hover:text-[#0D7A5F]"
                          >
                            {item.customer_name}
                          </Link>
                          {item.is_demo && <DemoBadge />}
                          <StatusBadge status={item.current_status} />
                          <RadarCategoryBadge category={item.category} />
                          <PriorityMeter level={item.priority.level} score={item.priority.score} />
                        </div>

                        <p className="text-[13px] font-medium text-[#1F2937]">{item.reason}</p>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#6B7280]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-[#9CA3AF]" />
                            Elapsed:{' '}
                            <strong className="font-mono text-[#111827]">{item.waiting_label}</strong>
                          </span>
                          <span>
                            Last interaction:{' '}
                            {item.last_interaction ? (
                              <span className="inline-flex items-center gap-1 text-[#111827]">
                                <ChannelTag channel={item.last_interaction.interaction_type} />
                                <span className="font-mono text-[11px]">
                                  {formatRelativeTime(item.last_interaction.occurred_at)}
                                </span>
                              </span>
                            ) : (
                              <span className="text-[#9CA3AF]">None recorded</span>
                            )}
                          </span>
                          {item.follow_up_deadline && (
                            <span className="inline-flex items-center gap-1">
                              <CalendarClock className="h-3.5 w-3.5 text-[#9CA3AF]" />
                              Deadline:{' '}
                              <strong className="font-mono text-[11px] text-[#111827]">
                                {formatDateTime(item.follow_up_deadline, business?.timezone)}
                              </strong>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[11px] font-medium text-[#0A634D]">
                            Recommended: {ACTION_TEXT[item.available_action] || item.available_action}
                          </span>
                          {item.priority.reasons
                            .filter((r) => r.points > 0)
                            .map((r, i) => (
                              <span
                                key={i}
                                title={r.evidence}
                                className="rounded border border-[#E6E8EC] bg-[#F6F7F9] px-1.5 py-0.5 font-mono text-[10px] text-[#4B5563]"
                              >
                                +{r.points} {r.label}
                              </span>
                            ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {item.follow_up && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() =>
                            setCompleteModal({
                              id: item.follow_up!.id,
                              title: item.follow_up!.title,
                            })
                          }
                        >
                          Complete Task
                        </Button>
                      )}
                      <Link to={`/leads/${item.lead_id}`}>
                        <Button size="xs">
                          <span>Open Workspace</span>
                          <ArrowRight className="h-3 w-3" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <CompleteFollowUpModal
        open={Boolean(completeModal)}
        onClose={() => setCompleteModal(null)}
        followUpId={completeModal?.id || null}
        followUpTitle={completeModal?.title}
        onCompleted={loadRadar}
      />
    </div>
  );
}

function RadarTabCell({
  active,
  label,
  count,
  hint,
  tone = 'neutral',
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  hint: string;
  tone?: 'neutral' | 'red' | 'amber' | 'green';
  onClick: () => void;
}) {
  const countColors = {
    neutral: 'text-[#111827]',
    red: 'text-[#C81E1E]',
    amber: 'text-[#B45309]',
    green: 'text-[#0A634D]',
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left px-4 py-3.5 transition-colors relative ${
        active ? 'bg-[#F6F7F9]' : 'bg-white hover:bg-[#F9FAFB]'
      }`}
    >
      {active && <span className="absolute top-0 left-0 right-0 h-[2px] bg-[#0D7A5F]" />}
      <div className="text-[11px] font-medium text-[#6B7280]">{label}</div>
      <div className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${countColors[tone]}`}>
        {count}
      </div>
      <div className="mt-0.5 text-[11px] text-[#9CA3AF]">{hint}</div>
    </button>
  );
}
