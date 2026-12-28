import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { Data } from '@/components/Data';
import { Pager } from '@/components/Pager';
import { StateSwitch } from '@/components/StateSwitch';
import { TenderFilters } from '@/features/tenders/TenderFilters';
import { TenderTable } from '@/features/tenders/TenderTable';
import { get, toUrl, type Page, type TenderRow } from '@/lib/api';
import { count } from '@/lib/format';
import { useSource } from '@/lib/source';

// On a phone the table has one column, so the order is chosen from a list.
const ORDERS = {
  'score desc': 'Highest priority',
  'published_at desc': 'Newest',
  'published_at asc': 'Oldest',
  'estimated_value desc': 'Highest value',
  'bid_count asc': 'Fewest bids',
};

const FILTERS = ['q', 'rule', 'buyer', 'category', 'year'];

export default function Tenders() {
  const source = useSource();
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort') ?? 'score';
  const order = params.get('order') ?? 'desc';
  const page = Number(params.get('page')) || 1;
  const chosen = Object.fromEntries(FILTERS.map((name) => [name, params.get(name) ?? '']));
  const query = { source, ...chosen, sort, order };

  const tenders = useQuery({
    queryKey: ['tenders', query, page],
    queryFn: () => get<Page<TenderRow>>('/tenders', { ...query, page }),
    placeholderData: keepPreviousData,
  });

  /** Any change other than the page goes back to page 1. */
  const update = (changes: Record<string, string>) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      next.delete('page');
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      return next;
    });

  const filtered = Object.values(chosen).some(Boolean);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1>Search tenders</h1>
        <StateSwitch />
      </div>
      <div className="mt-6">
        <TenderFilters key={source} onChange={(name, value) => update({ [name]: value })} />
      </div>
      <div className="mt-6">
        <Data query={tenders} height="60rem">
          {(data) => (
            <div className={tenders.isPlaceholderData ? 'opacity-60' : ''}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p role="status">
                  {count(data.total)} {data.total === 1 ? 'tender' : 'tenders'}
                  {filtered && ' match your filters'}
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  {filtered && (
                    <Link className="text-link" to={`/tenders?source=${source}`}>
                      Clear filters
                    </Link>
                  )}
                  {data.total > 0 && (
                    <a className="button-quiet" href={toUrl('/tenders/export.csv', query)} download>
                      Download CSV
                    </a>
                  )}
                </div>
              </div>
              {data.total === 0 ? (
                <div className="mt-6 rounded-md border p-6">
                  <h2>No tender matches these filters</h2>
                  <p className="mt-1">Try fewer words in the search, or clear the filters.</p>
                </div>
              ) : (
                <>
                  <label className="mt-4 grid gap-1 md:hidden">
                    <span>Sort by</span>
                    <select
                      className="field"
                      value={`${sort} ${order}`}
                      onChange={(event) => {
                        const [nextSort = '', nextOrder = ''] = event.target.value.split(' ');
                        update({ sort: nextSort, order: nextOrder });
                      }}
                    >
                      {Object.entries(ORDERS).map(([value, name]) => (
                        <option key={value} value={value}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <TenderTable
                    rows={data.items}
                    sort={sort}
                    order={order}
                    onSort={(nextSort, nextOrder) => update({ sort: nextSort, order: nextOrder })}
                  />
                  <Pager
                    page={data.page}
                    pageSize={data.pageSize}
                    total={data.total}
                    onPage={(next) => {
                      update({ page: String(next) });
                      window.scrollTo(0, 0);
                    }}
                  />
                </>
              )}
            </div>
          )}
        </Data>
      </div>
    </>
  );
}
