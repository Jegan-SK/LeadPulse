import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Radar,
  Sparkles,
  CalendarClock,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Plus,
  ChevronDown,
  Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LeadPulseLogo } from '../components/LeadPulseLogo';
import { GlobalSearch } from '../components/GlobalSearch';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/ui/States';
import { LeadFormModal } from '../components/LeadFormModal';

const NAV_GROUPS = [
  {
    label: 'Operations',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/leads', label: 'Leads', icon: Users },
      { to: '/radar', label: 'Follow-up Radar', icon: Radar },
      { to: '/follow-ups', label: 'Follow-up Planner', icon: CalendarClock },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/ai-insights', label: 'AI Insights', icon: Sparkles },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Workspace',
    items: [{ to: '/settings', label: 'Settings', icon: Settings }],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function AppLayout() {
  const { user, business, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [quickLeadOpen, setQuickLeadOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const menuRef = useRef<HTMLDivElement>(null);

  const isLeadDetail = /^\/leads\/[^/]+$/.test(location.pathname);
  const currentNav = ALL_NAV_ITEMS.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  );

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B1220] text-slate-200 border-r border-[#182238]">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-white/10 shrink-0">
        <LeadPulseLogo variant="dark" />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Business Workspace Card */}
      {business && (
        <div className="mx-3 mt-3 rounded-md border border-white/10 bg-[#131D33] px-3 py-2.5">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Building2 className="h-3 w-3 text-[#10B981]" />
            <span>Workspace</span>
          </div>
          <div className="mt-1 truncate text-xs font-semibold text-white">{business.name}</div>
          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
            <span>{business.timezone}</span>
            <span>·</span>
            <span>{business.currency}</span>
          </div>
        </div>
      )}

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
                        isActive
                          ? 'bg-[#0D7A5F]/20 text-white before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-full before:bg-[#10B981]'
                          : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0 opacity-90" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer user summary */}
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar name={user?.full_name || 'U'} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white">{user?.full_name}</p>
              <p className="truncate text-[10px] text-slate-400">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block lg:w-[232px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B1220]/60 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-[240px] h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#E6E8EC] bg-white px-4 lg:px-7">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-md border border-[#E6E8EC] p-1.5 text-[#374151] hover:bg-[#F6F7F9]"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              {isLeadDetail ? (
                <div className="flex items-center gap-1.5 text-[13px] font-medium">
                  <button
                    type="button"
                    onClick={() => navigate('/leads')}
                    className="text-[#6B7280] hover:text-[#111827]"
                  >
                    Leads
                  </button>
                  <span className="text-[#9CA3AF]">/</span>
                  <h1 className="font-display text-sm font-semibold text-[#111827] truncate">
                    Lead Workspace
                  </h1>
                </div>
              ) : (
                <h1 className="font-display text-[15px] font-semibold text-[#111827] truncate">
                  {currentNav ? currentNav.label : 'LeadPulse'}
                </h1>
              )}
            </div>
          </div>

          <div className="hidden md:flex flex-1 justify-center px-4">
            <GlobalSearch />
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Button size="sm" onClick={() => setQuickLeadOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Lead</span>
            </Button>

            {/* User/business profile menu */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 rounded-md border border-[#E6E8EC] bg-white px-2 py-1 text-xs font-medium text-[#374151] hover:bg-[#F6F7F9]"
                aria-label="Open profile menu"
              >
                <Avatar name={user?.full_name || 'U'} size="xs" />
                <span className="hidden sm:inline max-w-[110px] truncate">{business?.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#6B7280]" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-60 rounded-lg border border-[#E6E8EC] bg-white shadow-lg py-1.5 z-40">
                  <div className="px-3.5 py-2 border-b border-[#F1F3F6]">
                    <p className="text-xs font-semibold text-[#111827] truncate">{user?.full_name}</p>
                    <p className="text-[11px] text-[#6B7280] truncate">{user?.email}</p>
                    {business && (
                      <p className="mt-1 text-[10px] font-mono text-[#0D7A5F]">
                        Interval: {business.follow_up_interval_days}d · {business.timezone}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      navigate('/settings');
                    }}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-xs text-[#374151] hover:bg-[#F6F7F9]"
                  >
                    <Settings className="h-3.5 w-3.5 text-[#6B7280]" />
                    <span>Workspace Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-xs text-[#C81E1E] hover:bg-[#FEF2F2]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Mobile search bar row */}
        <div className="md:hidden border-b border-[#E6E8EC] bg-white px-4 py-2">
          <GlobalSearch />
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:px-7 lg:py-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <LeadFormModal
        open={quickLeadOpen}
        onClose={() => setQuickLeadOpen(false)}
        onSaved={(saved) => navigate(`/leads/${saved.id}`)}
      />
    </div>
  );
}
