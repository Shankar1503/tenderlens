import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Data } from '@/components/Data';
import { StateSwitch } from '@/components/StateSwitch';
import { flagPoints, singleBidPoints } from '@/features/charts/points';
import { RuleCounts } from '@/features/charts/RuleCounts';
import { YearChart } from '@/features/charts/YearChart';
import { buyerPath, tenderPath } from '@/features/tenders/links';
import {
  get,
  type Overview as OverviewData,
  type Page,
  type Tender,
  type TenderRow,
} from '@/lib/api';
import { count, date, percent, rupees, SOURCE_NAMES } from '@/lib/format';
import { ruleName } from '@/lib/rules';
import { useSource } from '@/lib/source';

/** The three highest scores, each with its reasons, on a note sheet. */
function FirstToReview() {
  const source = useSource();
  const top = useQuery({
    queryKey: ['tenders', source, 'first'],
    queryFn: () => get<Page<TenderRow>>('/tenders', { source, pageSize: 3 }),
  });
  const details = useQueries({
    queries: (top.data?.items ?? []).map(({ _id }) => ({
      queryKey: ['tender', source, _id],
      queryFn: () => get<Tender>(`/tenders/${source}/${_id}`),
    })),
  });
  return (
    <Data query={top} height="24rem">
      {({ items }) => (
        <ol className="grid gap-4">
          {items.map((tender, i) => (
            <li key={tender._id} className="note-sheet">
              <div className="flex items-start justify-between gap-4">
                <h3>
                  <Link className="text-link line-clamp-2" to={tenderPath(source, tender._id)}>
                    {tender.title}
                  </Link>
                </h3>
                <span className="shrink-0 whitespace-nowrap">
                  Priority <strong>{Math.round(tender.score)}</strong>
                </span>
              </div>
              <p className="mt-1 text-sm">
                {tender.buyer}, published {date(tender.published_at)}
              </p>
              <ul className="mt-2 grid gap-1">
                {details[i]?.data?.checks
                  .filter((check) => check.result === 'flagged')
                  .map((check) => (
                    <li key={check.rule_id}>
                      <strong>{ruleName(check.rule_id)}.</strong> {check.explanation}
                    </li>
                  ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </Data>
  );
}

function Facts({ data }: { data: OverviewData }) {
  const { single_bid, estimated_value } = data;
  const missing = data.tenders - estimated_value.known;
  return (
    <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-3">
      <div>
        <dt className="text-muted-foreground">Total estimated value</dt>
        <dd className="text-xl font-semibold">
          {estimated_value.total === null ? 'Not recorded' : rupees(estimated_value.total)}
        </dd>
        <dd className="text-sm">
          From {count(estimated_value.known)} tenders. The other {count(missing)} have no usable
          value{data.source === 'hp_health' && ' in rupees'}.
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Tenders with only one bid</dt>
        <dd className="text-xl font-semibold">
          {single_bid.rate === null ? 'Not analysed' : percent(single_bid.rate, 1)}
        </dd>
        <dd className="text-sm">
          {single_bid.rate === null
            ? single_bid.reason
            : `${count(single_bid.count!)} of ${count(single_bid.known!)} tenders with a known bid count, up to 2020-21.`}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Tenders with a flag</dt>
        <dd className="text-xl font-semibold">{percent(data.flagged.rate, 1)}</dd>
        <dd className="text-sm">{count(data.flagged.count)} tenders have one or more flags.</dd>
      </div>
    </dl>
  );
}

function Categories({ data }: { data: OverviewData }) {
  return (
    <table className="w-full text-left">
      <thead className="border-b border-input">
        <tr>
          <th className="py-2 pr-3 font-medium">Category</th>
          <th className="py-2 pr-3 text-right font-medium">Tenders</th>
          <th className="py-2 pr-3 text-right font-medium">Flagged</th>
          <th className="py-2 text-right font-medium">One bid</th>
        </tr>
      </thead>
      <tbody>
        {data.by_category.map((row) => (
          <tr key={row.category} className="border-b">
            <td className="py-2 pr-3">{row.category}</td>
            <td className="py-2 pr-3 text-right">{count(row.tenders)}</td>
            <td className="py-2 pr-3 text-right">{percent(row.flagged.rate, 1)}</td>
            <td className="py-2 text-right">
              {row.single_bid.rate === null ? 'not analysed' : percent(row.single_bid.rate, 1)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LargestBuyers({ data }: { data: OverviewData }) {
  return (
    <table className="w-full text-left">
      <thead className="border-b border-input">
        <tr>
          <th className="py-2 pr-3 font-medium">Buyer</th>
          <th className="py-2 pr-3 text-right font-medium">Tenders</th>
          <th className="py-2 text-right font-medium">Flagged</th>
        </tr>
      </thead>
      <tbody>
        {data.largest_buyers.map((row) => (
          <tr key={row.buyer} className="border-b">
            <td className="py-2 pr-3">
              <Link className="text-link" to={buyerPath(data.source, row.buyer)}>
                {row.buyer}
              </Link>
            </td>
            <td className="py-2 pr-3 text-right">{count(row.tenders)}</td>
            <td className="py-2 text-right">{percent(row.flagged.rate, 1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Overview() {
  const source = useSource();
  const overview = useQuery({
    queryKey: ['overview', source],
    queryFn: () => get<OverviewData>('/overview', { source }),
  });
  const state = SOURCE_NAMES[source];
  return (
    <>
      <StateSwitch />
      <Data query={overview} height="60rem">
        {(data) => (
          <>
            <h1 className="mt-6 max-w-[24ch] text-4xl">
              {count(data.flagged.count)} of {count(data.tenders)} {state} tenders are worth a human
              look
            </h1>
            <p className="mt-3">
              TenderLens compares each tender with similar ones and explains what stands out. An
              unusual pattern often has an ordinary reason.
            </p>
            <div className="mt-10 grid gap-10 lg:grid-cols-[3fr_2fr]">
              <section aria-labelledby="first">
                <h2 id="first">Where to look first</h2>
                <p className="mt-1 mb-4 text-muted-foreground">
                  The three tenders with the highest{' '}
                  <Link className="text-link" to="/methodology#score">
                    priority score
                  </Link>
                </p>
                <FirstToReview />
                <Link className="button mt-4" to={`/tenders?source=${source}`}>
                  Search all tenders
                </Link>
              </section>
              <section aria-labelledby="rules">
                <h2 id="rules">What was flagged</h2>
                <p className="mt-1 mb-4 text-muted-foreground">A tender can have several flags</p>
                <RuleCounts source={source} rows={data.by_rule} />
              </section>
            </div>
            <section aria-label="Totals" className="mt-12 border-y py-6">
              <Facts data={data} />
            </section>
            <section aria-label="Trends" className="mt-10 grid gap-10 lg:grid-cols-2">
              <YearChart
                title="How often is a tender flagged?"
                points={flagPoints(data.by_year)}
                part="flagged tenders"
                whole="all tenders"
                note="Years differ in how much data was recorded, so a change is not always a real trend."
              />
              {source === 'assam' ? (
                <YearChart
                  title="How often is there only one bid?"
                  points={singleBidPoints(data.by_year)}
                  part="one bid"
                  whole="tenders with a known bid count"
                  note="Bid counts after 2020-21 are incomplete, so those years have no rate."
                />
              ) : (
                <div>
                  <h3>How often is there only one bid?</h3>
                  <p className="mt-1">{data.single_bid.reason}</p>
                  <Link className="text-link" to="/suppliers?source=hp_health">
                    See supplier shares
                  </Link>
                </div>
              )}
            </section>
            <div className="mt-12 grid gap-10 lg:grid-cols-2">
              <section aria-labelledby="buyers">
                <h2 id="buyers" className="mb-2">
                  Largest buyers
                </h2>
                <LargestBuyers data={data} />
              </section>
              <section aria-labelledby="categories">
                <h2 id="categories" className="mb-2">
                  Categories
                </h2>
                <Categories data={data} />
              </section>
            </div>
          </>
        )}
      </Data>
    </>
  );
}
