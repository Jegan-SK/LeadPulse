import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarClock, Radar, Search, X } from 'lucide-react';
import { api } from '../services/api';
import { Lead } from '../types';
import { Avatar } from './ui/States';
import { StatusBadge } from './ui/Badge';

export function GlobalSearch() {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(false);

  // Keyboard shortcut `/` to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Outside click closes popover
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Debounced lead search
  useEffect(() => {
    const trimmed = query.trim();
    if (!open || !trimmed) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.leads.list({ search: trimmed, archived: 'all', limit: 6 });
        setResults(res.leads);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [query, open]);

  const jump = (path: string) => {
    setOpen(false);
    setQuery('');
    navigate(path);
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-sm">
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#9CA3AF]" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search leads or services..."
          aria-label="Global lead search"
          className="h-8 w-full rounded-md border border-[#E6E8EC] bg-[#F6F7F9] pl-8 pr-12 text-xs text-[#111827] placeholder:text-[#6B7280] transition-colors focus:border-[#0D7A5F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D7A5F]/15"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2 rounded p-0.5 text-[#6B7280] hover:text-[#111827]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-2 hidden sm:inline-flex items-center rounded border border-[#D0D5DD] bg-white px-1.5 py-[1px] font-mono text-[10px] text-[#6B7280]">
            /
          </kbd>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-10 z-40 rounded-lg border border-[#E6E8EC] bg-white shadow-xl overflow-hidden">
          {query.trim() ? (
            <div>
              <div className="border-b border-[#F1F3F6] px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                {loading ? 'Searching leads...' : `Matching Leads (${results.length})`}
              </div>
              {!loading && results.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-[#6B7280]">
                  No leads matched "{query.trim()}".
                </div>
              ) : (
                <div className="divide-y divide-[#F1F3F6]">
                  {results.map((lead) => (
                    <button
                      key={lead.id}
                      type="button"
                      onClick={() => jump(`/leads/${lead.id}`)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-[#F6F7F9] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={lead.name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#111827]">{lead.name}</p>
                          <p className="truncate text-[11px] text-[#6B7280]">
                            {lead.interested_service || lead.email || lead.source}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={lead.status} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Quick Jump
              </div>
              <button
                type="button"
                onClick={() => jump('/radar')}
                className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-xs text-[#374151] hover:bg-[#F6F7F9]"
              >
                <span className="inline-flex items-center gap-2">
                  <Radar className="h-3.5 w-3.5 text-[#0D7A5F]" />
                  <span>Open Follow-up Radar</span>
                </span>
                <ArrowRight className="h-3 w-3 text-[#9CA3AF]" />
              </button>
              <button
                type="button"
                onClick={() => jump('/follow-ups')}
                className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-xs text-[#374151] hover:bg-[#F6F7F9]"
              >
                <span className="inline-flex items-center gap-2">
                  <CalendarClock className="h-3.5 w-3.5 text-[#0D7A5F]" />
                  <span>Open Follow-up Planner</span>
                </span>
                <ArrowRight className="h-3 w-3 text-[#9CA3AF]" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
