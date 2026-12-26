import { ApiError } from '../core/errors.js';
import { Review, tenders, type Source, type VERDICTS } from '../db/models.js';

interface Target {
  source: Source;
  id: string;
  ruleId: string;
}

/** Saves the current verdict on one flag. A second review replaces the first. */
export async function saveReview(
  { source, id, ruleId }: Target,
  review: { verdict: (typeof VERDICTS)[number]; note: string },
  username: string,
) {
  const flagged = await tenders(source).countDocuments({ _id: id, flags: ruleId }, { limit: 1 });
  if (!flagged) throw new ApiError(404, 'flag_not_found', `Tender ${id} has no ${ruleId} flag`);
  const saved = { ...review, updated_at: new Date() };
  await Review.updateOne(
    { source, tender_id: id, rule_id: ruleId },
    { $set: { ...saved, reviewed_by: username } },
    { upsert: true, runValidators: true },
  );
  return { rule_id: ruleId, ...saved };
}

export async function deleteReview({ source, id, ruleId }: Target): Promise<void> {
  const result = await Review.deleteOne({ source, tender_id: id, rule_id: ruleId });
  if (!result.deletedCount) throw new ApiError(404, 'review_not_found', 'There is no review here');
}
