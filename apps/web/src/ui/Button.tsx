import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shown before the label. Danger buttons should always have one (plan.md §5). */
  icon?: ReactNode;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  secondary: 'bg-panel-raised text-text border border-panel-border hover:border-text-muted',
  ghost: 'text-text hover:bg-panel-raised',
  danger: 'border-2 border-danger text-danger hover:bg-danger hover:text-on-danger',
};

// Both sizes keep the 48 px minimum tap target (plan.md §5).
const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-12 px-4 text-base',
  lg: 'min-h-14 px-6 text-lg font-display font-extrabold tracking-wide uppercase',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      // Press feedback: a slight scale on :active, so the button feels like it heard you.
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold transition-[transform,background-color,border-color,color,box-shadow,opacity] duration-150 ease-out select-none enabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {icon && <span className="text-[1.15em]">{icon}</span>}
      {children}
    </button>
  );
}
