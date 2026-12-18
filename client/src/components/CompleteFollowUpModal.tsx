import React, { useEffect, useState } from 'react';
import { api, ApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Modal } from './ui/Modal';
import { Textarea } from './ui/FormControls';
import { Button } from './ui/Button';

export function CompleteFollowUpModal({
  open,
  onClose,
  followUpId,
  followUpTitle,
  onCompleted,
}: {
  open: boolean;
  onClose: () => void;
  followUpId: string | null;
  followUpTitle?: string;
  onCompleted: () => void;
}) {
  const { showToast } = useToast();
  const [outcome, setOutcome] = useState('');
  const [logInteraction, setLogInteraction] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setOutcome('');
      setLogInteraction(true);
      setError('');
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpId) return;
    if (!outcome.trim()) {
      setError('Please enter the outcome of this follow-up.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await api.followUps.complete(followUpId, {
        outcome: outcome.trim(),
        log_interaction: logInteraction,
      });
      showToast('Follow-up marked complete.');
      onCompleted();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to complete follow-up.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Complete Follow-up"
      subtitle={followUpTitle ? `Record outcome for "${followUpTitle}"` : undefined}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
            {error}
          </div>
        )}
        <Textarea
          label="Outcome *"
          rows={3}
          placeholder="What happened? e.g., Shared pricing sheet on WhatsApp; customer will confirm by Friday."
          value={outcome}
          onChange={(e) => setOutcome(e.target.value)}
          required
        />
        <label className="flex items-start gap-2.5 text-xs text-[#374151] cursor-pointer">
          <input
            type="checkbox"
            checked={logInteraction}
            onChange={(e) => setLogInteraction(e.target.checked)}
            className="mt-0.5 rounded border-[#D0D5DD] accent-[#0D7A5F] focus:ring-[#0D7A5F]/20"
          />
          <span>
            Also record this completed action as an outbound interaction in the lead's history timeline.
          </span>
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Mark Completed
          </Button>
        </div>
      </form>
    </Modal>
  );
}
