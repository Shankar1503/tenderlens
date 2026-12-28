import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { Data } from '@/components/Data';
import { FlagMark } from '@/components/FlagMark';
import { useSession } from '@/features/auth/session';
import { Effects } from '@/features/predict/Effects';
import { buyerPath, tenderPath } from '@/features/tenders/links';
import { ReviewForm } from '@/features/tenders/ReviewForm';
import { get, type Source, type Tender } from '@/lib/api';
import { count, date, NOT_RECORDED, percent, SOURCE_NAMES, tenderValue } from '@/lib/format';
import { ruleName } from '@/lib/rules';

const RULE_WEIGHT = 70;
const ANOMALY_WEIGHT = 30;

const ISSUES: Record<string, string> = {
  value_zero: 'The source gives an estimated value of zero, so it is treated as missing.',
  value_under_1000: 'The estimated value is under ₹1,000, which may be a typing error.',
  window_over_180_days: 'The bidding window is over 180 days, which may be a typing error.',
  deadline_before_publication: 'The deadline is before the publication date, so it is not used.',
};

function Score({ tender }: { tender: Tender }) {
  const rules = RULE_WEIGHT * tender.score_parts.rules;
  const anomaly = ANOMALY_WEIGHT * tender.score_parts.anomaly;
  return (
    <section aria-labelledby="score">
      <h2 id="score">Priority {Math.round(tender.score)} of 100</h2>
      <div aria-hidden className="mt-3 flex h-3 gap-0.5 rounded-sm bg-muted">
        <span className="rounded-l-sm bg-series" style={{ width: `${rules}%` }} />
        <span className="rounded-r-sm bg-series-2" style={{ width: `${anomaly}%` }} />
      </div>
      <dl className="mt-3 grid gap-1">
        <div className="flex items-center gap-2">
          <span aria-hidden className="size-3 rounded-sm bg-series" />
          <dt>Flags</dt>
          <dd className="ml-auto tabular-nums">
            {rules.toFixed(1)} of {RULE_WEIGHT}
          </dd>
        </div>
        <div className="flex items-center gap-2">
          <span aria-hidden className="size-3 rounded-sm bg-series-2" />
          <dt>Unusual combination of values</dt>
          <dd className="ml-auto tabular-nums">
            {anomaly.toFixed(1)} of {ANOMALY_WEIGHT}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-sm">
        {percent(tender.evidence)} of the checks, by weight, could be made with the recorded data.
        {tender.evidence < 0.5 && ' A low score here may only mean that data is missing.'}
      </p>
      <p className="mt-2 text-sm">
        The score says where to look first. It is not a probability.{' '}
        <Link className="text-link" to="/methodology#score">
          How it is calculated
        </Link>
      </p>
    </section>
  );
}

