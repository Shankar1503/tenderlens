import { ArrowDown, ArrowUp } from 'lucide-react';
import { Link } from 'react-router';
import { FlagMark } from '@/components/FlagMark';
import type { TenderRow } from '@/lib/api';
import { count, date, NOT_RECORDED, tenderValue } from '@/lib/format';
import { tenderPath } from './links';

const COLUMNS = [
  { key: 'score', name: 'Priority', className: 'text-right' },
  { key: 'published_at', name: 'Published', className: 'hidden md:table-cell' },
  { key: 'estimated_value', name: 'Estimated value', className: 'hidden text-right md:table-cell' },
  { key: 'bid_count', name: 'Bids', className: 'hidden text-right md:table-cell' },
] as const;

interface Props {
  rows: TenderRow[];
  sort: string;
  order: string;
  onSort: (sort: string, order: string) => void;
}

export function TenderTable({ rows, sort, order, onSort }: Props) {
  return (
    <table className="w-full text-left">
      <caption className="sr-only">Tenders that match the search</caption>
      <thead className="border-b border-input">
        <tr>
          <th scope="col" className="py-2 pr-4 font-medium">
            Tender
          </th>
          {COLUMNS.map(({ key, name, className }) => {
            const active = sort === key;
            const Arrow = order === 'asc' ? ArrowUp : ArrowDown;
            return (
              <th
                key={key}
                scope="col"
                aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : undefined}
                className={`py-2 pl-4 font-medium ${className}`}
              >
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap hover:underline"
                  onClick={() => onSort(key, active && order === 'desc' ? 'asc' : 'desc')}
                >
                  {name}
                  {active && <Arrow aria-hidden className="size-4" />}
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row._id} className="border-b align-top">
            <td className="py-3 pr-4">
              <Link
                className="text-link line-clamp-3 [overflow-wrap:anywhere]"
                to={tenderPath(row.source, row._id)}
              >
                {row.title}
              </Link>
              <div className="mt-1 text-sm text-muted-foreground">
                {row.buyer}
                <span className="md:hidden">
                  , {date(row.published_at)}. Value:{' '}
                  {tenderValue(row.estimated_value, row.value_currency)}. Bids:{' '}
                  {row.bid_count === null ? NOT_RECORDED : count(row.bid_count)}
                </span>
              </div>
              {row.flags.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-x-4 text-sm">
                  {row.flags.map((rule) => (
                    <FlagMark key={rule} rule={rule} />
                  ))}
                </div>
              )}
            </td>
            <td className="py-3 pl-4 text-right font-semibold">{Math.round(row.score)}</td>
            <td className="hidden py-3 pl-4 whitespace-nowrap md:table-cell">
              {date(row.published_at)}
            </td>
            <td className="hidden py-3 pl-4 text-right md:table-cell">
              {tenderValue(row.estimated_value, row.value_currency)}
            </td>
            <td className="hidden py-3 pl-4 text-right md:table-cell">
              {row.bid_count === null ? NOT_RECORDED : count(row.bid_count)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
