import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Ban,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  FlaskConical,
  Info,
  Minus,
  OctagonAlert,
  Send,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import { cx } from '../../lib/cx';
import {
  AVAILABILITY_LABELS,
  EVIDENCE_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  STATUS_SHORT,
} from '../../engine/explanationEngine';
import type { AccommodationAvailability, ActiveImportance, BarrierSeverity, EvidenceStatus, StageStatus } from '../../engine/types';

export type Tone = 'ok' | 'warn' | 'crit' | 'info' | 'neutral' | 'brand';

const toneClasses: Record<Tone, string> = {
  ok: 'bg-ok-bg text-ok border-ok/25',
  warn: 'bg-warn-bg text-warn border-warn/25',
  crit: 'bg-crit-bg text-crit border-crit/25',
  info: 'bg-info-bg text-info border-info/25',
  neutral: 'bg-subtle text-ink-2 border-line',
  brand: 'bg-brand-soft text-brand border-brand/25',
};

export function Badge({ tone = 'neutral', icon: Icon, children, className, title }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cx('inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium leading-4 whitespace-nowrap', toneClasses[tone], className)}>
      {Icon && <Icon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.25} />}
      <span className="truncate">{children}</span>
    </span>
  );
}

export const STATUS_TONE: Record<StageStatus, Tone> = { compatible: 'ok', accommodation: 'info', verification: 'warn', blocking: 'crit' };
export const STATUS_ICON: Record<StageStatus, LucideIcon> = { compatible: CircleCheck, accommodation: Wrench, verification: CircleHelp, blocking: OctagonAlert };

export function StatusBadge({ status, long = false, className }: { status: StageStatus; long?: boolean; className?: string }) {
  return (
    <Badge tone={STATUS_TONE[status]} icon={STATUS_ICON[status]} className={className} title={STATUS_LABELS[status]}>
      {long ? STATUS_LABELS[status] : STATUS_SHORT[status]}
    </Badge>
  );
}

export const SEVERITY_TONE: Record<BarrierSeverity, Tone> = { critical: 'crit', high: 'warn', medium: 'info', low: 'neutral' };
const SEVERITY_ICON: Record<BarrierSeverity, LucideIcon> = { critical: OctagonAlert, high: TriangleAlert, medium: CircleAlert, low: Minus };

export function SeverityBadge({ severity }: { severity: BarrierSeverity }) {
  return (
    <Badge tone={SEVERITY_TONE[severity]} icon={SEVERITY_ICON[severity]}>
      {SEVERITY_LABELS[severity]}
    </Badge>
  );
}

const AVAIL_TONE: Record<AccommodationAvailability, Tone> = { available: 'ok', on_request: 'info', unknown: 'warn', unavailable: 'crit' };
const AVAIL_ICON: Record<AccommodationAvailability, LucideIcon> = { available: CircleCheck, on_request: Send, unknown: CircleHelp, unavailable: Ban };

export function AvailabilityBadge({ availability }: { availability: AccommodationAvailability }) {
  return (
    <Badge tone={AVAIL_TONE[availability]} icon={AVAIL_ICON[availability]}>
      {AVAILABILITY_LABELS[availability]}
    </Badge>
  );
}

const EVIDENCE_TONE: Record<EvidenceStatus, Tone> = { confirmed: 'ok', unavailable: 'crit', unknown: 'warn', assumed: 'info' };
const EVIDENCE_ICON: Record<EvidenceStatus, LucideIcon> = { confirmed: CircleCheck, unavailable: Ban, unknown: CircleDashed, assumed: FlaskConical };

export function EvidenceBadge({ evidence }: { evidence: EvidenceStatus }) {
  return (
    <Badge tone={EVIDENCE_TONE[evidence]} icon={EVIDENCE_ICON[evidence]}>
      {EVIDENCE_LABELS[evidence]}
    </Badge>
  );
}

export function ImportanceBadge({ importance }: { importance: ActiveImportance }) {
  return importance === 'essential' ? (
    <Badge tone="brand" className="font-semibold">
      Essential
    </Badge>
  ) : (
    <Badge tone="neutral">Preferred</Badge>
  );
}

