import { Link } from 'react-router';
import { FlagMark } from '@/components/FlagMark';
import type { RuleCount, Source } from '@/lib/api';
import { count } from '@/lib/format';

interface Props {
  source: Source;
  rows: RuleCount[];
  buyer?: string;
}

/** Each bar leads to the tenders it counts. */
export function RuleCounts({ source, rows, buyer }: Props) {
  if (!rows.length) return <p>No flags raised on the available data.</p>;
  const most = Math.max(...rows.map((row) => row.tenders));
  const sorted = [...rows].sort((a, b) => b.tenders - a.tenders);
  return (
    <ul className="grid gap-3">
      {sorted.map((row) => {
        const query = new URLSearchParams({ source, rule: row.rule_id, ...(buyer && { buyer }) });
        return (
          <li key={row.rule_id}>
            <Link to={`/tenders?${query}`} className="group block">
              <span className="flex justify-between gap-3">
                <span className="group-hover:underline">
                  <FlagMark rule={row.rule_id} />
                </span>
                <span className="tabular-nums">
                  {count(row.tenders)} {row.tenders === 1 ? 'tender' : 'tenders'}
                </span>
              </span>
              <span
                aria-hidden
                className="mt-1 block h-2.5 rounded-r-sm bg-series"
                style={{ width: `${Math.max(0.5, (100 * row.tenders) / most)}%` }}
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
