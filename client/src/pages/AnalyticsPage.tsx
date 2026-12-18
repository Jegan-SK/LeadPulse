import { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { api, ApiError } from '../services/api';
import { AnalyticsResponse, LeadStatus } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, STATUS_LABELS } from '../utils/format';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { EmptyState, ErrorBanner, PageLoader } from '../components/ui/States';

const STATUS_BAR_COLORS: Record<LeadStatus, string> = {
  new: '#2563EB',
  contacted: '#7C3AED',
  interested: '#D97706',
  on_hold: '#9CA3AF',
  converted: '#0D7A5F',
  lost: '#DC2626',
};

export function AnalyticsPage() {
  const { business } = useAuth();
  const [scope, setScope] = useState<'all' | 'real' | 'demo'>('all');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hoveredWeek, setHoveredWeek] = useState<string | null>(null);

  const loadAnalytics = async (targetScope: 'all' | 'real' | 'demo') => {
    setLoading(true);
    setError('');
    try {
      const res = await api.analytics.get(targetScope);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics(scope);
  }, [scope]);

  if (loading) return <PageLoader label="Computing live analytics..." />;
  if (error) return <ErrorBanner message={error} onRetry={() => loadAnalytics(scope)} />;
  if (!data) return null;

  const { summary, data_composition, leads_by_status, lead_sources, follow_up_trends } = data;
  const maxTrendValue = Math.max(
    4,
    ...follow_up_trends.map((w) => Math.max(w.scheduled, w.completed))
  );
  const maxSourceCount = Math.max(1, ...lead_sources.map((s) => s.count));

  return (
    <div className="space-y-5">
      {/* Scope Filter Bar */}
      <Card className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-[#4B5563]">
          <span className="font-semibold text-[#111827]">Database Scope:</span>{' '}
          <span className="font-mono font-medium text-[#111827]">{data_composition.real_leads}</span>{' '}
          real leads ·{' '}
          <span className="font-mono font-medium text-[#111827]">{data_composition.demo_leads}</span>{' '}
          sample demo leads. Toggle to separate real business performance.
        </div>
        <div className="inline-flex max-w-full overflow-x-auto shrink-0 rounded-md border border-[#E6E8EC] bg-[#F6F7F9] p-0.5">
          {(
            [
              { id: 'all', label: 'All Data' },
              { id: 'real', label: 'Real Leads Only' },
              { id: 'demo', label: 'Sample Only' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setScope(opt.id)}
              className={`whitespace-nowrap rounded px-3 py-1 text-xs font-medium transition-colors ${
                scope === opt.id
                  ? 'bg-white text-[#111827] shadow-sm'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </Card>

      {summary.total_leads === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No leads in this scope yet"
          description={
            scope === 'real'
              ? 'No non-demo leads have been created yet. Switch to All Data or add a real enquiry.'
              : 'Add leads and follow-ups to inspect conversion and completion metrics.'
          }
        />
      ) : (
        <>
          {/* Unified 4-cell Performance Metric Rail */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-lg border border-[#E6E8EC] bg-[#E6E8EC] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
            <RailMetric
              label="Total Leads"
              value={String(summary.total_leads)}
              sub={`${summary.converted_leads} converted · ${formatCurrency(summary.active_pipeline_value, business?.currency)} active pipeline`}
            />
            <RailMetric
              label="Conversion Rate"
              value={`${summary.conversion_rate}%`}
              sub={`${formatCurrency(summary.converted_value, business?.currency)} converted value`}
              accent="teal"
            />
            <RailMetric
              label="Completed Follow-ups"
              value={String(summary.completed_follow_ups)}
              sub={`${summary.upcoming_follow_ups} upcoming scheduled`}
            />
            <RailMetric
              label="Overdue Follow-ups"
              value={String(summary.overdue_follow_ups)}
              sub={`${summary.cancelled_follow_ups} cancelled`}
              accent={summary.overdue_follow_ups > 0 ? 'red' : 'default'}
            />
          </div>

          {/* 6-Week SVG Follow-up Trend Chart + Status Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7">
              <CardHeader
                title="Follow-up Completion Trend"
                subtitle="6-week database history of scheduled vs. completed follow-ups"
                action={
                  <div className="flex items-center gap-4 text-[11px] text-[#4B5563]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#CBD5E1]" /> Scheduled
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#0D7A5F]" /> Completed
                    </span>
                  </div>
                }
              />
              <CardBody>
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox="0 0 560 210"
                    className="w-full h-52 min-w-[420px]"
                    role="img"
                    aria-label="Follow-up completion trend chart over last 6 weeks"
                  >
                    {/* Horizontal gridlines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                      const y = 170 - ratio * 140;
                      const tickVal = Math.round(ratio * maxTrendValue);
                      return (
                        <g key={idx}>
                          <line
                            x1="36"
                            y1={y}
                            x2="544"
                            y2={y}
                            stroke="#E6E8EC"
                            strokeDasharray={ratio === 0 ? undefined : '3 3'}
                          />
                          <text
                            x="28"
                            y={y + 4}
                            textAnchor="end"
                            className="fill-[#9CA3AF] text-[10px] font-mono"
                          >
                            {tickVal}
                          </text>
                        </g>
                      );
                    })}

                    {/* Grouped bars */}
                    {follow_up_trends.map((w, i) => {
                      const groupX = 56 + i * 82;
                      const schedH = (w.scheduled / maxTrendValue) * 140;
                      const compH = (w.completed / maxTrendValue) * 140;
                      const isHovered = hoveredWeek === w.week_start;
                      return (
                        <g
                          key={w.week_start}
                          onMouseEnter={() => setHoveredWeek(w.week_start)}
                          onMouseLeave={() => setHoveredWeek(null)}
                          className="cursor-default"
                        >
                          {isHovered && (
                            <rect
                              x={groupX - 8}
                              y="24"
                              width="58"
                              height="146"
                              rx="4"
                              fill="#F6F7F9"
                            />
                          )}
                          <rect
                            x={groupX}
                            y={170 - Math.max(w.scheduled > 0 ? 3 : 0, schedH)}
                            width="18"
                            height={Math.max(w.scheduled > 0 ? 3 : 0, schedH)}
                            rx="3"
                            fill="#CBD5E1"
                          />
                          <rect
                            x={groupX + 22}
                            y={170 - Math.max(w.completed > 0 ? 3 : 0, compH)}
                            width="18"
                            height={Math.max(w.completed > 0 ? 3 : 0, compH)}
                            rx="3"
                            fill="#0D7A5F"
                          />
                          <text
                            x={groupX + 20}
                            y="190"
                            textAnchor="middle"
                            className="fill-[#6B7280] text-[10px] font-medium"
                          >
                            {w.week_label}
                          </text>
                          <text
                            x={groupX + 20}
                            y="203"
                            textAnchor="middle"
                            className="fill-[#9CA3AF] text-[9px] font-mono"
                          >
                            {w.completed}/{w.scheduled}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </CardBody>
            </Card>

            {/* Lead Status Distribution */}
            <Card className="lg:col-span-5">
              <CardHeader title="Lead Status Distribution" subtitle="Stage share across selected scope" />
              <CardBody className="space-y-3">
                {(Object.keys(leads_by_status) as LeadStatus[]).map((status) => {
                  const count = leads_by_status[status];
                  const pct =
                    summary.total_leads > 0
                      ? Math.round((count / summary.total_leads) * 100)
                      : 0;
                  return (
                    <div key={status} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-2 font-medium text-[#374151]">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: STATUS_BAR_COLORS[status] }}
                          />
                          {STATUS_LABELS[status]}
                        </span>
                        <span className="font-mono text-[#111827] tabular-nums">
                          {count} <span className="text-[#9CA3AF]">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F1F3F6] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: STATUS_BAR_COLORS[status],
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardBody>
            </Card>
          </div>

          {/* Lead Sources Conversion Table */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Lead Sources Performance"
              subtitle="Enquiry volume and conversion efficiency by acquisition channel"
            />
            {lead_sources.length === 0 ? (
              <CardBody>
                <p className="text-xs text-[#6B7280]">No source data recorded.</p>
              </CardBody>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E6E8EC] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="py-2.5 pl-5 pr-3">Source</th>
                      <th className="py-2.5 px-3 text-right">Leads</th>
                      <th className="py-2.5 px-3 text-right">Converted</th>
                      <th className="py-2.5 px-3 text-right">Conv. Rate</th>
                      <th className="py-2.5 pl-3 pr-5 w-48">Volume Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F6] text-xs">
                    {lead_sources.map((src) => {
                      const rate =
                        src.count > 0 ? Math.round((src.converted_count / src.count) * 100) : 0;
                      const barPct = Math.round((src.count / maxSourceCount) * 100);
                      return (
                        <tr key={src.source} className="hover:bg-[#F9FAFB]">
                          <td className="py-2.5 pl-5 pr-3 font-semibold text-[#111827]">
                            {src.source}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#374151]">
                            {src.count}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#0A634D]">
                            {src.converted_count}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#374151]">
                            {rate}%
                          </td>
                          <td className="py-2.5 pl-3 pr-5">
                            <div className="h-2 rounded-full bg-[#F1F3F6] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#0D7A5F]"
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function RailMetric({
  label,
  value,
  sub,
  accent = 'default',
}: {
  label: string;
  value: string;
  sub: string;
  accent?: 'default' | 'teal' | 'red';
}) {
  const color =
    accent === 'teal'
      ? 'text-[#0A634D]'
      : accent === 'red'
        ? 'text-[#C81E1E]'
        : 'text-[#111827]';

  return (
    <div className="bg-white px-4 py-3.5">
      <div className="text-[11px] font-medium text-[#6B7280]">{label}</div>
      <div className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
      <div className="mt-0.5 text-[11px] text-[#9CA3AF] truncate">{sub}</div>
    </div>
  );
}
