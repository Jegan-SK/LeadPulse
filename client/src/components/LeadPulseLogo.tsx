export function LeadPulseLogo({
  variant = 'dark',
  compact = false,
}: {
  variant?: 'dark' | 'light';
  compact?: boolean;
}) {
  const textColor = variant === 'dark' ? 'text-white' : 'text-[#111827]';
  const subColor = variant === 'dark' ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="7"
          fill={variant === 'dark' ? '#131D33' : '#0B1220'}
          stroke={variant === 'dark' ? '#24324D' : '#1E293B'}
          strokeWidth="1.25"
        />
        <circle
          cx="16"
          cy="16"
          r="9"
          stroke="#10B981"
          strokeOpacity="0.3"
          strokeWidth="1.25"
        />
        <path
          d="M6.5 16.5H11L13.5 10.5L17.2 21.5L20.2 14L22 16.5H25.5"
          stroke="#10B981"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25" cy="16.5" r="1.75" fill="#34D399" />
      </svg>
      {!compact && (
        <div className="leading-none">
          <span className={`font-display text-[15px] font-bold tracking-tight ${textColor}`}>
            LeadPulse
          </span>
          <span className={`mt-0.5 block text-[10px] font-medium tracking-wide uppercase ${subColor}`}>
            Lead Intelligence
          </span>
        </div>
      )}
    </div>
  );
}