function Checks({ tender }: { tender: Tender }) {
  const session = useSession();
  const canEdit = Boolean(session.data?.username);
  const flagged = tender.checks.filter((check) => check.result === 'flagged');
  const others = tender.checks.filter((check) => check.result !== 'flagged');
  const results = {
    clear: () => 'nothing unusual',
    not_assessed: (reason: string | null) => `not assessed, because ${reason ?? 'data is missing'}`,
    not_applicable: () => 'does not apply to this tender',
    flagged: () => '',
  };
  return (
    <section aria-labelledby="flags">
      <h2 id="flags">
        {flagged.length ? 'Why this tender is worth a look' : 'No flags on the available data'}
      </h2>
      <div className="mt-3 grid gap-4">
        {flagged.map((check) => (
          <article key={check.rule_id} className="note-sheet">
            <h3>
              <FlagMark rule={check.rule_id} />
            </h3>
            <p className="mt-1">{check.explanation}</p>
            <ReviewForm
              source={tender.source}
              tenderId={tender._id}
              ruleId={check.rule_id}
              review={tender.reviews.find((review) => review.rule_id === check.rule_id)}
              canEdit={canEdit}
            />
          </article>
        ))}
      </div>
      <h3 className="mt-6">Other checks</h3>
      <ul className="mt-1 grid gap-1">
        {others.map((check) => (
          <li key={check.rule_id}>
            {ruleName(check.rule_id)}: {results[check.result](check.reason)}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Facts({ tender }: { tender: Tender }) {
  const missingHere =
    tender.source === 'hp_health' ? 'not available for this source' : NOT_RECORDED;
  const facts: [string, string][] = [
    ['Estimated value', tenderValue(tender.estimated_value, tender.value_currency)],
    ['Bids received', tender.bid_count === null ? NOT_RECORDED : count(tender.bid_count)],
    ['Category', `${tender.category}, ${tender.product_category}`],
    ['Tender type', tender.tender_type ?? missingHere],
    ['Location', tender.location ?? missingHere],
    ['Stage', tender.stage ?? missingHere],
    ['Status', tender.status ?? missingHere],
    ['Tender ID', tender._id],
  ];
  return (
    <section aria-labelledby="facts">
      <h2 id="facts">Facts</h2>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2">
        {facts.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="[overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {tender.quality_issues.length > 0 && (
        <ul className="mt-3 grid gap-1 text-sm">
          {tender.quality_issues.map((issue) => (
            <li key={issue}>{ISSUES[issue] ?? issue}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Timeline({ tender }: { tender: Tender }) {
  const steps = [
    ['Published', tender.published_at],
    ['Deadline for bids', tender.bid_deadline],
    ['Bids opened', tender.bid_opening_at],
  ] as const;
  return (
    <section aria-labelledby="timeline">
      <h2 id="timeline">Timeline</h2>
      <ol className="mt-3 border-l-2 border-input">
        {steps.map(([name, value]) => (
          <li
            key={name}
            className="relative pb-3 pl-5 before:absolute before:top-2 before:-left-[7px] before:size-3 before:rounded-full before:bg-foreground"
          >
            {name} <strong>{date(value)}</strong>
          </li>
        ))}
      </ol>
      <p>
        Approximate bidding window:{' '}
        {tender.bidding_window_days === null
          ? NOT_RECORDED
          : `${tender.bidding_window_days.toFixed(1)} days`}
        . The dates are the latest published ones, so an extension cannot be seen.
      </p>
    </section>
  );
}

function Estimate({ tender }: { tender: Tender }) {
  if (tender.source !== 'assam') return null;
  return (
    <section aria-labelledby="estimate">
      <h2 id="estimate">Estimate on publication day</h2>
      {tender.single_bid_probability === null ? (
        <p className="mt-2">
          Not shown, because this tender is from the years that trained the model.
        </p>
      ) : (
        <>
          <p className="mt-2">
            Estimated probability of receiving only one bid:{' '}
            <strong>{percent(tender.single_bid_probability)}</strong>. This is a statistical
            estimate, not a judgement of the buyer.
          </p>
          <h3 className="mt-3">Main reasons in the model</h3>
          <Effects effects={tender.main_effects ?? []} />
          <p className="mt-3 text-sm">
            The model is weak and is not part of the priority score.{' '}
            <Link className="text-link" to="/methodology#model">
              Results of the model
            </Link>
          </p>
        </>
      )}
    </section>
  );
}

function Similar({ tender }: { tender: Tender }) {
  return (
    <section aria-labelledby="similar">
      <h2 id="similar">Tenders with similar titles</h2>
      {tender.similar.length === 0 ? (
        <p className="mt-2">No other title is close enough.</p>
      ) : (
        <ul className="mt-2">
          {tender.similar.map((item) => (
            <li key={item._id} className="border-b py-3">
              <Link
                className="text-link [overflow-wrap:anywhere]"
                to={tenderPath(tender.source, item._id)}
              >
                {item.title}
              </Link>
              <div className="text-sm text-muted-foreground">
                {item.buyer}, {date(item.published_at)}. {percent(item.similarity)} word match
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function TenderDetail() {
  const { source, id } = useParams() as { source: Source; id: string };
  const tender = useQuery({
    queryKey: ['tender', source, id],
    queryFn: () => get<Tender>(`/tenders/${encodeURIComponent(source)}/${encodeURIComponent(id)}`),
  });
  return (
    <Data query={tender} height="60rem">
      {(data) => (
        <>
          <h1 className="max-w-[40ch] text-2xl [overflow-wrap:anywhere]">{data.title}</h1>
          <p className="mt-2">
            <Link className="text-link" to={buyerPath(data.source, data.buyer)}>
              {data.buyer}
            </Link>
            , {SOURCE_NAMES[data.source]}
          </p>
          <div className="mt-8 grid gap-10 lg:grid-cols-[3fr_2fr]">
            <div className="grid content-start gap-10">
              <Checks tender={data} />
              <Similar tender={data} />
            </div>
            <div className="grid content-start gap-10">
              <Score tender={data} />
              <Facts tender={data} />
              <Timeline tender={data} />
              <Estimate tender={data} />
            </div>
          </div>
        </>
      )}
    </Data>
  );
}
