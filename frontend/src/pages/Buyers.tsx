import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { Data } from '@/components/Data';
import { Pager } from '@/components/Pager';
import { StateSwitch } from '@/components/StateSwitch';
import { flagPoints, singleBidPoints } from '@/features/charts/points';
import { RateInterval } from '@/features/charts/RateInterval';
import { RuleCounts } from '@/features/charts/RuleCounts';
import { YearChart } from '@/features/charts/YearChart';
import { buyerPath } from '@/features/tenders/links';
import { get, type BuyerProfile, type BuyerRow, type Page } from '@/lib/api';
import { count, percent, SOURCE_NAMES } from '@/lib/format';
import { useSource } from '@/lib/source';

function BuyerList() {
  const source = useSource();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const buyers = useQuery({
    queryKey: ['buyers', source, page],
    queryFn: () => get<Page<BuyerRow>>('/buyers', { source, page }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1>Buyers in {SOURCE_NAMES[source]}</h1>
        <StateSwitch />
      </div>
      <p className="mt-2">
        The largest buyers come first. Choose one to compare it with the others.
      </p>
      <div className="mt-6">
        <Data query={buyers} height="60rem">
          {(data) => (
            <>
              <table className="w-full text-left">
                <thead className="border-b border-input">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Buyer</th>
                    <th className="py-2 pr-3 text-right font-medium">Tenders</th>
                    <th className="py-2 pr-3 text-right font-medium">Flagged</th>
                    {source === 'assam' && (
                      <th className="py-2 text-right font-medium">One bid, adjusted</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => (
                    <tr key={row.buyer} className="border-b align-top">
                      <td className="py-2.5 pr-3">
                        <Link className="text-link" to={buyerPath(source, row.buyer)}>
                          {row.buyer}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3 text-right">{count(row.tenders)}</td>
                      <td className="py-2.5 pr-3 text-right">{percent(row.flagged.rate, 1)}</td>
                      {source === 'assam' && (
                        <td className="py-2.5 text-right">
                          {row.adjusted_single_bid
                            ? percent(row.adjusted_single_bid.rate, 1)
                            : 'not known'}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager
                page={data.page}
                pageSize={data.pageSize}
                total={data.total}
                onPage={(next) => {
                  setParams({ source, page: String(next) });
                  window.scrollTo(0, 0);
                }}
              />
            </>
          )}
        </Data>
      </div>
    </>
  );
}

function Profile({ buyer }: { buyer: string }) {
  const source = useSource();
  const profile = useQuery({
    queryKey: ['buyer', source, buyer],
    queryFn: () => get<BuyerProfile>('/buyers/profile', { source, buyer }),
  });
  return (
    <>
      <Link className="text-link" to={`/buyers?source=${source}`}>
        All buyers in {SOURCE_NAMES[source]}
      </Link>
      <h1 className="mt-3">{buyer}</h1>
      <div className="mt-2">
        <Data query={profile} height="50rem">
          {(data) => (
            <>
              <p>
                {count(data.flagged.count)} of {count(data.tenders)} tenders have a flag (
                {percent(data.flagged.rate, 1)}). For all buyers in {SOURCE_NAMES[source]} it is{' '}
                {percent(data.all_buyers.flagged.rate, 1)}.
              </p>
              <Link
                className="button mt-4"
                to={`/tenders?${new URLSearchParams({ source, buyer })}`}
              >
                See its tenders
              </Link>
              <div className="mt-10 grid gap-10 lg:grid-cols-2">
                <section aria-labelledby="single">
                  <h2 id="single" className="mb-3">
                    How often it gets only one bid
                  </h2>
                  {data.adjusted_single_bid && data.all_buyers.single_bid.rate !== null ? (
                    <>
                      <RateInterval
                        own={data.adjusted_single_bid}
                        all={data.all_buyers.single_bid.rate}
                      />
                      <p className="mt-3">
                        {count(data.single_bid.count ?? 0)} of {count(data.single_bid.known ?? 0)}{' '}
                        tenders with a known bid count got one bid
                        {data.single_bid.rate !== null && ` (${percent(data.single_bid.rate, 1)})`}.
                        The adjusted rate moves small samples towards the average, so a buyer with
                        few tenders cannot top the list by chance.
                      </p>
                      {data.rank && (
                        <p className="mt-2">
                          Its adjusted rate is number {data.rank.position} of {data.rank.of}, where
                          1 is the highest.
                        </p>
                      )}
                    </>
                  ) : (
                    <p>{data.single_bid.reason}</p>
                  )}
                </section>
                <section aria-labelledby="rules">
                  <h2 id="rules" className="mb-3">
                    What was flagged
                  </h2>
                  <RuleCounts source={source} rows={data.by_rule} buyer={buyer} />
                </section>
                <YearChart
                  title="How often are its tenders flagged?"
                  points={flagPoints(data.by_year)}
                  part="flagged tenders"
                  whole="all tenders"
                  note="A rate from a small number of tenders can jump by chance."
                />
                {source === 'assam' && data.single_bid.rate !== null && (
                  <YearChart
                    title="How often does it get only one bid?"
                    points={singleBidPoints(data.by_year)}
                    part="one bid"
                    whole="tenders with a known bid count"
                    note="Not adjusted for sample size. Years after 2020-21 are incomplete."
                  />
                )}
              </div>
            </>
          )}
        </Data>
      </div>
    </>
  );
}

export default function Buyers() {
  const [params] = useSearchParams();
  const buyer = params.get('buyer');
  return buyer ? <Profile buyer={buyer} /> : <BuyerList />;
}
