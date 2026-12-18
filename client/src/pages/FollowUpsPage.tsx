import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Edit3, Plus, XCircle } from 'lucide-react';
import { api, ApiError } from '../services/api';
import { FollowUp, FollowUpChannel, Lead } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime, formatToLocalDatetimeInput } from '../utils/format';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge, ChannelTag, DemoBadge } from '../components/ui/Badge';
import { Avatar, EmptyState, ErrorBanner, PageLoader } from '../components/ui/States';
import { Modal } from '../components/ui/Modal';
import { Input, Select, Textarea } from '../components/ui/FormControls';
import { CompleteFollowUpModal } from '../components/CompleteFollowUpModal';

type TabStatus = 'overdue' | 'upcoming' | 'completed' | 'cancelled' | 'all';

export function FollowUpsPage() {
  const { business } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<TabStatus>('all');
  const [channel, setChannel] = useState<'all' | FollowUpChannel>('all');
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FollowUp | null>(null);
  const [leadId, setLeadId] = useState('');
  const [title, setTitle] = useState('');
  const [fuChannel, setFuChannel] = useState<FollowUpChannel>('whatsapp');
  const [scheduledAt, setScheduledAt] = useState(formatToLocalDatetimeInput());
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [completeModal, setCompleteModal] = useState<{ id: string; title: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [fuRes, leadsRes] = await Promise.all([
        api.followUps.list({ status: tab, channel }),
        api.leads.list({ archived: 'active', limit: 100 }),
      ]);
      setFollowUps(fuRes.follow_ups);
      setLeads(leadsRes.leads);
      if (leadsRes.leads.length > 0 && !leadId) {
        setLeadId(leadsRes.leads[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load follow-ups.');
    } finally {
      setLoading(false);
    }
  }, [tab, channel]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditing(null);
    setTitle('');
    setNotes('');
    setFuChannel('whatsapp');
    setScheduledAt(formatToLocalDatetimeInput());
    if (leads.length > 0 && !leadId) setLeadId(leads[0].id);
    setModalOpen(true);
  };

  const openEditModal = (fu: FollowUp) => {
    setEditing(fu);
    setLeadId(fu.lead_id);
    setTitle(fu.title);
    setNotes(fu.notes || '');
    setFuChannel(fu.channel);
    setScheduledAt(formatToLocalDatetimeInput(fu.scheduled_at));
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !scheduledAt) return;
    setSubmitting(true);
    try {
      if (editing) {
        await api.followUps.update(editing.id, {
          title: title.trim(),
          notes: notes.trim(),
          channel: fuChannel,
          scheduled_at: new Date(scheduledAt).toISOString(),
        });
        showToast('Follow-up updated.');
      } else {
        await api.followUps.create({
          lead_id: leadId,
          title: title.trim(),
          notes: notes.trim(),
          channel: fuChannel,
          scheduled_at: new Date(scheduledAt).toISOString(),
        });
        showToast('Follow-up scheduled.');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to save follow-up.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    try {
      await api.followUps.cancel(id, { outcome: 'Cancelled from Follow-up Planner' });
      showToast('Follow-up cancelled.');
      loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to cancel follow-up.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#6B7280]">
          Manage upcoming outreach tasks, complete them with outcomes, and keep every customer reply
          under owner control.
        </p>
        <Button size="sm" onClick={openCreateModal} disabled={leads.length === 0}>
          <Plus className="h-3.5 w-3.5" />
          <span>Schedule Follow-up</span>
        </Button>
      </div>

      {/* Filter Toolbar */}
      <Card className="p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-md border border-[#E6E8EC] bg-[#F6F7F9] p-0.5">
          {(['all', 'overdue', 'upcoming', 'completed', 'cancelled'] as TabStatus[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`whitespace-nowrap rounded px-3 py-1 text-xs font-medium capitalize transition-colors ${
                tab === t ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value as 'all' | FollowUpChannel)}
          aria-label="Filter by channel"
          className="whitespace-nowrap rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#374151] focus:border-[#0D7A5F] focus:outline-none"
        >
          <option value="all">All Channels</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="call">Call</option>
          <option value="email">Email</option>
          <option value="meeting">Meeting</option>
          <option value="other">Other</option>
        </select>
      </Card>

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {loading ? (
        <PageLoader label="Loading follow-up planner..." />
      ) : followUps.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No follow-ups in this view"
          description="Schedule a follow-up task for an active enquiry so it appears in your planner and radar."
          action={
            leads.length > 0 ? (
              <Button size="sm" onClick={openCreateModal}>
                <Plus className="h-3.5 w-3.5" />
                <span>Schedule Follow-up</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-[#E6E8EC]">
            {followUps.map((fu) => {
              const isOverdue =
                fu.status === 'pending' && new Date(fu.scheduled_at).getTime() < Date.now();
              const stripe = isOverdue
                ? 'border-l-[#DC2626]'
                : fu.status === 'completed'
                  ? 'border-l-[#0D7A5F]'
                  : fu.status === 'pending'
                    ? 'border-l-[#D97706]'
                    : 'border-l-[#D0D5DD]';

              return (
                <div
                  key={fu.id}
                  className={`border-l-[3px] ${stripe} px-5 py-3.5 hover:bg-[#F9FAFB] transition-colors`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <Avatar name={fu.lead_name || 'Lead'} size="sm" />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-semibold text-[#111827]">{fu.title}</span>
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
                          {fu.lead_is_demo && <DemoBadge />}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6B7280]">
                          <span>
                            Lead:{' '}
                            <Link
                              to={`/leads/${fu.lead_id}`}
                              className="font-semibold text-[#0D7A5F] hover:underline"
                            >
                              {fu.lead_name}
                            </Link>
                          </span>
                          <span className="font-mono text-[11px]">
                            Scheduled: {formatDateTime(fu.scheduled_at, business?.timezone)}
                          </span>
                        </div>

                        {fu.notes && <p className="text-xs text-[#4B5563]">{fu.notes}</p>}
                        {fu.outcome && (
                          <div className="rounded border border-[#E6E8EC] bg-[#F6F7F9] px-2.5 py-1 text-xs text-[#111827] inline-block">
                            <strong>Outcome:</strong> {fu.outcome}
                          </div>
                        )}
                      </div>
                    </div>

                    {fu.status === 'pending' && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => openEditModal(fu)}
                          title="Edit follow-up"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="xs"
                          onClick={() => setCompleteModal({ id: fu.id, title: fu.title })}
                        >
                          Complete
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() => handleCancel(fu.id)}
                          title="Cancel follow-up"
                        >
                          <XCircle className="h-3.5 w-3.5 text-[#6B7280]" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Follow-up' : 'Schedule Follow-up'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editing && (
            <Select
              label="Lead *"
              value={leadId}
              onChange={(e) => setLeadId(e.target.value)}
              required
            >
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.interested_service || l.status})
                </option>
              ))}
            </Select>
          )}
          <Input
            label="Follow-up Title *"
            placeholder="e.g., Call to discuss payment options"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Channel"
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
              label="Date & Time *"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              required
            />
          </div>
          <Textarea
            label="Notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {editing ? 'Save Changes' : 'Schedule'}
            </Button>
          </div>
        </form>
      </Modal>

      <CompleteFollowUpModal
        open={Boolean(completeModal)}
        onClose={() => setCompleteModal(null)}
        followUpId={completeModal?.id || null}
        followUpTitle={completeModal?.title}
        onCompleted={loadData}
      />
    </div>
  );
}
