import type { Effect } from '@/lib/api';
import { featureName } from '@/lib/rules';

/** The month is two numbers inside the model, but one fact to a reader. */
function byName(effects: Effect[]) {
  const sums = new Map<string, number>();
  for (const { feature, effect } of effects) {
    const name = featureName(feature);
    sums.set(name, (sums.get(name) ?? 0) + effect);
  }
  return [...sums].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
}

export function Effects({ effects }: { effects: Effect[] }) {
  return (
    <ul className="grid gap-1">
      {byName(effects).map(([name, effect]) => (
        <li key={name}>
          {name}: <strong>{effect > 0 ? 'raises' : 'lowers'}</strong> the estimate
        </li>
      ))}
    </ul>
  );
}
