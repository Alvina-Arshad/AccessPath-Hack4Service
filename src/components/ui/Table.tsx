import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

export type SortDir = 'asc' | 'desc';

export function SortTh<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  className,
}: {
  label: ReactNode;
  sortKey: K;
  sort: { key: K; dir: SortDir };
  onSort: (key: K) => void;
  className?: string;
}) {
  const active = sort.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={className}>
      <button type="button" onClick={() => onSort(sortKey)} className={cx('-mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-ink', active && 'text-ink')}>
        {label}
        <Icon aria-hidden="true" className={cx('size-3.5', !active && 'opacity-60')} />
        <span className="sr-only">{active ? `, sorted ${sort.dir === 'asc' ? 'ascending' : 'descending'}` : ', sortable'}</span>
      </button>
    </th>
  );
}

export function nextSort<K extends string>(current: { key: K; dir: SortDir }, key: K): { key: K; dir: SortDir } {
  return current.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' };
}

/** Horizontal scroll only when the viewport is narrower than the table. */
export function TableWrap({ children, label }: { children: ReactNode; label: string }) {
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="overflow-x-auto rounded-md border border-line" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}
