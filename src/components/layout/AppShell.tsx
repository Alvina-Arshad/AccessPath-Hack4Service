import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import {
  Building2,
  CircleHelp,
  Contrast,
  FileSearch,
  FlaskConical,
  IdCard,
  LayoutDashboard,
  Lock,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Route,
  ScanSearch,
  Settings,
  UserRoundCog,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cx } from '../../lib/cx';
import { useAppState, useDerived, useDispatch } from '../../state/AppContext';
import { DEMO_SCENARIOS } from '../../engine/scenarios';
import { IconButton } from '../ui/Button';
import { Badge, Notice } from '../ui/Primitives';
import { Dialog } from '../ui/Dialog';
import { Segmented, Switch } from '../ui/Forms';
import { useToast } from '../ui/Toast';
import { useTour } from '../DemoTour';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}
export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Workspace',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard },
      { to: '/intake', label: 'Analyze Instructions', icon: FileSearch },
      { to: '/profile', label: 'Accessibility Profile', icon: UserRoundCog },
      { to: '/planner', label: 'Journey Planner', icon: Route },
      { to: '/barriers', label: 'Barrier Analysis', icon: ScanSearch },
      { to: '/simulator', label: 'What-if Simulator', icon: FlaskConical },
      { to: '/passport', label: 'Access Passport', icon: IdCard },
    ],
  },
  { section: 'Organization', items: [{ to: '/organization', label: 'Organization Insights', icon: Building2 }] },
  {
    section: 'Preferences',
    items: [
      { to: '/settings', label: 'Settings', icon: Settings },
      { to: '/help', label: 'Help & Methodology', icon: CircleHelp },
    ],
  },
];
const ALL = NAV.flatMap((n) => n.items);

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex min-w-0 items-center gap-2.5 rounded-md" aria-label="AccessPath home">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="var(--ap-brand)" />
        <path d="M8 23c4-1 5-6 8-9s6-4 8-4" fill="none" stroke="var(--ap-on-brand)" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="8" cy="23" r="2.6" fill="var(--ap-on-brand)" />
        <circle cx="24" cy="10" r="2.6" fill="var(--ap-on-brand)" />
      </svg>
      {!compact && (
        <span className="brand-text min-w-0 flex-1 leading-tight">
          <span className="block text-base font-semibold text-ink">AccessPath</span>
          <span className="block text-[11px] leading-4 break-words text-muted">Accessibility Journey Intelligence</span>
        </span>
      )}
    </Link>
  );
}

