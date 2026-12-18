import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarClock,
  Check,
  Copy,
  Edit3,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import {
  AiAnalysisPayload,
  AiMessageDraftPayload,
  CommunicationTone,
  FollowUpChannel,
  InteractionDirection,
  InteractionType,
  LeadDetailResponse,
  LeadStatus,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  ACTION_LABELS,
  formatCurrency,
  formatDateTime,
  formatRelativeTime,
  formatToLocalDatetimeInput,
} from '../utils/format';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import {
  Badge,
  ChannelTag,
  DemoBadge,
  PriorityBadge,
  PriorityMeter,
  StatusBadge,
} from '../components/ui/Badge';
import { Avatar, ErrorBanner, PageLoader } from '../components/ui/States';
import { Modal } from '../components/ui/Modal';
import { Input, Select, Textarea } from '../components/ui/FormControls';
import { LeadFormModal } from '../components/LeadFormModal';
import { CompleteFollowUpModal } from '../components/CompleteFollowUpModal';

type ActivityTab = 'interactions' | 'follow_ups' | 'ai_history';

export function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { business } = useAuth();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<LeadDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<ActivityTab>('interactions');

  // Modals
  const [editLeadOpen, setEditLeadOpen] = useState(false);
  const [ixModalOpen, setIxModalOpen] = useState(false);
  const [fuModalOpen, setFuModalOpen] = useState(false);
  const [completeModal, setCompleteModal] = useState<{ id: string; title: string } | null>(null);

  // Interaction form
  const [ixType, setIxType] = useState<InteractionType>('whatsapp');
  const [ixDirection, setIxDirection] = useState<InteractionDirection>('outbound');
  const [ixSummary, setIxSummary] = useState('');
  const [ixOccurredAt, setIxOccurredAt] = useState('');
  const [ixSubmitting, setIxSubmitting] = useState(false);

  // Follow-up form
  const [fuTitle, setFuTitle] = useState('');
  const [fuChannel, setFuChannel] = useState<FollowUpChannel>('whatsapp');
  const [fuScheduledAt, setFuScheduledAt] = useState(formatToLocalDatetimeInput());
  const [fuNotes, setFuNotes] = useState('');
  const [fuSubmitting, setFuSubmitting] = useState(false);

  // AI analysis & message generator state
  const [analyzing, setAnalyzing] = useState(false);
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [recordingSent, setRecordingSent] = useState(false);
  const [draftTone, setDraftTone] = useState<CommunicationTone>(
    business?.preferred_tone || 'professional'
  );
  const [draftChannel, setDraftChannel] = useState<FollowUpChannel>('whatsapp');
  const [draftText, setDraftText] = useState('');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftMeta, setDraftMeta] = useState<{ isFallback?: boolean; rationale?: string } | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.leads.detail(id);
      setDetail(res);
      const latestAnalysis = res.ai_insights.find((i) => i.insight_type === 'lead_analysis');
      const latestDraft = res.ai_insights.find((i) => i.insight_type === 'message_draft');
      if (latestDraft) {
        const p = latestDraft.analysis_payload as AiMessageDraftPayload;
        setDraftText(p.message_draft);
        setDraftSubject(p.subject || '');
        setDraftChannel(p.channel);
        setDraftTone(p.tone);
        setDraftMeta({ isFallback: latestDraft.is_fallback, rationale: p.rationale });
      } else if (latestAnalysis) {
        const p = latestAnalysis.analysis_payload as AiAnalysisPayload;
        setDraftText(p.message_draft);
        setDraftChannel(p.recommended_channel);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load lead profile.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleStatusChange = async (newStatus: LeadStatus) => {
    if (!detail) return;
    try {
      await api.leads.update(detail.lead.id, { status: newStatus });
      showToast('Lead status updated.');
      loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleArchiveToggle = async () => {
    if (!detail) return;
    try {
      if (detail.lead.archived_at) {
        await api.leads.restore(detail.lead.id);
        showToast('Lead restored.');
      } else {
        await api.leads.archive(detail.lead.id);
        showToast('Lead archived.');
      }
      loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Action failed.', 'error');
    }
  };

  const handleCreateInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !ixSummary.trim()) return;
    setIxSubmitting(true);
    try {
      await api.interactions.create(detail.lead.id, {
        interaction_type: ixType,
        direction: ixDirection,
        summary: ixSummary.trim(),
        occurred_at: ixOccurredAt ? new Date(ixOccurredAt).toISOString() : undefined,
      });
      showToast('Past interaction recorded.');
      setIxSummary('');
      setIxOccurredAt('');
      setIxModalOpen(false);
      setActiveTab('interactions');
      loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to record interaction.', 'error');
    } finally {
      setIxSubmitting(false);
    }
  };

  const handleCreateFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !fuTitle.trim() || !fuScheduledAt) return;
    setFuSubmitting(true);
    try {
      await api.followUps.create({
        lead_id: detail.lead.id,
        title: fuTitle.trim(),
        channel: fuChannel,
        scheduled_at: new Date(fuScheduledAt).toISOString(),
        notes: fuNotes.trim(),
      });
      showToast('Follow-up scheduled.');
      setFuTitle('');
      setFuNotes('');
      setFuModalOpen(false);
      setActiveTab('follow_ups');
      loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to schedule follow-up.', 'error');
    } finally {
      setFuSubmitting(false);
    }
  };

  const handleCancelFollowUp = async (followUpId: string) => {
    try {
      await api.followUps.cancel(followUpId, { outcome: 'Cancelled from lead workspace' });
      showToast('Follow-up cancelled.');
      loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to cancel follow-up.', 'error');
    }
  };

  const handleRunAnalysis = async () => {
    if (!detail) return;
    setAnalyzing(true);
    try {
      const res = await api.ai.analyzeLead(detail.lead.id);
      const payload = res.insight.analysis_payload as AiAnalysisPayload;
      setDraftText(payload.message_draft);
      setDraftChannel(payload.recommended_channel);
      showToast(
        res.insight.is_fallback
          ? 'Rule-based fallback analysis generated (server Gemini key not configured).'
          : 'Gemini AI analysis completed and saved.'
      );
      loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'AI analysis failed.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerateDraft = async () => {
    if (!detail) return;
    setGeneratingDraft(true);
    try {
      const latestAnalysis = detail.ai_insights.find((i) => i.insight_type === 'lead_analysis');
      const recommendedAction = (latestAnalysis?.analysis_payload as AiAnalysisPayload | undefined)
        ?.recommended_action;
      const res = await api.ai.generateDraft(detail.lead.id, {
        tone: draftTone,
        channel: draftChannel,
        recommended_action: recommendedAction,
      });
      const payload = res.insight.analysis_payload as AiMessageDraftPayload;
      setDraftText(payload.message_draft);
      setDraftSubject(payload.subject || '');
      setDraftMeta({ isFallback: res.insight.is_fallback, rationale: payload.rationale });
      setDetail((prev) =>
        prev ? { ...prev, ai_insights: [res.insight, ...prev.ai_insights] } : prev
      );
      showToast('Follow-up message draft generated.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to generate draft.', 'error');
    } finally {
      setGeneratingDraft(false);
    }
  };

  const handleCopyDraft = async () => {
    if (!draftText.trim()) return;
    try {
      await navigator.clipboard.writeText(draftText);
      setCopied(true);
      showToast('Message copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Copy failed — please select and copy manually.', 'error');
    }
  };

  const handleRecordSent = async () => {
    if (!detail || !draftText.trim()) return;
    setRecordingSent(true);
    try {
      await api.ai.recordSent(detail.lead.id, {
        channel: draftChannel,
        message: draftText.trim(),
      });
      showToast('Recorded sent message as an outbound interaction.');
      setActiveTab('interactions');
      loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to record sent message.', 'error');
    } finally {
      setRecordingSent(false);
    }
  };

  if (loading) return <PageLoader label="Loading customer workspace..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadDetail} />;
  if (!detail) return null;

  const { lead, priority, interactions, follow_ups, ai_insights } = detail;
  const latestAnalysisInsight = ai_insights.find((i) => i.insight_type === 'lead_analysis');
  const latestAnalysis = latestAnalysisInsight?.analysis_payload as AiAnalysisPayload | undefined;
  const pendingFollowUpsCount = follow_ups.filter((f) => f.status === 'pending').length;

  return (
    <div className="space-y-5">
      {/* Compact Header Action Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-lg border border-[#E6E8EC] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-start gap-3.5 min-w-0">
          <Avatar name={lead.name} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/leads"
                className="text-xs text-[#6B7280] hover:text-[#111827] inline-flex items-center gap-1"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>Leads</span>
              </Link>
              <span className="text-[#D0D5DD]">/</span>
              <h2 className="font-display text-lg font-bold text-[#111827] truncate">{lead.name}</h2>
              {lead.is_demo && <DemoBadge />}
              {lead.archived_at && <Badge tone="neutral">Archived</Badge>}
              <StatusBadge status={lead.status} />
              <PriorityBadge level={priority.level} score={priority.score} />
            </div>
            <p className="mt-1 text-xs text-[#6B7280]">
              {lead.interested_service || 'General enquiry'} · Source: {lead.source} ·{' '}
              <span className="font-mono font-medium text-[#111827]">
                {formatCurrency(lead.estimated_value, business?.currency)}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Lead status"
            value={lead.status}
            onChange={(e) => handleStatusChange(e.target.value as LeadStatus)}
            className="rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] focus:border-[#0D7A5F] focus:outline-none"
          >
            <option value="new">Status: New</option>
            <option value="contacted">Status: Contacted</option>
            <option value="interested">Status: Interested</option>
            <option value="on_hold">Status: On Hold</option>
            <option value="converted">Status: Converted</option>
            <option value="lost">Status: Lost</option>
          </select>

          <Button size="sm" variant="outline" onClick={() => setIxModalOpen(true)}>
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span>Log Interaction</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setFuScheduledAt(formatToLocalDatetimeInput());
              setFuModalOpen(true);
            }}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            <span>Schedule</span>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditLeadOpen(true)} title="Edit Lead">
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={handleArchiveToggle}
            title={lead.archived_at ? 'Restore Lead' : 'Archive Lead'}
          >
            {lead.archived_at ? (
              <ArchiveRestore className="h-3.5 w-3.5" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>

      {/* 2-Column Asymmetric Profile Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Record & Priority Sidebar (4 cols) */}
        <div className="lg:col-span-4 space-y-5">
          {/* Customer Record Key-Value Ledger */}
          <Card>
            <CardHeader title="Customer Record" subtitle="Contact & enquiry attributes" />
            <div className="divide-y divide-[#F1F3F6] text-xs">
              <RecordRow label="Email" value={lead.email || '—'} />
              <RecordRow label="Phone" value={lead.phone || '—'} mono />
              <RecordRow label="Source" value={lead.source} />
              <RecordRow label="Service" value={lead.interested_service || '—'} />
              <RecordRow
                label="Est. Value"
                value={formatCurrency(lead.estimated_value, business?.currency)}
                mono
              />
              <RecordRow
                label="Created"
                value={formatDateTime(lead.created_at, business?.timezone)}
              />
            </div>
            {lead.notes && (
              <div className="border-t border-[#E6E8EC] px-5 py-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Owner Notes
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#374151] whitespace-pre-line">
                  {lead.notes}
                </p>
              </div>
            )}
          </Card>

          {/* Explainable Priority Breakdown */}
          <Card>
            <CardHeader
              title="Priority Breakdown"
              action={<PriorityMeter level={priority.level} score={priority.score} />}
            />
            <CardBody className="space-y-3">
              <div className="space-y-2">
                {priority.reasons.map((r, idx) => (
                  <div
                    key={`${r.code}-${idx}`}
                    className="rounded-md border border-[#E6E8EC] bg-[#F9FAFB] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold text-[#111827]">
                      <span>{r.label}</span>
                      {r.points > 0 && (
                        <span className="font-mono text-[#0A634D] tabular-nums">+{r.points}</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#6B7280] leading-snug">{r.evidence}</p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] leading-relaxed text-[#9CA3AF] border-t border-[#F1F3F6] pt-2.5">
                {priority.disclaimer}
              </p>
            </CardBody>
          </Card>
        </div>

        {/* Right Primary Workspace (8 cols) */}
        <div className="lg:col-span-8 space-y-5">
          {/* Unified AI Customer Context & Message Composer */}
          <Card>
            <CardHeader
              title={
                <span className="inline-flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#0D7A5F]" />
                  <span>AI Customer Intelligence &amp; Follow-up Composer</span>
                </span>
              }
              subtitle="Recorded facts are separated from AI recommendations"
              action={
                <Button size="xs" onClick={handleRunAnalysis} loading={analyzing}>
                  <RefreshCw className="h-3 w-3" />
                  <span>{latestAnalysis ? 'Re-analyze Lead' : 'Analyze Lead'}</span>
                </Button>
              }
            />

            <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-[#E6E8EC]">
              {/* Left side: Grounded Analysis */}
              <div className="xl:col-span-6 p-5 space-y-3.5">
                {!latestAnalysis ? (
                  <div className="rounded-md border border-dashed border-[#D0D5DD] bg-[#F9FAFB] p-6 text-center space-y-2">
                    <p className="text-xs font-medium text-[#374151]">
                      No customer analysis saved yet.
                    </p>
                    <p className="text-[11px] text-[#6B7280]">
                      Click <strong>Analyze Lead</strong> to summarize recorded enquiries, surface
                      unresolved questions, and recommend the next follow-up channel.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone={latestAnalysisInsight?.is_fallback ? 'amber' : 'green'} dot>
                        {latestAnalysisInsight?.is_fallback
                          ? 'Fallback Rule Engine (Not Live Gemini)'
                          : `Gemini AI (${latestAnalysisInsight?.model_name})`}
                      </Badge>
                      <span className="font-mono text-[10px] text-[#9CA3AF]">
                        {formatRelativeTime(latestAnalysisInsight?.created_at)}
                      </span>
                    </div>

                    <div className="rounded-md border border-[#E6E8EC] bg-[#F9FAFB] p-3 space-y-1">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        Recorded Customer Summary
                      </div>
                      <p className="text-xs text-[#111827] leading-relaxed">
                        {latestAnalysis.customer_summary}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <SignalBox
                        title="Expressed Interests"
                        items={latestAnalysis.expressed_interest}
                        empty="None recorded"
                      />
                      <SignalBox
                        title="Unresolved Questions"
                        items={latestAnalysis.unresolved_questions}
                        empty="None detected"
                        highlight
                      />
                      <SignalBox
                        title="Objections"
                        items={latestAnalysis.objections}
                        empty="None recorded"
                      />
                      <SignalBox
                        title="Patterns"
                        items={latestAnalysis.interaction_patterns}
                        empty="Sparse history"
                      />
                    </div>

                    <div className="rounded-md border border-[#BDE4D9] bg-[#ECFDF5]/60 p-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#065F46]">
                          Next:{' '}
                          {ACTION_LABELS[latestAnalysis.recommended_action] ||
                            latestAnalysis.recommended_action}
                        </span>
                        <ChannelTag channel={latestAnalysis.recommended_channel} />
                      </div>
                      <p className="text-xs text-[#065F46]/90 leading-snug">
                        {latestAnalysis.reason}
                      </p>
                      <p className="text-[10px] text-[#047857]/80 pt-1">
                        {latestAnalysis.confidence_note}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* Right side: Contextual Message Composer */}
              <div className="xl:col-span-6 p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111827]">
                    Follow-up Message Composer
                  </span>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={handleGenerateDraft}
                    loading={generatingDraft}
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{draftText ? 'Regenerate' : 'Generate Draft'}</span>
                  </Button>
                </div>

                {/* Tone pills + Channel select */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex max-w-full overflow-x-auto rounded-md border border-[#E6E8EC] bg-[#F6F7F9] p-0.5">
                      {(['professional', 'friendly', 'concise', 'persuasive'] as CommunicationTone[]).map(
                        (tone) => (
                          <button
                            key={tone}
                            type="button"
                            onClick={() => setDraftTone(tone)}
                            className={`rounded px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                              draftTone === tone
                                ? 'bg-white text-[#111827] shadow-sm'
                                : 'text-[#6B7280] hover:text-[#111827]'
                            }`}
                          >
                            {tone}
                          </button>
                        )
                      )}
                    </div>

                    <select
                      aria-label="Channel"
                      value={draftChannel}
                      onChange={(e) => setDraftChannel(e.target.value as FollowUpChannel)}
                      className="rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1 text-xs text-[#374151] focus:border-[#0D7A5F] focus:outline-none"
                    >
                      <option value="whatsapp">WhatsApp</option>
                      <option value="email">Email</option>
                      <option value="call">Call Script</option>
                      <option value="meeting">Meeting Follow-up</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                {draftChannel === 'email' && (
                  <Input
                    label="Email Subject"
                    value={draftSubject}
                    onChange={(e) => setDraftSubject(e.target.value)}
                    placeholder="Subject line..."
                  />
                )}

                <Textarea
                  rows={6}
                  placeholder="Click 'Generate Draft' or compose your personalized follow-up..."
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                />

                {draftMeta?.rationale && (
                  <p className="text-[11px] text-[#6B7280]">{draftMeta.rationale}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#6B7280]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0D7A5F]" />
                    <span>Manual sending only</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={!draftText.trim()}
                      onClick={handleCopyDraft}
                    >
                      {copied ? (
                        <Check className="h-3 w-3 text-[#0D7A5F]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      disabled={!draftText.trim()}
                      loading={recordingSent}
                      onClick={handleRecordSent}
                    >
                      <Send className="h-3 w-3" />
                      <span>Record as Sent</span>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* Segmented Timeline & Schedule Workspace */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E8EC] px-5 py-3">
              <div className="inline-flex max-w-full overflow-x-auto rounded-md border border-[#E6E8EC] bg-[#F6F7F9] p-0.5">
                <TabButton
                  active={activeTab === 'interactions'}
                  onClick={() => setActiveTab('interactions')}
                  label={`Past Interactions (${interactions.length})`}
                />
                <TabButton
                  active={activeTab === 'follow_ups'}
                  onClick={() => setActiveTab('follow_ups')}
                  label={`Scheduled Follow-ups (${pendingFollowUpsCount} open / ${follow_ups.length})`}
                />
                <TabButton
                  active={activeTab === 'ai_history'}
                  onClick={() => setActiveTab('ai_history')}
                  label={`AI History (${ai_insights.length})`}
                />
              </div>

              {activeTab === 'interactions' && (
                <Button size="xs" onClick={() => setIxModalOpen(true)}>
                  <Plus className="h-3 w-3" />
                  <span>Log Interaction</span>
                </Button>
              )}
              {activeTab === 'follow_ups' && (
                <Button
                  size="xs"
                  onClick={() => {
                    setFuScheduledAt(formatToLocalDatetimeInput());
                    setFuModalOpen(true);
                  }}
                >
                  <Plus className="h-3 w-3" />
                  <span>Schedule Follow-up</span>
                </Button>
              )}
            </div>

            <CardBody>
              {activeTab === 'interactions' && (
                <>
                  {interactions.length === 0 ? (
                    <p className="text-xs text-[#6B7280] py-6 text-center">
                      No past interactions recorded yet. Use <strong>Log Interaction</strong> to add a
                      call, WhatsApp reply, email, or note.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {interactions.map((ix) => (
                        <div key={ix.id} className="relative pl-5 border-l-2 border-[#E6E8EC] pb-1">
                          <span
                            className={`absolute -left-[5px] top-1.5 h-2 w-2 rounded-full ${
                              ix.direction === 'inbound'
                                ? 'bg-[#2563EB]'
                                : ix.direction === 'outbound'
                                  ? 'bg-[#0D7A5F]'
                                  : 'bg-[#9CA3AF]'
                            }`}
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <ChannelTag channel={ix.interaction_type} />
                              <Badge
                                tone={
                                  ix.direction === 'inbound'
                                    ? 'blue'
                                    : ix.direction === 'outbound'
                                      ? 'green'
                                      : 'neutral'
                                }
                              >
                                {ix.direction}
                              </Badge>
                            </div>
                            <span className="font-mono text-[11px] text-[#6B7280]">
                              {formatDateTime(ix.occurred_at, business?.timezone)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[13px] text-[#111827] leading-relaxed">
                            {ix.summary}
                          </p>
                          {ix.recorded_by_name && (
                            <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                              Recorded by {ix.recorded_by_name}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {activeTab === 'follow_ups' && (
                <>
                  {follow_ups.length === 0 ? (
                    <p className="text-xs text-[#6B7280] py-6 text-center">
                      No follow-ups scheduled for this lead. Future planned actions stay separate from
                      past interactions.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {follow_ups.map((fu) => {
                        const isOverdue =
                          fu.status === 'pending' &&
                          new Date(fu.scheduled_at).getTime() < Date.now();
                        return (
                          <div
                            key={fu.id}
                            className={`rounded-md border p-3.5 space-y-2 ${
                              isOverdue
                                ? 'border-[#FECACA] bg-[#FEF2F2]/40'
                                : 'border-[#E6E8EC] bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[13px] font-semibold text-[#111827]">
                                    {fu.title}
                                  </span>
                                  <Badge
                                    tone={
                                      fu.status === 'completed'
                                        ? 'green'
                                        : isOverdue
                                          ? 'red'
                                          : fu.status === 'cancelled'
                                            ? 'neutral'
                                            : 'amber'
                                    }
                                    dot
                                    className="capitalize"
                                  >
                                    {isOverdue ? 'Overdue' : fu.status}
                                  </Badge>
                                  <ChannelTag channel={fu.channel} />
                                </div>
                                <div className="mt-1 font-mono text-[11px] text-[#6B7280]">
                                  Due: {formatDateTime(fu.scheduled_at, business?.timezone)}
                                </div>
                              </div>
                              {fu.status === 'pending' && (
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    size="xs"
                                    onClick={() => setCompleteModal({ id: fu.id, title: fu.title })}
                                  >
                                    Complete
                                  </Button>
                                  <Button
                                    size="xs"
                                    variant="ghost"
                                    onClick={() => handleCancelFollowUp(fu.id)}
                                    title="Cancel follow-up"
                                  >
                                    <XCircle className="h-3.5 w-3.5 text-[#6B7280]" />
                                  </Button>
                                </div>
                              )}
                            </div>
                            {fu.notes && <p className="text-xs text-[#4B5563]">{fu.notes}</p>}
                            {fu.outcome && (
                              <p className="text-xs text-[#111827] bg-[#F6F7F9] rounded px-2.5 py-1.5 border border-[#E6E8EC]">
                                <strong>Outcome:</strong> {fu.outcome}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {activeTab === 'ai_history' && (
                <>
                  {ai_insights.length === 0 ? (
                    <p className="text-xs text-[#6B7280] py-6 text-center">
                      No AI analyses or message drafts saved for this lead yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {ai_insights.map((ins) => (
                        <div
                          key={ins.id}
                          className="rounded-md border border-[#E6E8EC] bg-[#F9FAFB] p-3 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Badge tone="neutral">
                                {ins.insight_type === 'lead_analysis'
                                  ? 'Lead Analysis'
                                  : 'Message Draft'}
                              </Badge>
                              <Badge tone={ins.is_fallback ? 'amber' : 'green'}>
                                {ins.is_fallback ? 'Fallback' : ins.model_name}
                              </Badge>
                            </div>
                            <span className="font-mono text-[10px] text-[#6B7280]">
                              {formatDateTime(ins.created_at, business?.timezone)}
                            </span>
                          </div>
                          <p className="text-[#374151]">
                            {ins.insight_type === 'lead_analysis'
                              ? (ins.analysis_payload as AiAnalysisPayload).customer_summary
                              : (ins.analysis_payload as AiMessageDraftPayload).message_draft}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Edit Lead Modal */}
      <LeadFormModal
        open={editLeadOpen}
        onClose={() => setEditLeadOpen(false)}
        lead={lead}
        onSaved={() => loadDetail()}
      />

      {/* Log Past Interaction Modal */}
      <Modal
        open={ixModalOpen}
        onClose={() => setIxModalOpen(false)}
        title={`Log Interaction — ${lead.name}`}
        subtitle="Record an interaction that has already occurred."
      >
        <form onSubmit={handleCreateInteraction} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Channel / Type"
              value={ixType}
              onChange={(e) => setIxType(e.target.value as InteractionType)}
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="call">Call</option>
              <option value="email">Email</option>
              <option value="meeting">Meeting</option>
              <option value="note">Internal Note</option>
              <option value="other">Other</option>
            </Select>
            <Select
              label="Direction"
              value={ixDirection}
              onChange={(e) => setIxDirection(e.target.value as InteractionDirection)}
            >
              <option value="inbound">Inbound (Customer)</option>
              <option value="outbound">Outbound (Business)</option>
              <option value="internal">Internal Note</option>
            </Select>
          </div>
          <Input
            label="Occurred At (optional, defaults to now)"
            type="datetime-local"
            value={ixOccurredAt}
            onChange={(e) => setIxOccurredAt(e.target.value)}
          />
          <Textarea
            label="Interaction Summary *"
            rows={4}
            placeholder="Summarize what the customer asked, requested, or agreed to..."
            value={ixSummary}
            onChange={(e) => setIxSummary(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIxModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={ixSubmitting}>
              Save Interaction
            </Button>
          </div>
        </form>
      </Modal>

      {/* Schedule Future Follow-up Modal */}
      <Modal
        open={fuModalOpen}
        onClose={() => setFuModalOpen(false)}
        title={`Schedule Follow-up — ${lead.name}`}
        subtitle="Plan a future follow-up action."
      >
        <form onSubmit={handleCreateFollowUp} className="space-y-4">
          <Input
            label="Action Title *"
            placeholder="e.g., Send pricing breakdown & payment terms"
            value={fuTitle}
            onChange={(e) => setFuTitle(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Planned Channel"
              value={fuChannel}
              onChange={(e) => setFuChannel(e.target.value as FollowUpChannel)}
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="call">Call</option>
              <option value="email">Email</option>
              <option value="meeting">Meeting</option>
              <option value="other">Other</option>
            </Select>
            <Input
              label="Scheduled Date & Time *"
              type="datetime-local"
              value={fuScheduledAt}
              onChange={(e) => setFuScheduledAt(e.target.value)}
              required
            />
          </div>
          <Textarea
            label="Preparation Notes"
            rows={3}
            placeholder="Key questions to address..."
            value={fuNotes}
            onChange={(e) => setFuNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setFuModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={fuSubmitting}>
              Schedule Follow-up
            </Button>
          </div>
        </form>
      </Modal>

      <CompleteFollowUpModal
        open={Boolean(completeModal)}
        onClose={() => setCompleteModal(null)}
        followUpId={completeModal?.id || null}
        followUpTitle={completeModal?.title}
        onCompleted={loadDetail}
      />
    </div>
  );
}

function RecordRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-2.5">
      <span className="text-[#6B7280] shrink-0">{label}</span>
      <span
        className={`text-right text-[#111827] font-medium truncate ${
          mono ? 'font-mono tabular-nums' : ''
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function SignalBox({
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
          : 'border-[#E6E8EC] bg-white'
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

function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`whitespace-nowrap rounded px-3 py-1 text-xs font-medium transition-colors ${
        active ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280] hover:text-[#111827]'
      }`}
    >
      {label}
    </button>
  );
}
