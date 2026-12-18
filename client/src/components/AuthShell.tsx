import React from 'react';
import { Radar, ShieldCheck, Sparkles } from 'lucide-react';
import { LeadPulseLogo } from './LeadPulseLogo';

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F6F7F9] lg:grid lg:grid-cols-12">
      {/* Midnight Navy Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#0B1220] text-slate-200 p-10 border-r border-[#182238]">
        <div>
          <LeadPulseLogo variant="dark" />
          <div className="mt-14 max-w-md space-y-4">
            <div className="inline-flex items-center gap-2 rounded-md border border-white/10 bg-[#131D33] px-2.5 py-1 text-[11px] font-medium text-[#34D399]">
              Customer Enquiry Recovery Platform
            </div>
            <h2 className="font-display text-2xl font-bold leading-snug text-white">
              Never let a warm customer enquiry slip through the cracks.
            </h2>
            <p className="text-sm leading-relaxed text-slate-400">
              Built for small teams moving past spreadsheets and chat threads—track every
              interaction, surface overdue follow-ups, and draft grounded replies.
            </p>
          </div>
        </div>

        <div className="space-y-4 border-t border-white/10 pt-7 max-w-md">
          <div className="flex items-start gap-3">
            <Radar className="h-4 w-4 text-[#10B981] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-white">Follow-up Gap Radar</p>
              <p className="text-xs text-slate-400">
                Surfaces overdue tasks and stale leads automatically using your business timezone.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Sparkles className="h-4 w-4 text-[#10B981] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-white">Evidence-Grounded AI Analysis</p>
              <p className="text-xs text-slate-400">
                Extracts unresolved questions and drafts contextual replies strictly from recorded history.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-4 w-4 text-[#10B981] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-white">Owner-Controlled Sending</p>
              <p className="text-xs text-slate-400">
                Review, edit, copy, and log every follow-up manually—zero automated outbound spam.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-14">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-7 lg:hidden">
            <LeadPulseLogo variant="light" />
          </div>
          <div className="mb-6">
            <h1 className="font-display text-xl font-bold text-[#111827]">{title}</h1>
            <p className="mt-1 text-xs text-[#6B7280]">{subtitle}</p>
          </div>
          <div className="rounded-lg border border-[#E6E8EC] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
