import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { api, ApiError } from '../services/api';
import { LeadStatus, OverviewResponse } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  ACTION_LABELS,
  formatCurrency,
  formatRelativeTime,
  STATUS_LABELS,
} from '../utils/format';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import {
  Badge,
  ChannelTag,
  DemoBadge,
  PriorityMeter,
  RadarCategoryBadge,
  StatusBadge,
} from '../components/ui/Badge';
import { Avatar, EmptyState, ErrorBanner, PageLoader } from '../components/ui/States';
import { Button } from '../components/ui/Button';

const STAGE_COLORS: Record<LeadStatus, string> = {
  new: '#2563EB',
  contacted: '#7C3AED',
  interested: '#D97706',
  on_hold: '#9CA3AF',
  converted: '#0D7A5F',
  lost: '#DC2626',
};

export function OverviewPage() {
  const { business } = useAuth();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.overview.get();
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <PageLoader label="Loading operations workspace..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!data) return null;

  const {
    metrics,
    data_composition,
    status_distribution,
    top_radar_items,
    recent_conversions,
    recent_activities,
    ai_recommendations,
  } = data;

  const totalLeadsAllStatuses = Object.values(status_distribution).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-5">
      {/* Sample data disclosure strip */}
      {data_composition.demo_count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#BDE4D9] bg-[#ECFDF5]/60 px-4 py-2.5 text-xs text-[#065F46]">
          <div className="flex items-center gap-2">
            <DemoBadge />
            <span>
              Workspace includes <strong className="font-mono">{data_composition.demo_count}</strong>{' '}
              sample demo leads
              {data_composition.real_count > 0
                ? ` and ${data_composition.real_count} real leads.`
                : ' for evaluation.'}
            </span>
          </div>
          <Link
            to="/settings"
            className="font-semibold text-[#0A634D] hover:underline underline-offset-2"
          >
            Manage sample data
          </Link>
        </div>
      )}

      {/* Unified Operational Metric Strip (replaces identical generic cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-px rounded-lg border border-[#E6E8EC] bg-[#E6E8EC] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <MetricCell
          label="Active Pipeline"
          value={metrics.total_active_leads}
          caption="Open enquiries"
          to="/leads"
        />
        <MetricCell
          label="Overdue Follow-ups"
          value={metrics.overdue_follow_ups}
          caption="Past deadline"
          tone={metrics.overdue_follow_ups > 0 ? 'red' : 'teal'}
          to="/radar?category=overdue_follow_up"
        />
        <MetricCell
          label="Attention Today"
          value={metrics.needs_attention_today}
          caption={`${metrics.stale_leads} stale gap${metrics.stale_leads === 1 ? '' : 's'}`}
          tone={metrics.needs_attention_today > 0 ? 'amber' : 'teal'}
          to="/radar"
        />
        <MetricCell
          label="Upcoming Tasks"
          value={metrics.upcoming_follow_ups}
          caption={`Next ${business?.upcoming_window_days ?? 3} days`}
          to="/follow-ups"
        />
        <MetricCell
          label="Converted"
          value={metrics.total_converted}
          caption="Won customers"
          tone="teal"
          to="/analytics"
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {/* Main Asymmetric Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 7 columns: Immediate Attention Queue + AI Recommendations */}
        <div className="lg:col-span-7 space-y-5">
          <Card>
            <CardHeader
              title="Immediate Attention Queue"
              subtitle="Prioritized leads surfaced by the Follow-up Gap Radar"
              action={
                <Link to="/radar">
                  <Button variant="outline" size="xs">
                    <span>Full Radar</span>
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </Link>
              }
            />
            {top_radar_items.length === 0 ? (
              <CardBody>
                <EmptyState
                  icon={CheckCircle2}
                  title="Queue clear — no follow-up gaps"
                  description="Active enquiries are all within your configured follow-up schedule."
                  action={
                    <Link to="/leads">
                      <Button size="sm" variant="outline">
                        Browse Leads
                      </Button>
                    </Link>
                  }
                />
              </CardBody>
            ) : (
              <div className="divide-y divide-[#E6E8EC]">
                {top_radar_items.map((item) => {
                  const stripe =
                    item.category === 'overdue_follow_up'
                      ? 'border-l-[#DC2626]'
                      : item.category === 'stale_lead'
                        ? 'border-l-[#D97706]'
                        : 'border-l-[#0D7A5F]';
                  return (
                    <div
                      key={item.lead_id}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-[3px] ${stripe} px-4 py-3 hover:bg-[#F9FAFB] transition-colors`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <Avatar name={item.customer_name} size="sm" />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/leads/${item.lead_id}`}
                              className="text-[13px] font-semibold text-[#111827] hover:text-[#0D7A5F]"
                            >
                              {item.customer_name}
                            </Link>
                            {item.is_demo && <DemoBadge />}
                            <RadarCategoryBadge category={item.category} />
                            <PriorityMeter level={item.priority.level} score={item.priority.score} />
                          </div>
                          <p className="text-xs text-[#4B5563] leading-snug">{item.reason}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6B7280]">
                            <span className="font-mono">Wait: {item.waiting_label}</span>
                            {item.interested_service && <span>· {item.interested_service}</span>}
                            <StatusBadge status={item.current_status} />
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 sm:pl-2">
                        <Link to={`/leads/${item.lead_id}`}>
                          <Button variant="outline" size="xs">
                            Review
                          </Button>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* AI-Recommended Next Actions */}
          <Card>
            <CardHeader
              title={
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#0D7A5F]" />
                  <span>Recommended Next Actions</span>
                </span>
              }
              subtitle="Grounded recommendations saved per lead"
              action={
                <Link to="/ai-insights">
                  <Button variant="ghost" size="xs">
                    All Insights
                  </Button>
                </Link>
              }
            />
            {ai_recommendations.length === 0 ? (
              <CardBody>
                <p className="text-xs text-[#6B7280] py-3 text-center">
                  No AI analyses recorded yet. Open a lead workspace to run customer analysis.
                </p>
              </CardBody>
            ) : (
              <div className="divide-y divide-[#E6E8EC]">
                {ai_recommendations.map((rec) => (
                  <div key={rec.id} className="px-4 py-3 hover:bg-[#F9FAFB] transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Link
                          to={`/leads/${rec.lead_id}`}
                          className="text-[13px] font-semibold text-[#111827] hover:text-[#0D7A5F] truncate"
                        >
                          {rec.lead_name}
                        </Link>
                        {rec.lead_is_demo && <DemoBadge />}
                        <Badge tone={rec.is_fallback ? 'amber' : 'green'}>
                          {rec.is_fallback ? 'Rule Fallback' : 'Gemini AI'}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <ChannelTag channel={rec.analysis_payload.recommended_channel} />
                        <Badge tone="neutral">
                          {ACTION_LABELS[rec.analysis_payload.recommended_action] ||
                            rec.analysis_payload.recommended_action}
                        </Badge>
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs text-[#4B5563] leading-relaxed">
                      {rec.analysis_payload.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right 5 columns: Pipeline Stacked Bar + Recent Conversions + Activity Stream */}
        <div className="lg:col-span-5 space-y-5">
          {/* Pipeline Distribution */}
          <Card>
            <CardHeader
              title="Pipeline Composition"
              subtitle={`${totalLeadsAllStatuses} non-archived leads`}
              action={
                <Link to="/analytics">
                  <Button variant="ghost" size="xs">
                    Analytics
                  </Button>
                </Link>
              }
            />
            <CardBody className="space-y-4">
              {totalLeadsAllStatuses === 0 ? (
                <p className="text-xs text-[#6B7280]">No leads added yet.</p>
              ) : (
                <>
                  {/* Single multi-segment stacked bar */}
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F1F3F6]">
                    {(Object.keys(status_distribution) as LeadStatus[]).map((status) => {
                      const count = status_distribution[status];
                      if (count === 0) return null;
                      const pct = (count / totalLeadsAllStatuses) * 100;
                      return (
                        <div
                          key={status}
                          title={`${STATUS_LABELS[status]}: ${count}`}
                          style={{
                            width: `${pct}%`,
                            backgroundColor: STAGE_COLORS[status],
                          }}
                        />
                      );
                    })}
                  </div>

                  {/* Compact stage ledger */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-6 gap-y-2 pt-1">
                    {(Object.keys(status_distribution) as LeadStatus[]).map((status) => {
                      const count = status_distribution[status];
                      const pct = Math.round((count / totalLeadsAllStatuses) * 100);
                      return (
                        <div
                          key={status}
                          className="flex items-center justify-between gap-2 text-xs border-b border-[#F1F3F6] pb-1.5"
                        >
                          <span className="inline-flex items-center gap-2 text-[#374151] whitespace-nowrap">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: STAGE_COLORS[status] }}
                            />
                            {STATUS_LABELS[status]}
                          </span>
                          <span className="font-mono tabular-nums text-[#111827] font-medium whitespace-nowrap">
                            {count}{' '}
                            <span className="text-[#9CA3AF] text-[10px]">({pct}%)</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </CardBody>
          </Card>

          {/* Recent Conversions Ledger */}
          <Card>
            <CardHeader title="Recent Conversions" />
            {recent_conversions.length === 0 ? (
              <CardBody>
                <p className="text-xs text-[#6B7280]">No converted customers yet.</p>
              </CardBody>
            ) : (
              <div className="divide-y divide-[#F1F3F6]">
                {recent_conversions.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Link
                          to={`/leads/${c.id}`}
                          className="font-semibold text-[#111827] hover:text-[#0D7A5F] truncate"
                        >
                          {c.name}
                        </Link>
                        {c.is_demo && <DemoBadge />}
                      </div>
                      <p className="text-[11px] text-[#6B7280] truncate">
                        {c.interested_service || 'General enquiry'}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#0A634D] tabular-nums shrink-0">
                      {formatCurrency(c.estimated_value, business?.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Recent Customer Activity Stream */}
          <Card>
            <CardHeader title="Recent Activity" subtitle="Latest logged customer interactions" />
            {recent_activities.length === 0 ? (
              <CardBody>
                <p className="text-xs text-[#6B7280] py-2">
                  No past interactions logged yet.
                </p>
              </CardBody>
            ) : (
              <div className="divide-y divide-[#F1F3F6]">
                {recent_activities.map((act) => (
                  <div key={act.id} className="px-5 py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Link
                          to={`/leads/${act.lead_id}`}
                          className="font-semibold text-[#111827] hover:text-[#0D7A5F] truncate"
                        >
                          {act.lead_name}
                        </Link>
                        <ChannelTag channel={act.interaction_type} />
                        <span className="text-[10px] uppercase tracking-wide text-[#6B7280]">
                          {act.direction}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-[#9CA3AF] shrink-0">
                        {formatRelativeTime(act.occurred_at)}
                      </span>
                    </div>
                    <p className="text-xs text-[#4B5563] line-clamp-2">{act.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function MetricCell({
  label,
  value,
  caption,
  tone = 'default',
  to,
  className = '',
}: {
  label: string;
  value: number;
  caption: string;
  tone?: 'default' | 'red' | 'amber' | 'teal';
  to: string;
  className?: string;
}) {
  const valueTone = {
    default: 'text-[#111827]',
    red: 'text-[#C81E1E]',
    amber: 'text-[#B45309]',
    teal: 'text-[#0A634D]',
  };

  return (
    <Link
      to={to}
      className={`group block bg-white px-4 py-3.5 hover:bg-[#F9FAFB] transition-colors ${className}`}
    >
      <div className="text-[11px] font-medium text-[#6B7280] group-hover:text-[#111827]">
        {label}
      </div>
      <div
        className={`mt-1 font-mono text-2xl font-semibold tracking-tight tabular-nums ${valueTone[tone]}`}
      >
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-[#9CA3AF]">{caption}</div>
    </Link>
  );
}
