import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { Data } from '@/components/Data';
import { Pager } from '@/components/Pager';
import { officeName } from '@/features/charts/office';
import { SupplierNetwork } from '@/features/charts/SupplierNetwork';
import { get, type Filters, type Page, type SupplierLink } from '@/lib/api';
import { count, percent } from '@/lib/format';

export default function Suppliers() {
  const [params, setParams] = useSearchParams();
  const buyer = params.get('buyer') ?? '';
  const page = Number(params.get('page')) || 1;
  const filters = useQuery({
    queryKey: ['filters', 'hp_health'],
    queryFn: () => get<Filters>('/filters', { source: 'hp_health' }),
  });
  const shares = useQuery({
    queryKey: ['suppliers', buyer, page],
    queryFn: () => get<Page<SupplierLink>>('/suppliers', { buyer, page, pageSize: 20 }),
    placeholderData: keepPreviousData,
  });
  const update = (next: Record<string, string>) => setParams({ source: 'hp_health', ...next });

  return (
    <>
      <h1>Who wins an office’s awards?</h1>
      <p className="mt-2">
        This page covers Himachal Pradesh only, because the Assam data has no complete list of
        winners. It shows suppliers with at least 5 awards from an office that made at least 10.
      </p>
      <p className="mt-2">
        A high share is not evidence of wrongdoing. Few qualified suppliers can explain it.
      </p>
      <label className="mt-6 grid max-w-md gap-1">
        <span>Buyer</span>
        <select
          className="field"
          value={buyer}
          onChange={(event) => update(event.target.value ? { buyer: event.target.value } : {})}
        >
          <option value="">All buyers</option>
          {filters.data?.buyers.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <div className="mt-8">
        <Data query={shares} height="50rem">
          {(data) =>
            data.total === 0 ? (
              <div className="rounded-md border p-6">
                <h2>No supplier reaches these limits</h2>
                <p className="mt-1">
                  This buyer has too few awards to compare.{' '}
                  <Link className="text-link" to="/suppliers?source=hp_health">
                    Show all buyers
                  </Link>
                </p>
              </div>
            ) : (
              <>
                <p role="status">
                  {count(data.total)} supplier and office pairs, highest share first
                </p>
                <div className="mt-4">
                  <SupplierNetwork links={data.items} />
                </div>
                <table className="mt-8 w-full text-left">
                  <caption className="sr-only">Supplier shares by office</caption>
                  <thead className="border-b border-input">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Supplier</th>
                      <th className="py-2 pr-3 font-medium">Office</th>
                      <th className="py-2 pr-3 text-right font-medium">Awards</th>
                      <th className="py-2 text-right font-medium">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((link) => (
                      <tr
                        key={`${link.office}/${link.supplier_key}`}
                        className="border-b align-top"
                      >
                        <td className="py-2.5 pr-3">{link.supplier_name}</td>
                        <td className="py-2.5 pr-3">
                          {officeName(link)}
                          {officeName(link) !== link.buyer && (
                            <div className="text-sm text-muted-foreground">{link.buyer}</div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                          {count(link.awards)} of {count(link.office_awards)}
                        </td>
                        <td className="py-2.5 text-right">{percent(link.share)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Pager
                  page={data.page}
                  pageSize={data.pageSize}
                  total={data.total}
                  onPage={(next) => update({ ...(buyer && { buyer }), page: String(next) })}
                />
                <p className="mt-6 text-sm">
                  Supplier names are free text in the source. One name may cover different people,
                  and one supplier may appear under several spellings.
                </p>
              </>
            )
          }
        </Data>
      </div>
    </>
  );
}