export function Card({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  as: As = 'section',
  headingLevel = 2,
  id,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  as?: 'section' | 'div' | 'article' | 'aside';
  headingLevel?: 2 | 3;
  id?: string;
}) {
  const headingId = useId();
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <As id={id} aria-labelledby={title ? headingId : undefined} className={cx('min-w-0 rounded-lg border border-line bg-surface shadow-card', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3">
          <div className="min-w-0">
            {title && (
              <H id={headingId} className="text-md font-semibold leading-6 text-ink">
                {title}
              </H>
            )}
            {description && <p className="mt-0.5 text-sm text-ink-2">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cx('p-4', bodyClassName)}>{children}</div>
    </As>
  );
}

export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const tipRef = useRef<HTMLSpanElement>(null);
  // Keep the tooltip inside the viewport: measure after opening and nudge it horizontally.
  useLayoutEffect(() => {
    if (!open || !tipRef.current) { setShift(0); return; }
    const r = tipRef.current.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const base = r.left - shift;
    const right = base + r.width;
    setShift(right > vw - 8 ? vw - 8 - right : base < 8 ? 8 - base : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={`About ${label}`}
        aria-describedby={id}
        aria-expanded={open}
        className="inline-flex size-5 items-center justify-center rounded text-muted hover:text-ink"
        onClick={() => setOpen((o) => !o)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      >
        <Info aria-hidden="true" className="size-3.5" />
      </button>
      <span
        id={id}
        ref={tipRef}
        role="tooltip"
        style={{ transform: `translateX(calc(-50% + ${shift}px))` }}
        className={cx(
          'absolute left-1/2 top-full z-50 mt-1.5 w-64 max-w-[calc(100vw-16px)] rounded-md border border-line bg-surface p-2.5 text-xs leading-5 font-normal text-ink-2 shadow-pop',
          open ? 'block' : 'hidden',
        )}
      >
        {children}
      </span>
    </span>
  );
}

export function Kpi({
  label,
  value,
  sub,
  tone = 'neutral',
  icon: Icon,
  info,
  children,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  icon?: LucideIcon;
  info?: ReactNode;
  children?: ReactNode;
}) {
  const valueTone = tone === 'crit' ? 'text-crit' : tone === 'warn' ? 'text-warn' : tone === 'ok' ? 'text-ok' : tone === 'info' ? 'text-info' : 'text-ink';
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface px-4 py-3 shadow-card">
      <div className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
        {Icon && <Icon aria-hidden="true" className="size-3.5 text-muted" />}
        <span className="min-w-0 leading-4">{label}</span>
        {info && <InfoTip label={label}>{info}</InfoTip>}
      </div>
      <div className={cx('mt-1 text-kpi font-semibold tracking-tight tabular-nums', valueTone)}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
      {children}
    </div>
  );
}

export function ScoreBar({ value, tone, className, height = 'h-2' }: { value: number | null; tone?: Tone; className?: string; height?: string }) {
  const v = value === null ? 0 : Math.max(0, Math.min(100, value));
  const t = tone ?? (value === null ? 'neutral' : v >= 85 ? 'ok' : v >= 50 ? 'info' : 'crit');
  const fill = t === 'ok' ? 'bg-ok' : t === 'warn' ? 'bg-warn' : t === 'crit' ? 'bg-crit' : t === 'info' ? 'bg-brand' : 'bg-control';
  return (
    <div aria-hidden="true" className={cx('w-full overflow-hidden rounded-full bg-bar-track', height, value === null && 'ap-hatch', className)}>
      {value !== null && <div className={cx('h-full rounded-full transition-[width] duration-300', fill)} style={{ width: `${v}%` }} />}
    </div>
  );
}

export function Notice({ tone = 'info', icon, title, children, className, action, role }: { tone?: Tone; icon?: LucideIcon; title?: ReactNode; children?: ReactNode; className?: string; action?: ReactNode; role?: 'status' | 'alert' | 'note' }) {
  const Icon = icon ?? (tone === 'crit' ? OctagonAlert : tone === 'warn' ? TriangleAlert : tone === 'ok' ? CircleCheck : Info);
  return (
    <div role={role} className={cx('flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm', toneClasses[tone], className)}>
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cx(title ? 'mt-0.5' : '', 'text-ink-2 [&_strong]:text-ink')}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="print-hide mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-medium text-muted">{eyebrow}</div>}
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-base text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line-strong px-6 py-8 text-center">
      <Icon aria-hidden="true" className="size-6 text-muted" />
      <p className="mt-2 text-base font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 max-w-md text-sm text-ink-2">{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: Tone }) {
  const c = tone === 'crit' ? 'text-crit' : tone === 'warn' ? 'text-warn' : tone === 'ok' ? 'text-ok' : 'text-ink';
  return (
    <div className="min-w-0">
      <dt className="truncate text-xs text-ink-2">{label}</dt>
      <dd className={cx('text-lg font-semibold tabular-nums', c)}>{value}</dd>
    </div>
  );
}

/** Show truncated text with a way to reveal the full content (title + expandable). */
export function Truncate({ text, lines = 2, className }: { text: string; lines?: 1 | 2 | 3; className?: string }) {
  const [open, setOpen] = useState(false);
  const clamp = lines === 1 ? 'line-clamp-1' : lines === 2 ? 'line-clamp-2' : 'line-clamp-3';
  if (text.length < 90) return <span className={className}>{text}</span>;
  return (
    <span className={className}>
      <span className={cx(!open && clamp)} title={open ? undefined : text}>
        {text}
      </span>{' '}
      <button type="button" className="text-xs font-medium text-brand underline-offset-2 hover:underline" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? 'Show less' : 'Show more'}
      </button>
    </span>
  );
}
