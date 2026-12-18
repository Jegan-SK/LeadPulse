import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Edit3,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import { Lead, LeadStatus } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatRelativeTime, STATUS_LABELS } from '../utils/format';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ChannelTag, DemoBadge, PriorityMeter, StatusBadge } from '../components/ui/Badge';
import { Avatar, EmptyState, ErrorBanner, PageLoader } from '../components/ui/States';
import { LeadFormModal } from '../components/LeadFormModal';

type SortKey = 'name' | 'service' | 'status' | 'priority' | 'last_interaction' | 'value';
type SortDir = 'asc' | 'desc';

const STATUS_TABS: Array<'all' | LeadStatus> = [
  'all',
  'new',
  'contacted',
  'interested',
  'on_hold',
  'converted',
  'lost',
];

export function LeadsPage() {
  const { business } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [archivedFilter, setArchivedFilter] = useState<'active' | 'archived'>('active');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'real' | 'demo'>('all');

  const [sortKey, setSortKey] = useState<SortKey>('priority');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.leads.list({
        search: search.trim(),
        status: statusFilter,
        archived: archivedFilter,
        scope: scopeFilter,
        limit: 100,
      });
      setLeads(res.leads);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load leads.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, archivedFilter, scopeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLeads();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadLeads]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'service' || key === 'status' ? 'asc' : 'desc');
    }
  };

  const sortedLeads = useMemo(() => {
    const copy = [...leads];
    const factor = sortDir === 'asc' ? 1 : -1;
    copy.sort((a, b) => {
      switch (sortKey) {
        case 'name':
          return a.name.localeCompare(b.name) * factor;
        case 'service':
          return (a.interested_service || '').localeCompare(b.interested_service || '') * factor;
        case 'status':
          return a.status.localeCompare(b.status) * factor;
        case 'priority':
          return ((a.priority?.score ?? 0) - (b.priority?.score ?? 0)) * factor;
        case 'last_interaction': {
          const at = a.last_interaction ? new Date(a.last_interaction.occurred_at).getTime() : 0;
          const bt = b.last_interaction ? new Date(b.last_interaction.occurred_at).getTime() : 0;
          return (at - bt) * factor;
        }
        case 'value':
          return ((a.estimated_value ?? 0) - (b.estimated_value ?? 0)) * factor;
        default:
          return 0;
      }
    });
    return copy;
  }, [leads, sortKey, sortDir]);

  const handleArchiveToggle = async (e: React.MouseEvent, lead: Lead) => {
    e.stopPropagation();
    try {
      if (lead.archived_at) {
        await api.leads.restore(lead.id);
        showToast(`${lead.name} restored to active leads.`);
      } else {
        await api.leads.archive(lead.id);
        showToast(`${lead.name} archived.`);
      }
      loadLeads();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Action failed.', 'error');
    }
  };

  const handleEdit = (e: React.MouseEvent, lead: Lead) => {
    e.stopPropagation();
    setEditingLead(lead);
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <p className="text-xs text-[#6B7280]">
            Showing <strong className="font-mono text-[#111827]">{sortedLeads.length}</strong>{' '}
            {archivedFilter === 'archived' ? 'archived' : 'active'} leads
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setEditingLead(null);
            setModalOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Lead</span>
        </Button>
      </div>

      {/* CRM Filter Bar */}
      <Card className="p-3 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status tabs */}
          <div className="flex flex-wrap items-center gap-1">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#0B1220] text-white'
                      : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                  }`}
                >
                  {tab === 'all' ? 'All Stages' : STATUS_LABELS[tab]}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#9CA3AF]" />
              <input
                type="text"
                placeholder="Filter table..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-md border border-[#D0D5DD] bg-white pl-8 pr-2.5 py-1.5 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0D7A5F] focus:outline-none"
              />
            </div>

            <select
              value={archivedFilter}
              onChange={(e) => setArchivedFilter(e.target.value as 'active' | 'archived')}
              aria-label="Active or archived leads"
              className="whitespace-nowrap rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#374151] focus:border-[#0D7A5F] focus:outline-none"
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>

            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as 'all' | 'real' | 'demo')}
              aria-label="Real or sample leads"
              className="whitespace-nowrap rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#374151] focus:border-[#0D7A5F] focus:outline-none"
            >
              <option value="all">All Data</option>
              <option value="real">Real Only</option>
              <option value="demo">Sample Only</option>
            </select>
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={loadLeads} />}

      {loading ? (
        <PageLoader label="Loading leads directory..." />
      ) : sortedLeads.length === 0 ? (
        <EmptyState
          icon={Users}
          title={archivedFilter === 'archived' ? 'No archived leads' : 'No matching leads'}
          description={
            search || statusFilter !== 'all' || scopeFilter !== 'all'
              ? 'Adjust your stage tab, search query, or scope filter to view enquiries.'
              : 'Create your first lead to begin tracking interactions and follow-ups.'
          }
          action={
            archivedFilter === 'active' ? (
              <Button
                size="sm"
                onClick={() => {
                  setEditingLead(null);
                  setModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add First Lead</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E8EC] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  <SortableTh
                    label="Customer"
                    sortKey="name"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={toggleSort}
                    className="pl-3 xl:pl-4 pr-2 xl:pr-3"
                  />
                  <SortableTh
                    label="Service / Source"
                    sortKey="service"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={toggleSort}
                    className="px-2 xl:px-3"
                  />
                  <SortableTh
                    label="Status"
                    sortKey="status"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={toggleSort}
                    className="px-2 xl:px-3"
                  />
                  <SortableTh
                    label="Priority"
                    sortKey="priority"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={toggleSort}
                    className="px-2 xl:px-3"
                  />
                  <SortableTh
                    label="Last Activity"
                    sortKey="last_interaction"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={toggleSort}
                    className="hidden xl:table-cell px-3"
                  />
                  <SortableTh
                    label="Est. Value"
                    sortKey="value"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={toggleSort}
                    alignRight
                    className="px-2 xl:px-3"
                  />
                  <th className="py-2.5 pl-2 xl:pl-3 pr-3 xl:pr-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F6] text-[13px]">
                {sortedLeads.map((lead) => (
                  <tr
                    key={lead.id}
                    onClick={() => navigate(`/leads/${lead.id}`)}
                    className="cursor-pointer hover:bg-[#F6F7F9] transition-colors group"
                  >
                    <td className="py-2.5 pl-3 xl:pl-4 pr-2 xl:pr-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={lead.name} size="sm" className="hidden xl:inline-flex" />
                        <div className="min-w-0 max-w-[155px] xl:max-w-[220px]">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[#111827] group-hover:text-[#0D7A5F] truncate">
                              {lead.name}
                            </span>
                            {lead.is_demo && <DemoBadge />}
                          </div>
                          <div className="text-[11px] text-[#6B7280] truncate">
                            {lead.email || lead.phone || 'No contact info'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 xl:px-3">
                      <div className="text-xs font-medium text-[#111827] truncate max-w-[115px] xl:max-w-[210px]">
                        {lead.interested_service || '—'}
                      </div>
                      <div className="text-[11px] text-[#6B7280] truncate max-w-[115px] xl:max-w-[210px]">{lead.source}</div>
                    </td>
                    <td className="py-2.5 px-2 xl:px-3 whitespace-nowrap">
                      <StatusBadge status={lead.status} />
                    </td>
                    <td className="py-2.5 px-2 xl:px-3 whitespace-nowrap">
                      {lead.priority ? (
                        <PriorityMeter level={lead.priority.level} score={lead.priority.score} />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="hidden xl:table-cell py-2.5 px-3 whitespace-nowrap">
                      {lead.last_interaction ? (
                        <div className="inline-flex items-center gap-1.5 text-xs text-[#4B5563]">
                          <ChannelTag channel={lead.last_interaction.interaction_type} />
                          <span className="font-mono text-[11px]">
                            {formatRelativeTime(lead.last_interaction.occurred_at)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-[#9CA3AF]">No activity</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 xl:px-3 text-right font-mono text-xs font-medium text-[#111827] tabular-nums whitespace-nowrap">
                      {formatCurrency(lead.estimated_value, business?.currency)}
                    </td>
                    <td className="py-2.5 pl-2 xl:pl-3 pr-3 xl:pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={(e) => handleEdit(e, lead)}
                          title="Edit lead"
                          aria-label={`Edit ${lead.name}`}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={(e) => handleArchiveToggle(e, lead)}
                          title={lead.archived_at ? 'Restore lead' : 'Archive lead'}
                          aria-label={lead.archived_at ? `Restore ${lead.name}` : `Archive ${lead.name}`}
                        >
                          {lead.archived_at ? (
                            <ArchiveRestore className="h-3.5 w-3.5" />
                          ) : (
                            <Archive className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <LeadFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingLead(null);
        }}
        lead={editingLead}
        onSaved={() => loadLeads()}
      />
    </div>
  );
}

function SortableTh({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
  alignRight = false,
  className = 'px-3',
}: {
  label: string;
  sortKey: SortKey;
  activeKey: SortKey;
  dir: SortDir;
  onSort: (k: SortKey) => void;
  alignRight?: boolean;
  className?: string;
}) {
  const isActive = activeKey === sortKey;
  return (
    <th className={`py-2.5 whitespace-nowrap ${alignRight ? 'text-right' : ''} ${className}`}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 hover:text-[#111827] transition-colors ${
          isActive ? 'text-[#111827]' : ''
        }`}
      >
        <span>{label}</span>
        {isActive ? (
          dir === 'asc' ? (
            <ArrowUp className="h-3 w-3 text-[#0D7A5F]" />
          ) : (
            <ArrowDown className="h-3 w-3 text-[#0D7A5F]" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-40" />
        )}
      </button>
    </th>
  );
}
