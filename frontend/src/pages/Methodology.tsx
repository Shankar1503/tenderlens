import model from '@docs/model-results.json';
import scores from '@docs/score-results.json';
import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { count, percent, SOURCE_NAMES } from '@/lib/format';
import { RULES } from '@/lib/rules';

const interval = ([low, high]: number[], digits = 2) =>
  `${low!.toFixed(digits)} to ${high!.toFixed(digits)}`;
const inPercent = ([low, high]: number[]) => `${percent(low!, 1)} to ${percent(high!, 1)}`;
const fewestKept = (kept: Record<string, number>) => Math.min(...Object.values(kept));

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid scroll-mt-4 gap-3">
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

export default function Methodology() {
  const { hash } = useLocation();
  // The page is downloaded on demand, so the browser cannot jump to the section by itself.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  const { test } = model;
  const { assam, hp_health } = scores;
  return (
    <div className="grid max-w-3xl gap-10">
      <header>
        <h1>How TenderLens works</h1>
        <p className="mt-3">
          TenderLens helps you decide which tenders to look at first. It does not decide whether
          anything is wrong. Every flag has a reason that you can check yourself.
        </p>
      </header>

      <Section id="flags" title="What a flag means">
        <p>
          A flag means a tender is unusual compared with similar tenders. Similar means the same
          kind of work, a similar value and the same year. If fewer than 30 tenders are similar, the
          group becomes wider.
        </p>
        <dl className="grid gap-4">
          {Object.entries(RULES).map(([id, rule]) => (
            <div key={id}>
              <dt className="font-semibold">{rule.name}</dt>
              <dd>
                {rule.meaning}{' '}
                <span className="text-muted-foreground">
                  Used for {rule.sources.map((source) => SOURCE_NAMES[source]).join(' and ')}.
                </span>
              </dd>
            </div>
          ))}
        </dl>
        <p>
          A seventh rule, for values just below an official limit, is switched off. The official
          limits could not be confirmed.
        </p>
        <p>
          The limits in these rules are a judgement. No list of confirmed cases exists, so nobody
          can say how accurate the flags are.
        </p>
      </Section>

      <Section id="score" title="Priority score">
        <p>
          The score runs from 0 to 100. Flags give up to 70 points, and stronger flags count more.
          An unusual combination of values gives up to 30 points. The score is not a probability.
        </p>
        <p>
          “Not assessed” is kept apart from “nothing unusual”. Each tender shows how much of the
          check was possible, so missing data does not look like a clean result.
        </p>
        <p>
          The order depends on the weights. When one weight changes by 20%, at least{' '}
          {fewestKept(assam.top_100_kept)} of the top 100 stay in Assam, and at least{' '}
          {fewestKept(hp_health.top_100_kept)} in Himachal Pradesh. Use the score as a starting
          point, not as an exact ranking.
        </p>
        <p>
          The unusual combinations come from an Isolation Forest. There are no true labels to test
          it with. As a sanity check, {assam.sanity_check.made_up_anomalies} tenders got extreme
          values, and the model placed {percent(assam.sanity_check.found_in_top_5pct)} of the Assam
          ones and {percent(hp_health.sanity_check.found_in_top_5pct)} of the Himachal Pradesh ones
          in its top 5%.
        </p>
      </Section>

      <Section id="model" title="Single-bid model">
        <p>
          The model estimates, on the day of publication, whether an Assam tender will get only one
          bid. <strong>It is weak.</strong> It is better than guessing, but not good enough to judge
          one tender, so it is not part of the priority score.
        </p>
        <table className="text-left">
          <caption className="pb-2 text-left">
            Test on {count(test.tenders)} tenders of 2020-21, which the model had never seen
          </caption>
          <thead className="border-b border-input">
            <tr>
              <th className="py-2 pr-3 font-medium">Measure</th>
              <th className="py-2 pr-3 text-right font-medium">Model</th>
              <th className="py-2 pr-3 text-right font-medium">Likely range</th>
              <th className="py-2 text-right font-medium">Guessing</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b">
              <td className="py-2 pr-3">ROC-AUC</td>
              <td className="py-2 pr-3 text-right">{test.roc_auc.value.toFixed(2)}</td>
              <td className="py-2 pr-3 text-right">{interval(test.roc_auc.ci95)}</td>
              <td className="py-2 text-right">0.50</td>
            </tr>
            <tr className="border-b">
              <td className="py-2 pr-3">PR-AUC</td>
              <td className="py-2 pr-3 text-right">{test.pr_auc.value.toFixed(2)}</td>
              <td className="py-2 pr-3 text-right">{interval(test.pr_auc.ci95)}</td>
              <td className="py-2 text-right">{test.base_rate.toFixed(2)}</td>
            </tr>
            <tr className="border-b">
              <td className="py-2 pr-3">One bid, among the top 5%</td>
              <td className="py-2 pr-3 text-right">{percent(test.precision_top_5pct.value, 1)}</td>
              <td className="py-2 pr-3 text-right">{inPercent(test.precision_top_5pct.ci95)}</td>
              <td className="py-2 text-right">{percent(test.base_rate, 1)}</td>
            </tr>
          </tbody>
        </table>
        <p>
          High estimates are too high. In the tenth of tenders with the highest estimates, the model
          expected {percent(model.test_calibration.at(-1)!.predicted)} and{' '}
          {percent(model.test_calibration.at(-1)!.actual)} got one bid.
        </p>
        <p>
          The reasons shown with an estimate explain the model. They do not explain why a tender got
          one bid. The bidding window is left out, because many deadlines change after publication.
        </p>
      </Section>

      <Section id="data" title="Data and its gaps">
        <ul className="grid list-disc gap-2 pl-5">
          <li>
            Assam: 39,409 tenders from 2016-17 to 2023-24. Bid counts are thin or missing after
            2020-21, so single-bid rates stop there.
          </li>
          <li>
            Himachal Pradesh: 3,791 tenders and 4,211 awards from 2012 to 2020. The source calls it
            health data, but 97% of the tenders are works.
          </li>
          <li>
            In Himachal Pradesh, 88% of tender values have no currency, so they are not added up or
            compared.
          </li>
          <li>
            The two states are different markets with different records. They are never combined or
            ranked together.
          </li>
          <li>
            A missing value is shown as “not recorded” or “not available for this source”, never as
            zero.
          </li>
          <li>The data is a past snapshot. TenderLens does not follow live tenders.</li>
        </ul>
      </Section>
    </div>
  );
}
