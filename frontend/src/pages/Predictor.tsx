import { useMutation, useQuery } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { Link } from 'react-router';
import { Data } from '@/components/Data';
import { Effects } from '@/features/predict/Effects';
import { change, get, type Filters, type Prediction } from '@/lib/api';
import { count, fiscalYear, percent } from '@/lib/format';

const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Date(2020, i, 1).toLocaleString('en-IN', { month: 'long' }),
);

const numberOrNull = (value: FormDataEntryValue | null) => (value ? Number(value) : null);

function Result({ data }: { data: Prediction }) {
  const { compared_with: other } = data;
  return (
    <div className="note-sheet">
      <h2>About {percent(data.probability)} for only one bid</h2>
      <p className="mt-2">
        This is higher than for {other.higher_than_percent}% of the {count(other.tenders)} Assam
        tenders of {fiscalYear(other.fiscal_year)}. In that year {percent(other.single_bid_rate)}{' '}
        got one bid.
      </p>
      <p className="mt-2">
        {data.buyer_history
          ? `This buyer has ${count(data.buyer_history.tenders)} earlier tenders with a known bid count, and ${count(data.buyer_history.single_bids)} of them got one bid.`
          : 'The model has no history for this buyer, so it uses the state average.'}
      </p>
      <h3 className="mt-4">Main reasons in the model</h3>
      <Effects effects={data.main_effects} />
      <p className="mt-4 text-sm">{data.warning}</p>
      <Link className="text-link text-sm" to="/methodology#model">
        Results of the model
      </Link>
    </div>
  );
}

function Form({
  filters,
  onSubmit,
  busy,
}: {
  filters: Filters;
  onSubmit: (body: object) => void;
  busy: boolean;
}) {
  const select = (label: string, name: string, options: string[], first?: string) => (
    <label className="grid gap-1">
      <span>{label}</span>
      <select name={name} className="field" required defaultValue={first ?? ''}>
        {!first && (
          <option value="" disabled>
            Choose one
          </option>
        )}
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSubmit({
      title: form.get('title'),
      buyer: form.get('buyer'),
      category: form.get('category'),
      product_category: form.get('product_category'),
      tender_type: form.get('tender_type'),
      estimated_value: numberOrNull(form.get('estimated_value')),
      bid_validity_days: numberOrNull(form.get('bid_validity_days')),
      month: MONTHS.indexOf(String(form.get('month'))) + 1,
    });
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <label className="grid gap-1">
        <span>Title</span>
        <input
          name="title"
          className="field"
          required
          minLength={3}
          maxLength={1000}
          placeholder="Construction of a road in Dhubri"
        />
      </label>
      {select('Buyer', 'buyer', filters.buyers)}
      <div className="grid gap-4 sm:grid-cols-2">
        {select('Category', 'category', filters.categories)}
        {select('Product category', 'product_category', filters.product_categories)}
        {select('Tender type', 'tender_type', filters.tender_types, 'Open Tender')}
        {select('Month of publication', 'month', MONTHS, 'January')}
        <label className="grid gap-1">
          <span>Estimated value in rupees (optional)</span>
          <input name="estimated_value" className="field" type="number" min="1" step="any" />
        </label>
        <label className="grid gap-1">
          <span>Bid validity in days (optional)</span>
          <input name="bid_validity_days" className="field" type="number" min="1" max="3650" />
        </label>
      </div>
      <button type="submit" className="button justify-self-start" disabled={busy}>
        Estimate the chance
      </button>
    </form>
  );
}

export default function Predictor() {
  const filters = useQuery({
    queryKey: ['filters', 'assam'],
    queryFn: () => get<Filters>('/filters', { source: 'assam' }),
  });
  const predict = useMutation({
    mutationFn: (body: object) => change<Prediction>('POST', '/predict', body),
  });
  return (
    <>
      <h1>Will a new tender get only one bid?</h1>
      <p className="mt-2">
        Enter what is known on the day an Assam tender is published. The model learned from tenders
        of 2016-17 to 2019-20.
      </p>
      <div className="mt-8 grid items-start gap-10 lg:grid-cols-2">
        <Data query={filters} height="30rem">
          {(data) => (
            <Form
              filters={data}
              busy={predict.isPending}
              onSubmit={(body) => predict.mutate(body)}
            />
          )}
        </Data>
        <div aria-live="polite">
          {predict.data && <Result data={predict.data} />}
          {predict.error && <p role="alert">No estimate was made. {predict.error.message}</p>}
          {predict.isIdle && (
            <p className="text-muted-foreground">
              The estimate and its main reasons will appear here.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
