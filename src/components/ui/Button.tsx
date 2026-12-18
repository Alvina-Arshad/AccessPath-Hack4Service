import { forwardRef, useState } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';
import type { LucideIcon } from 'lucide-react';
import { cx } from '../../lib/cx';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
type Size = 'sm' | 'md';

const base =
  'inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors select-none disabled:opacity-55 disabled:pointer-events-none';
const variants: Record<Variant, string> = {
  primary: 'bg-brand text-on-brand hover:bg-brand-hover border border-brand hover:border-brand-hover',
  secondary: 'bg-surface text-ink border border-line-strong hover:bg-subtle hover:border-control',
  ghost: 'bg-transparent text-ink-2 border border-transparent hover:bg-subtle hover:text-ink',
  subtle: 'bg-brand-soft text-brand border border-transparent hover:border-brand/40',
  danger: 'bg-surface text-crit border border-line-strong hover:bg-crit-bg hover:border-crit/50',
};
const sizes: Record<Size, string> = {
  sm: 'h-8 px-2.5 text-sm',
  md: 'h-9 px-3.5 text-sm',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={cx(base, variants[variant], sizes[size], className)} {...rest}>
      {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={2} />}
      {children}
      {IconRight && <IconRight aria-hidden="true" className="size-4 shrink-0" strokeWidth={2} />}
    </button>
  );
});

export function ButtonLink({
  to,
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  className,
  children,
}: {
  to: string;
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={cx(base, variants[variant], sizes[size], className)}>
      {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
      {children}
      {IconRight && <IconRight aria-hidden="true" className="size-4 shrink-0" />}
    </Link>
  );
}

/** Icon-only button: always has an accessible name and a visible tooltip on hover/focus. */
export const IconButton = forwardRef<
  HTMLButtonElement,
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { label: string; icon: LucideIcon; size?: Size; variant?: Variant; tooltipSide?: 'top' | 'bottom' | 'right' }
>(function IconButton({ label, icon: Icon, size = 'md', variant = 'ghost', tooltipSide = 'bottom', className, type = 'button', onKeyDown, ...rest }, ref) {
  const [hidden, setHidden] = useState(false);
  const pos =
    tooltipSide === 'top' ? 'bottom-full mb-1.5 left-1/2 -translate-x-1/2' : tooltipSide === 'right' ? 'left-full ml-2 top-1/2 -translate-y-1/2' : 'top-full mt-1.5 left-1/2 -translate-x-1/2';
  return (
    <span className="relative inline-flex group/tt" onMouseLeave={() => setHidden(false)}>
      <button
        ref={ref}
        type={type}
        aria-label={label}
        className={cx(base, variants[variant], size === 'sm' ? 'size-8' : 'size-9', 'px-0', className)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setHidden(true);
          onKeyDown?.(e);
        }}
        onBlur={() => setHidden(false)}
        {...rest}
      >
        <Icon aria-hidden="true" className="size-4" />
      </button>
      <span
        aria-hidden="true"
        className={cx(
          'pointer-events-none absolute z-50 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs font-medium text-surface opacity-0 shadow-pop transition-opacity',
          'group-hover/tt:opacity-100 group-has-[:focus-visible]/tt:opacity-100',
          hidden && '!opacity-0',
          pos,
        )}
      >
        {label}
      </span>
    </span>
  );
});
