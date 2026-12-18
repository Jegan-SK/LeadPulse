import React, { useEffect, useState } from 'react';
import { Lead, LeadStatus } from '../types';
import { api, ApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Modal } from './ui/Modal';
import { Input, Select, Textarea } from './ui/FormControls';
import { Button } from './ui/Button';

const SOURCES = [
  'WhatsApp',
  'Website Form',
  'Referral',
  'Instagram',
  'LinkedIn',
  'Google Search',
  'Walk-in / Event',
  'Phone Call',
  'other',
];

const STATUSES: Array<{ value: LeadStatus; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'interested', label: 'Interested' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'converted', label: 'Converted' },
  { value: 'lost', label: 'Lost' },
];

export function LeadFormModal({
  open,
  onClose,
  lead,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  lead?: Lead | null;
  onSaved: (saved: Lead) => void;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('WhatsApp');
  const [interestedService, setInterestedService] = useState('');
  const [status, setStatus] = useState<LeadStatus>('new');
  const [estimatedValue, setEstimatedValue] = useState('0');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      setName(lead?.name || '');
      setEmail(lead?.email || '');
      setPhone(lead?.phone || '');
      setSource(lead?.source || 'WhatsApp');
      setInterestedService(lead?.interested_service || '');
      setStatus(lead?.status || 'new');
      setEstimatedValue(lead ? String(lead.estimated_value ?? 0) : '0');
      setNotes(lead?.notes || '');
    }
  }, [open, lead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Lead name is required.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        source,
        interested_service: interestedService.trim(),
        status,
        estimated_value: Number(estimatedValue) || 0,
        notes: notes.trim(),
      };

      const res = lead
        ? await api.leads.update(lead.id, payload)
        : await api.leads.create(payload);

      showToast(lead ? 'Lead updated.' : 'Lead added to workspace.');
      onSaved(res.lead);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save lead.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={lead ? `Edit ${lead.name}` : 'Add New Lead'}
      subtitle="Capture customer enquiry details to track interactions and follow-ups."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <Input
          label="Customer Name *"
          placeholder="e.g., Priya Deshmukh"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Email"
            type="email"
            placeholder="customer@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label="Phone / WhatsApp"
            placeholder="+91-98200-11202"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select label="Lead Source" value={source} onChange={(e) => setSource(e.target.value)}>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {s === 'other' ? 'Other' : s}
              </option>
            ))}
          </Select>

          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as LeadStatus)}
          >
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Interested Product / Service"
            placeholder="e.g., Team Onboarding Workshop"
            value={interestedService}
            onChange={(e) => setInterestedService(e.target.value)}
          />
          <Input
            label="Estimated Value"
            type="number"
            min="0"
            step="1"
            value={estimatedValue}
            onChange={(e) => setEstimatedValue(e.target.value)}
          />
        </div>

        <Textarea
          label="Context & Notes"
          rows={3}
          placeholder="Key requirements, enquiry context, or constraints..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            {lead ? 'Save Changes' : 'Create Lead'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
