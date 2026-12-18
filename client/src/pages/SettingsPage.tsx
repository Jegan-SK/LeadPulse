import React, { useEffect, useState } from 'react';
import { Building2, Database, Radar, Sparkles, Trash2 } from 'lucide-react';
import { api, ApiError } from '../services/api';
import { CommunicationTone } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { Input, Select, Textarea } from '../components/ui/FormControls';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';

const TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Australia/Sydney',
];

const CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'SGD', 'AUD', 'CAD'];

type SettingsSection = 'profile' | 'radar' | 'ai' | 'sample';

export function SettingsPage() {
  const { business, setBusiness } = useAuth();
  const { showToast } = useToast();

  const [section, setSection] = useState<SettingsSection>('profile');

  const [name, setName] = useState(business?.name || '');
  const [industry, setIndustry] = useState(business?.industry || '');
  const [description, setDescription] = useState(business?.description || '');
  const [timezone, setTimezone] = useState(business?.timezone || 'UTC');
  const [currency, setCurrency] = useState(business?.currency || 'USD');
  const [preferredTone, setPreferredTone] = useState<CommunicationTone>(
    business?.preferred_tone || 'professional'
  );
  const [intervalDays, setIntervalDays] = useState(String(business?.follow_up_interval_days ?? 3));
  const [windowDays, setWindowDays] = useState(String(business?.upcoming_window_days ?? 3));

  const [demoCount, setDemoCount] = useState(0);
  const [realCount, setRealCount] = useState(0);
  const [aiStatus, setAiStatus] = useState<{ configured: boolean; model: string; mode: string } | null>(
    null
  );

  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingDemo, setDeletingDemo] = useState(false);

  const refreshDetails = async () => {
    try {
      const [bizRes, aiRes] = await Promise.all([api.business.get(), api.ai.status()]);
      const b = bizRes.business;
      setBusiness(b);
      setName(b.name);
      setIndustry(b.industry || '');
      setDescription(b.description || '');
      setTimezone(b.timezone);
      setCurrency(b.currency);
      setPreferredTone(b.preferred_tone);
      setIntervalDays(String(b.follow_up_interval_days));
      setWindowDays(String(b.upcoming_window_days));
      setDemoCount(b.demo_leads_count ?? 0);
      setRealCount(b.real_leads_count ?? 0);
      setAiStatus(aiRes);
    } catch {
      // Auth context already loaded initial business
    }
  };

  useEffect(() => {
    refreshDetails();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.business.update({
        name: name.trim(),
        industry: industry.trim(),
        description: description.trim(),
        timezone,
        currency,
        preferred_tone: preferredTone,
        follow_up_interval_days: Number(intervalDays),
        upcoming_window_days: Number(windowDays),
      });
      setBusiness(res.business);
      showToast('Workspace settings saved.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDemo = async () => {
    setDeletingDemo(true);
    try {
      const res = await api.business.deleteDemoData();
      showToast(`Removed ${res.deleted_leads_count} sample demo leads.`);
      setConfirmDeleteOpen(false);
      await refreshDetails();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to delete sample data.', 'error');
    } finally {
      setDeletingDemo(false);
    }
  };

  const navItems: Array<{
    id: SettingsSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'profile', label: 'Business Profile', icon: Building2 },
    { id: 'radar', label: 'Radar & Tone Rules', icon: Radar },
    { id: 'ai', label: 'AI Integration', icon: Sparkles },
    { id: 'sample', label: 'Sample Data', icon: Database },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start max-w-5xl">
      {/* Left Settings Section Navigation */}
      <Card className="lg:col-span-3 p-2">
        <nav className="flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#0B1220] text-white'
                    : 'text-[#4B5563] hover:bg-[#F6F7F9] hover:text-[#111827]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </Card>

      {/* Right Settings Content */}
      <div className="lg:col-span-9 space-y-5">
        {(section === 'profile' || section === 'radar') && (
          <form onSubmit={handleSave} className="space-y-5">
            {section === 'profile' && (
              <Card>
                <CardHeader
                  title="Business Profile"
                  subtitle="Used to contextualize AI follow-up drafts, currency formatting, and timezones."
                />
                <CardBody className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Business Name *"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                    <Input
                      label="Industry"
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      placeholder="e.g., Consulting, Coaching, Agency"
                    />
                  </div>
                  <Textarea
                    label="Business Description"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Briefly describe your products or services..."
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Select
                      label="Business Timezone"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                    >
                      {TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </Select>
                    <Select
                      label="Default Currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </div>
                </CardBody>
              </Card>
            )}

            {section === 'radar' && (
              <Card>
                <CardHeader
                  title="Radar Timing & Communication Defaults"
                  subtitle="Controls when uncontacted enquiries become Stale Leads and default draft tone."
                />
                <CardBody className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Input
                      label="Stale Lead Interval (days)"
                      type="number"
                      min={1}
                      max={90}
                      value={intervalDays}
                      onChange={(e) => setIntervalDays(e.target.value)}
                    />
                    <Input
                      label="Upcoming Window (days)"
                      type="number"
                      min={1}
                      max={30}
                      value={windowDays}
                      onChange={(e) => setWindowDays(e.target.value)}
                    />
                    <Select
                      label="Default Draft Tone"
                      value={preferredTone}
                      onChange={(e) => setPreferredTone(e.target.value as CommunicationTone)}
                    >
                      <option value="professional">Professional</option>
                      <option value="friendly">Friendly</option>
                      <option value="concise">Concise</option>
                      <option value="persuasive">Persuasive</option>
                    </Select>
                  </div>
                </CardBody>
              </Card>
            )}

            <div className="flex justify-end">
              <Button type="submit" size="sm" loading={saving}>
                Save Changes
              </Button>
            </div>
          </form>
        )}

        {section === 'ai' && (
          <Card>
            <CardHeader
              title="Google Gemini AI Configuration"
              subtitle="Server-side integration with Zod schema validation"
              action={
                aiStatus && (
                  <Badge tone={aiStatus.configured ? 'green' : 'amber'} dot>
                    {aiStatus.configured ? 'Gemini Connected' : 'Fallback Mode'}
                  </Badge>
                )
              }
            />
            <CardBody className="space-y-3 text-xs text-[#4B5563]">
              <p>
                API credentials are stored strictly on the backend server environment and are never
                bundled into frontend assets.
              </p>
              {aiStatus && !aiStatus.configured && (
                <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[#92400E]">
                  The server Gemini API key is currently empty in <code>server/.env</code>. LeadPulse
                  runs a deterministic rule-based summary fallback until you add a valid key and
                  restart the backend server.
                </div>
              )}
              {aiStatus?.configured && (
                <div className="rounded-md border border-[#BDE4D9] bg-[#ECFDF5]/60 px-3.5 py-2.5 text-[#065F46]">
                  Connected to model <code className="font-mono">{aiStatus.model}</code>.
                </div>
              )}
            </CardBody>
          </Card>
        )}

        {section === 'sample' && (
          <Card>
            <CardHeader
              title="Sample Demo Data Management"
              subtitle="Fictional sample leads are isolated with is_demo = TRUE"
            />
            <CardBody className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-[#4B5563] space-y-1">
                <p>
                  Active workspace contains{' '}
                  <strong className="font-mono text-[#111827]">{demoCount}</strong> sample leads and{' '}
                  <strong className="font-mono text-[#111827]">{realCount}</strong> real leads.
                </p>
                <p className="text-[#9CA3AF]">
                  Deleting sample data permanently removes only demo leads while preserving your real
                  customer records.
                </p>
              </div>
              <Button
                variant="danger"
                size="sm"
                disabled={demoCount === 0}
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove Sample Data</span>
              </Button>
            </CardBody>
          </Card>
        )}
      </div>

      <Modal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Remove all sample demo leads?"
        subtitle="This permanently deletes fictional demo leads, along with their sample interactions, follow-ups, and AI insights."
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={() => setConfirmDeleteOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" loading={deletingDemo} onClick={handleDeleteDemo}>
            Yes, Remove Sample Data
          </Button>
        </div>
      </Modal>
    </div>
  );
}
