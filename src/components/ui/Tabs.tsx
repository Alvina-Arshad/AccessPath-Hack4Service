import { useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

/** WAI-ARIA tabs with roving tabindex and arrow-key navigation. */
export function Tabs<T extends string>({
  label,
  value,
  onChange,
  tabs,
  className,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  tabs: { value: T; label: ReactNode; panel: ReactNode }[];
  className?: string;
}) {
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, tabs.findIndex((t) => t.value === value));
  const move = (to: number) => {
    const i = (to + tabs.length) % tabs.length;
    onChange(tabs[i].value);
    refs.current[i]?.focus();
  };
  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t, i) => {
          const selected = i === index;
          return (
            <button
              key={t.value}
              ref={(el) => {
                refs.current[i] = el;
              }}
              id={`${base}-tab-${t.value}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`${base}-panel-${t.value}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(t.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  move(i + 1);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  move(i - 1);
                } else if (e.key === 'Home') {
                  e.preventDefault();
                  move(0);
                } else if (e.key === 'End') {
                  e.preventDefault();
                  move(tabs.length - 1);
                }
              }}
              className={cx(
                '-mb-px flex h-9 items-center gap-1.5 border-b-2 px-3 text-sm font-medium whitespace-nowrap',
                selected ? 'border-brand text-brand' : 'border-transparent text-ink-2 hover:text-ink',
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t, i) => (
        <div key={t.value} role="tabpanel" id={`${base}-panel-${t.value}`} aria-labelledby={`${base}-tab-${t.value}`} hidden={i !== index} tabIndex={0} className="pt-4 outline-none focus-visible:outline-2">
          {i === index && t.panel}
        </div>
      ))}
    </div>
  );
}
