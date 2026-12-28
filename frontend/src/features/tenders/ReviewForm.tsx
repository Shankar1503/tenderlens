import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { change, type Review, type Source, type Verdict } from '@/lib/api';
import { date } from '@/lib/format';
import { ruleName, VERDICTS } from '@/lib/rules';

interface Props {
  source: Source;
  tenderId: string;
  ruleId: string;
  review: Review | undefined;
  canEdit: boolean;
}

/** Everyone sees the review. Only a signed-in analyst can change it. */
export function ReviewForm({ source, tenderId, ruleId, review, canEdit }: Props) {
  const [editing, setEditing] = useState(false);
  const client = useQueryClient();
  const path = `/tenders/${source}/${tenderId}/reviews/${ruleId}`;
  const done = async () => {
    await client.invalidateQueries({ queryKey: ['tender', source, tenderId] });
    setEditing(false);
  };
  const save = useMutation({
    mutationFn: (body: { verdict: Verdict; note: string }) => change('PUT', path, body),
    onSuccess: done,
  });
  const remove = useMutation({ mutationFn: () => change('DELETE', path), onSuccess: done });
  const error = save.error ?? remove.error;

  if (!editing) {
    return (
      <div className="mt-3 border-t border-note-rule pt-3">
        {review ? (
          <>
            <p>
              Analyst review: <strong>{VERDICTS[review.verdict]}</strong>, {date(review.updated_at)}
            </p>
            {review.note && <p className="[overflow-wrap:anywhere]">{review.note}</p>}
          </>
        ) : (
          <p className="text-sm">No analyst has reviewed this flag yet.</p>
        )}
        {canEdit && (
          <button type="button" className="button-quiet mt-2" onClick={() => setEditing(true)}>
            {review ? 'Change review' : 'Review this flag'}
          </button>
        )}
      </div>
    );
  }
  return (
    <form
      aria-label={`Review: ${ruleName(ruleId)}`}
      className="mt-3 grid gap-3 border-t border-note-rule pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        save.mutate({
          verdict: form.get('verdict') as Verdict,
          note: String(form.get('note')),
        });
      }}
    >
      <fieldset>
        <legend className="font-medium">Your verdict</legend>
        <div className="flex flex-wrap gap-x-5">
          {Object.entries(VERDICTS).map(([value, label], i) => (
            <label key={value} className="inline-flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="verdict"
                value={value}
                required
                autoFocus={review ? review.verdict === value : i === 0}
                defaultChecked={review?.verdict === value}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="grid gap-1">
        <span className="font-medium">Note (optional, everyone can read it)</span>
        <textarea
          name="note"
          rows={3}
          maxLength={1000}
          defaultValue={review?.note}
          className="field h-auto py-2"
        />
      </label>
      {error && <p role="alert">The review was not saved. {error.message}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="button" disabled={save.isPending}>
          Save review
        </button>
        <button type="button" className="button-quiet" onClick={() => setEditing(false)}>
          Cancel
        </button>
        {review && (
          <button
            type="button"
            className="button-quiet"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Remove review
          </button>
        )}
      </div>
    </form>
  );
}