function NavList({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex-1 space-y-4 px-2 py-3">
      {NAV.map((group) => (
        <div key={group.section}>
          {!collapsed && <p className="px-2.5 pb-1 text-[0.6875rem] font-semibold tracking-wider text-muted uppercase">{group.section}</p>}
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cx(
                      'relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium',
                      collapsed && 'justify-center',
                      isActive ? 'bg-brand-soft text-brand' : 'text-ink-2 hover:bg-subtle hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-0.5 rounded bg-brand" />}
                      <item.icon aria-hidden="true" className="size-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function PrivacyFooter({ collapsed }: { collapsed: boolean }) {
  return (
    <div className={cx('border-t border-line p-3', collapsed && 'flex justify-center')}>
      {collapsed ? (
        <Lock aria-label="Data stays on this device" className="size-4 text-ok" />
      ) : (
        <div className="flex items-start gap-2 text-xs text-ink-2">
          <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-ok" />
          <span>
            <span className="font-medium text-ink">Local workspace</span>
            <br />
            Data stays on this device. No tracking.
          </span>
        </div>
      )}
    </div>
  );
}

function QuickSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { display } = useAppState();
  const dispatch = useDispatch();
  const set = (d: Partial<typeof display>) => dispatch({ type: 'SET_DISPLAY', display: d });
  return (
    <Dialog open={open} onClose={onClose} title="Display preferences" description="Changes apply immediately and are saved on this device." size="sm">
      <div className="space-y-4">
        <Segmented legend="Theme" value={display.theme} onChange={(v) => set({ theme: v })} options={[{ value: 'light', label: 'Light' }, { value: 'contrast', label: 'High contrast' }, { value: 'dark', label: 'Dark' }]} />
        <Segmented legend="Text size" value={String(display.textScale) as '100'} onChange={(v) => set({ textScale: Number(v) as 100 })} options={[{ value: '100', label: '100%' }, { value: '112', label: '112%' }, { value: '125', label: '125%' }, { value: '150', label: '150%' }]} />
        <Switch label="Reduce motion" checked={display.reducedMotion} onChange={(v) => set({ reducedMotion: v })} />
        <Switch label="Increase line spacing" checked={display.relaxedSpacing} onChange={(v) => set({ relaxedSpacing: v })} />
        <Switch label="Plain-language mode" description="Simpler wording for key instructions." checked={display.plainLanguage} onChange={(v) => set({ plainLanguage: v })} />
      </div>
    </Dialog>
  );
}

export function AppShell() {
  const state = useAppState();
  const dispatch = useDispatch();
  const { journey } = useDerived();
  const tour = useTour();
  const { notify } = useToast();
  const location = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [quick, setQuick] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const collapsed = state.display.sidebarCollapsed;
  const current = ALL.find((i) => (i.to === '/' ? location.pathname === '/' : location.pathname.startsWith(i.to)));

  useEffect(() => {
    document.title = `${current?.label ?? 'Page'} — AccessPath`;
    setDrawer(false);
    window.scrollTo(0, 0);
  }, [location.pathname, current?.label]);

  const journeyOptions = [
    { label: 'Fictional demo scenarios', items: DEMO_SCENARIOS },
    { label: 'Your saved journeys', items: state.savedJourneys },
  ].filter((g) => g.items.length);

  const selector = (
    <div className="flex min-w-0 items-center gap-2">
      <label htmlFor="scenario-select" className="shrink-0 text-xs font-medium text-ink-2">
        Scenario
      </label>
      <select
        id="scenario-select"
        className="ap-control ap-control-sm max-w-[260px]"
        value={journey.id}
        onChange={(e) => {
          dispatch({ type: 'SET_ACTIVE_JOURNEY', id: e.target.value });
          notify('Scenario changed. All results were recalculated.', 'info');
        }}
      >
        {journeyOptions.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.items.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );

  return (
    <div className="min-h-screen">
      <a href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); mainRef.current?.scrollIntoView(); }} className="sr-only-focusable fixed left-3 top-3 z-[100] rounded-md bg-brand px-3 py-2 text-sm font-medium text-on-brand">
        Skip to content
      </a>
      <aside className={cx('print-hide fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface lg:flex', collapsed ? 'w-16' : 'w-[228px]')}>
        <div className={cx('flex h-[60px] items-center border-b border-line', collapsed ? 'justify-center px-2' : 'px-4')}>
          <Logo compact={collapsed} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <NavList collapsed={collapsed} />
        </div>
        <div className={cx('px-2 pb-1', collapsed && 'flex justify-center')}>
          <IconButton
            label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            icon={collapsed ? PanelLeftOpen : PanelLeftClose}
            tooltipSide="right"
            size="sm"
            onClick={() => dispatch({ type: 'SET_DISPLAY', display: { sidebarCollapsed: !collapsed } })}
          />
        </div>
        <PrivacyFooter collapsed={collapsed} />
      </aside>

      <Dialog open={drawer} onClose={() => setDrawer(false)} title="Navigation" variant="drawer">
        <div className="-mx-3">
          <NavList collapsed={false} onNavigate={() => setDrawer(false)} />
        </div>
        <PrivacyFooter collapsed={false} />
      </Dialog>
      <QuickSettings open={quick} onClose={() => setQuick(false)} />

      <div className={cx('flex min-h-screen flex-col', collapsed ? 'lg:pl-16' : 'lg:pl-[228px]')}>
        <header className="print-hide sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
          <div className="flex h-[60px] items-center gap-3 px-3 sm:px-5">
            <div className="lg:hidden">
              <IconButton label="Open navigation" icon={Menu} onClick={() => setDrawer(true)} />
            </div>
            <div className="lg:hidden">
              <Logo compact />
            </div>
            <nav aria-label="Breadcrumb" className="hidden min-w-0 md:block">
              <ol className="flex items-center gap-1.5 text-sm">
                <li className="text-muted">AccessPath</li>
                <li aria-hidden="true" className="text-muted">/</li>
                <li aria-current="page" className="truncate font-medium text-ink">
                  {current?.label ?? 'Page'}
                </li>
              </ol>
            </nav>
            <div className="ml-auto flex items-center gap-2">
              <div className="hidden sm:block">{selector}</div>
              {journey.isDemo && (
                <span className="hidden xl:inline-flex">
                  <Badge tone="warn">Fictional demo data</Badge>
                </span>
              )}
              <IconButton label="Display preferences" icon={Contrast} onClick={() => setQuick(true)} />
              <Link to="/help" aria-label="Help and methodology" title="Help and methodology" className="inline-flex size-9 items-center justify-center rounded-md text-ink-2 hover:bg-subtle hover:text-ink">
                <CircleHelp aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </div>
          <div className="flex items-center gap-2 border-t border-line px-3 py-2 sm:hidden">{selector}</div>
        </header>
        <main id="main" ref={mainRef} tabIndex={-1} className={cx("print-main mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 outline-none sm:px-6", tour.active && "pb-64")}>
          {state.storageNotice && (
            <Notice tone="warn" role="status" className="mb-4" action={<button type="button" className="text-xs font-medium underline" onClick={() => dispatch({ type: 'SET_STORAGE_NOTICE', message: null })}>Dismiss</button>}>
              {state.storageNotice}
            </Notice>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
