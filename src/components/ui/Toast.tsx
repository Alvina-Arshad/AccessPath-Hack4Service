import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CircleCheck, Info, OctagonAlert, X } from 'lucide-react';
import { cx } from '../../lib/cx';

type ToastTone = 'success' | 'info' | 'error';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastApi {
  notify: (message: string, tone?: ToastTone) => void;
  /** Screen-reader-only announcement (no visual toast). */
  announce: (message: string) => void;
}

const Ctx = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [polite, setPolite] = useState('');
  const [assertive, setAssertive] = useState('');
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);

  const notify = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = ++counter.current;
      setItems((xs) => [...xs.slice(-2), { id, message, tone }]);
      // Re-announce even if the text is identical.
      if (tone === 'error') {
        setAssertive('');
        setTimeout(() => setAssertive(message), 30);
      } else {
        setPolite('');
        setTimeout(() => setPolite(message), 30);
      }
      setTimeout(() => dismiss(id), tone === 'error' ? 9000 : 5000);
    },
    [dismiss],
  );

  const announce = useCallback((message: string) => {
    setPolite('');
    setTimeout(() => setPolite(message), 30);
  }, []);

  const api = useMemo(() => ({ notify, announce }), [notify, announce]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {polite}
      </div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {assertive}
      </div>
      <div className="print-hide pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(380px,calc(100%-2rem))] flex-col gap-2" aria-hidden="true">
        {items.map((t) => {
          const Icon = t.tone === 'error' ? OctagonAlert : t.tone === 'info' ? Info : CircleCheck;
          return (
            <div
              key={t.id}
              className={cx(
                'pointer-events-auto flex items-start gap-2.5 rounded-lg border bg-surface px-3.5 py-2.5 text-sm text-ink shadow-pop',
                t.tone === 'error' ? 'border-crit/40' : 'border-line',
              )}
            >
              <Icon className={cx('mt-0.5 size-4 shrink-0', t.tone === 'error' ? 'text-crit' : t.tone === 'info' ? 'text-info' : 'text-ok')} />
              <p className="min-w-0 flex-1">{t.message}</p>
              <button type="button" tabIndex={-1} aria-label="Dismiss notification" className="text-muted hover:text-ink" onClick={() => dismiss(t.id)}>
                <X className="size-4" />
                <span className="sr-only">Dismiss</span>
              </button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export function useToast(): ToastApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useToast outside ToastProvider');
  return v;
}
