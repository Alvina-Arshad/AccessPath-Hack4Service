import { useId } from 'react';
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cx } from '../../lib/cx';

interface FieldBase {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
  hideLabel?: boolean;
}

function FieldShell({ id, label, hint, error, className, hideLabel, children }: FieldBase & { id: string; children: ReactNode }) {
  return (
    <div className={cx('min-w-0', className)}>
      <label htmlFor={id} className={cx('mb-1 block text-xs font-medium text-ink-2', hideLabel && 'sr-only')}>
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-crit" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(id: string, hint?: ReactNode, error?: string | null) {
  return [error ? `${id}-error` : null, hint && !error ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined;
}

export interface Option {
  value: string;
  label: string;
  disabled?: boolean;
}

export function SelectField({
  label,
  hint,
  error,
  className,
  hideLabel,
  options,
  groups,
  size = 'md',
  ...rest
}: FieldBase & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & { options?: Option[]; groups?: { label: string; options: Option[] }[]; size?: 'sm' | 'md' }) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className} hideLabel={hideLabel}>
      <select id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} className={cx('ap-control', size === 'sm' && 'ap-control-sm')} {...rest}>
        {options?.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
        {groups?.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>
                {o.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </FieldShell>
  );
}

export function TextField({ label, hint, error, className, hideLabel, ...rest }: FieldBase & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className} hideLabel={hideLabel}>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} className="ap-control" {...rest} />
    </FieldShell>
  );
}

export function TextAreaField({ label, hint, error, className, hideLabel, ...rest }: FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className} hideLabel={hideLabel}>
      <textarea id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} className="ap-control" {...rest} />
    </FieldShell>
  );
}

export function Switch({
  label,
  description,
  checked,
  onChange,
  disabled,
  className,
}: {
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cx('flex items-start gap-3', className)}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="ap-switch mt-0.5"
        checked={checked}
        disabled={disabled}
        aria-describedby={description ? `${id}-d` : undefined}
        onChange={(e) => onChange(e.target.checked)}
      />
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
        </label>
        {description && (
          <div id={`${id}-d`} className="text-xs text-ink-2">
            {description}
          </div>
        )}
      </div>
    </div>
  );
}

export function Checkbox({ label, description, checked, onChange, disabled, className }: { label: ReactNode; description?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; className?: string }) {
  const id = useId();
  return (
    <div className={cx('flex items-start gap-2.5', className)}>
      <input id={id} type="checkbox" className="ap-check mt-0.5" checked={checked} disabled={disabled} aria-describedby={description ? `${id}-d` : undefined} onChange={(e) => onChange(e.target.checked)} />
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm text-ink">
          {label}
        </label>
        {description && (
          <div id={`${id}-d`} className="text-xs text-ink-2">
            {description}
          </div>
        )}
      </div>
    </div>
  );
}

/** Segmented radio group: native radios, styled as a compact button group. */
export function Segmented<T extends string>({
  legend,
  value,
  options,
  onChange,
  hideLegend,
  size = 'md',
  className,
}: {
  legend: string;
  value: T;
  options: { value: T; label: string; description?: string }[];
  onChange: (v: T) => void;
  hideLegend?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={cx('min-w-0', className)}>
      <legend className={cx('mb-1 text-xs font-medium text-ink-2', hideLegend && 'sr-only')}>{legend}</legend>
      <div className="inline-flex max-w-full flex-wrap rounded-md border border-control bg-surface p-0.5">
        {options.map((o) => {
          const id = `${name}-${o.value}`;
          const active = o.value === value;
          return (
            <span key={o.value} className="relative">
              <input id={id} type="radio" name={name} value={o.value} checked={active} onChange={() => onChange(o.value)} className="peer absolute inset-0 opacity-0" />
              <label
                htmlFor={id}
                title={o.description}
                className={cx(
                  'flex items-center rounded px-2.5 font-medium whitespace-nowrap peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-focus',
                  size === 'sm' ? 'h-7 text-xs' : 'h-8 text-sm',
                  active ? 'bg-brand text-on-brand' : 'text-ink-2 hover:bg-subtle hover:text-ink',
                )}
              >
                {o.label}
              </label>
            </span>
          );
        })}
      </div>
    </fieldset>
  );
}
