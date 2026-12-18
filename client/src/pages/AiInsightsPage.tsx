import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Check, Copy, Sparkles } from 'lucide-react';
import { api, ApiError } from '../services/api';
import { AiAnalysisPayload, AiInsight, Lead } from '../types';
import { useToast } from '../context/ToastContext';
import { ACTION_LABELS, formatRelativeTime } from '../utils/format';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge, ChannelTag, DemoBadge, StatusBadge } from '../components/ui/Badge';
import { Avatar, EmptyState, ErrorBanner, PageLoader } from '../components/ui/States';

export function AiInsightsPage() {
  const { showToast } = useToast();
  const [insights, setInsights] = useState<AiInsight[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [aiStatus, setAiStatus] = useState<{ configured: boolean; model: string; mode: string } | null>(
    null
  );
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [statusRes, insightsRes, leadsRes] = await Promise.all([
        api.ai.status(),
        api.ai.insights({ insight_type: 'lead_analysis', limit: '50' }),
        api.leads.list({ archived: 'active', limit: 100 }),
      ]);
      setAiStatus(statusRes);
      setInsights(insightsRes.insights);
      const activeLeads = leadsRes.leads.filter((l) => l.status !== 'converted' && l.status !== 'lost');
      setLeads(activeLeads);
      if (activeLeads.length > 0 && !selectedLeadId) {
        setSelectedLeadId(activeLeads[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load AI insights.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAnalyzeSelected = async () => {
    if (!selectedLeadId) return;
    setAnalyzing(true);
    try {
      const res = await api.ai.analyzeLead(selectedLeadId);
      showToast(
        res.insight.is_fallback
          ? 'Rule-based fallback analysis saved (server Gemini key not set).'
          : 'Gemini AI analysis saved.'
      );
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Analysis failed.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast('Draft copied to clipboard.');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showToast('Copy failed.', 'error');
    }
  };

  const filtered = insights.filter((ins) => {
    if (actionFilter === 'all') return true;
    const payload = ins.analysis_payload as AiAnalysisPayload;
    return payload.recommended_action === actionFilter;
  });

  if (loading) return <PageLoader label="Loading AI intelligence dossiers..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadData} />;

  return (
    <div className="space-y-5">
      {/* Honest Engine Status Banner */}
      {aiStatus && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            aiStatus.configured
              ? 'border-[#BDE4D9] bg-[#ECFDF5]/60 text-[#065F46]'
              : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
          }`}
        >
          <div className="flex items-center gap-2">
            {aiStatus.configured ? (
              <Sparkles className="h-3.5 w-3.5 text-[#0D7A5F] shrink-0" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 text-[#B45309] shrink-0" />
            )}
            <span>
              {aiStatus.configured ? (
                <>
                  <strong>Live Gemini Engine:</strong> Model{' '}
                  <code className="font-mono">{aiStatus.model}</code> with Zod schema validation.
                </>
              ) : (
                <>
                  <strong>Deterministic Fallback Mode:</strong> The server Gemini API key is not
                  configured. Summaries below are generated strictly by local rules—never represented
                  as live Gemini intelligence.
                </>
              )}
            </span>
          </div>
          <Link to="/settings" className="font-semibold underline underline-offset-2">
            AI Configuration
          </Link>
        </div>
      )}

      {/* Analysis Launcher & Action Filter */}
      <Card className="p-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Run Analysis on Lead
              </label>
              <select
                value={selectedLeadId}
                onChange={(e) => setSelectedLeadId(e.target.value)}
                className="w-full rounded-md border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs text-[#111827] focus:border-[#0D7A5F] focus:outline-none"
              >
                {leads.length === 0 ? (
                  <option value="">No active leads available</option>
                ) : (
                  leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.interested_service || l.status})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Filter by Recommended Action
              </label>
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="w-full rounded-md border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs text-[#111827] focus:border-[#0D7A5F] focus:outline-none"
              >
                <option value="all">All Recommendations</option>
                {Object.entries(ACTION_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Button
            size="sm"
            onClick={handleAnalyzeSelected}
            loading={analyzing}
            disabled={!selectedLeadId}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Analyze Selected Lead</span>
          </Button>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No AI analyses saved yet"
          description="Select an active lead above or open a lead profile to extract interests, unresolved questions, and recommended next actions."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((ins) => {
            const p = ins.analysis_payload as AiAnalysisPayload;
            return (
              <Card key={ins.id} className="overflow-hidden">
                <CardHeader
                  title={
                    <div className="flex flex-wrap items-center gap-2">
                      <Avatar name={ins.lead_name || 'Lead'} size="sm" />
                      <Link
                        to={`/leads/${ins.lead_id}`}
                        className="text-sm font-semibold text-[#111827] hover:text-[#0D7A5F]"
                      >
                        {ins.lead_name}
                      </Link>
                      {ins.lead_is_demo && <DemoBadge />}
                      {ins.lead_status && <StatusBadge status={ins.lead_status} />}
                      <Badge tone={ins.is_fallback ? 'amber' : 'green'} dot>
                        {ins.is_fallback ? 'Fallback Rule Engine' : `Gemini · ${ins.model_name}`}
                      </Badge>
                    </div>
                  }
                  subtitle={`${ins.interested_service || 'General enquiry'} · ${formatRelativeTime(ins.created_at)} · Grounded in ${ins.input_interaction_count} interaction(s)`}
                  action={
                    <Link to={`/leads/${ins.lead_id}`}>
                      <Button variant="outline" size="xs">
                        <span>Open Lead</span>
                        <ArrowRight className="h-3 w-3" />
                      </Button>
                    </Link>
                  }
                />

                {/* 2-Column Intelligence Dossier separating Facts vs Interpretation */}
                <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E6E8EC]">
                  {/* Left: Customer Record Evidence */}
                  <div className="lg:col-span-7 p-5 space-y-3.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      Recorded Customer Context
                    </div>
                    <p className="text-[13px] text-[#111827] leading-relaxed">{p.customer_summary}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <DossierList
                        title="Expressed Interests"
                        items={p.expressed_interest}
                        empty="None recorded"
                      />
                      <DossierList
                        title="Unresolved Questions"
                        items={p.unresolved_questions}
                        empty="None detected"
                        highlight
                      />
                      <DossierList
                        title="Objections"
                        items={p.objections}
                        empty="None recorded"
                      />
                      <DossierList
                        title="Interaction Patterns"
                        items={p.interaction_patterns}
                        empty="Insufficient history"
                      />
                    </div>
                  </div>

                  {/* Right: Interpretation & Draft */}
                  <div className="lg:col-span-5 bg-[#F9FAFB] p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        {ins.is_fallback ? 'Fallback Recommendation' : 'AI Interpretation'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <ChannelTag channel={p.recommended_channel} />
                        <Badge tone="green">
                          {ACTION_LABELS[p.recommended_action] || p.recommended_action}
                        </Badge>
                      </div>
                    </div>

                    <p className="text-xs text-[#374151] leading-relaxed">
                      <strong>Supporting Reason:</strong> {p.reason}
                    </p>

                    <div className="rounded-md border border-[#E6E8EC] bg-white p-3 space-y-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        Suggested Follow-up Draft
                      </div>
                      <p className="text-xs text-[#111827] leading-relaxed whitespace-pre-line">
                        {p.message_draft}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] text-[#9CA3AF] truncate">
                          {p.confidence_note}
                        </span>
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => handleCopy(ins.id, p.message_draft)}
                        >
                          {copiedId === ins.id ? (
                            <Check className="h-3 w-3 text-[#0D7A5F]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedId === ins.id ? 'Copied' : 'Copy'}</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function DossierList({
  title,
  items,
  empty,
  highlight = false,
}: {
  title: string;
  items: string[];
  empty: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-md border p-2.5 ${
        highlight && items.length > 0
          ? 'border-[#FDE68A] bg-[#FFFBEB]/60'
          : 'border-[#E6E8EC] bg-[#F9FAFB]'
      }`}
    >
      <div className="text-[11px] font-semibold text-[#111827] mb-1">{title}</div>
      {items.length === 0 ? (
        <p className="text-[11px] text-[#9CA3AF]">{empty}</p>
      ) : (
        <ul className="space-y-0.5 list-disc list-inside text-[11px] text-[#4B5563]">
          {items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
