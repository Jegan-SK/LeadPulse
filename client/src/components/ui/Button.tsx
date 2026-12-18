import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#0D7A5F]/30 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[#0D7A5F] text-white hover:bg-[#0A634D] border border-transparent shadow-[0_1px_2px_rgba(13,122,95,0.2)]',
    secondary: 'bg-[#F1F3F6] text-[#111827] hover:bg-[#E5E8EE] border border-transparent',
    outline: 'border border-[#D0D5DD] bg-white text-[#374151] hover:bg-[#F9FAFB] hover:text-[#111827] shadow-[0_1px_1px_rgba(16,24,40,0.03)]',
    danger: 'bg-[#C81E1E] text-white hover:bg-[#A61B1B] border border-transparent',
    ghost: 'text-[#4B5563] hover:bg-[#F1F3F6] hover:text-[#111827] border border-transparent',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    xs: 'px-2 py-1 text-[11px]',
    sm: 'px-2.5 py-1.5 text-xs',
    md: 'px-3.5 py-2 text-[13px]',
    lg: 'px-4 py-2.5 text-sm',
  };

  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}
