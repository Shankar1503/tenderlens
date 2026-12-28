import { Link, useLocation } from 'react-router';
import type { Source } from '@/lib/api';
import { SOURCE_NAMES } from '@/lib/format';
import { useSource } from '@/lib/source';

/** Changing the state starts afresh, because filters of one state mean nothing in the other. */
export function StateSwitch() {
  const current = useSource();
  const { pathname } = useLocation();
  return (
    <nav aria-label="State" className="inline-flex rounded-md border border-input p-0.5">
      {(Object.keys(SOURCE_NAMES) as Source[]).map((source) => (
        <Link
          key={source}
          to={`${pathname}?source=${source}`}
          aria-current={source === current ? 'true' : undefined}
          className="inline-flex min-h-10 items-center rounded-sm px-3 aria-[current]:bg-foreground aria-[current]:text-background"
        >
          {SOURCE_NAMES[source]}
        </Link>
      ))}
    </nav>
  );
}
