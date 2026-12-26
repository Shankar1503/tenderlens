import { pipelineRuns } from '../db/models.js';

const saved = new Map<string, { run: string; value: unknown }>();

/** Tender data changes only when the pipeline runs, so a summary is kept until the next run. */
export async function perRun<T>(key: string, calculate: () => Promise<T>): Promise<T> {
  const latest = await pipelineRuns().findOne({}, { sort: { finished_at: -1 } });
  const run = latest?._id ?? 'none';
  const hit = saved.get(key);
  if (hit?.run === run) return hit.value as T;
  const value = await calculate();
  saved.set(key, { run, value });
  return value;
}
