import type { Interval } from '@/lib/api';
import { percent } from '@/lib/format';

interface Props {
  own: Interval;
  /** The rate over all buyers. */
  all: number;
}

/** This buyer's adjusted rate with its 95% range, on the same scale as the state average. */
export function RateInterval({ own, all }: Props) {
  const max = Math.max(own.high, all) * 1.15;
  const x = (rate: number) => `${(100 * rate) / max}%`;
  return (
    <figure>
      <svg
        role="img"
        aria-label={`Adjusted rate ${percent(own.rate, 1)}, probably between ${percent(own.low, 1)} and ${percent(own.high, 1)}. All buyers: ${percent(all, 1)}.`}
        className="h-24 w-full overflow-visible"
      >
        <line x1="0" x2="100%" y1="48" y2="48" stroke="var(--border)" />
        <line x1={x(all)} x2={x(all)} y1="22" y2="66" stroke="var(--foreground)" strokeWidth="2" />
        <line
          x1={x(own.low)}
          x2={x(own.high)}
          y1="48"
          y2="48"
          stroke="var(--series)"
          strokeWidth="6"
          strokeOpacity="0.4"
          strokeLinecap="round"
        />
        <circle cx={x(own.rate)} cy="48" r="7" fill="var(--series)" />
        <text x="0" y="90" fontSize="13" fill="var(--muted-foreground)">
          0%
        </text>
        <text x="100%" y="90" fontSize="13" textAnchor="end" fill="var(--muted-foreground)">
          {percent(max)}
        </text>
      </svg>
      <figcaption className="text-sm">
        The blue dot is this buyer, at {percent(own.rate, 1)}. The band shows the likely range,{' '}
        {percent(own.low, 1)} to {percent(own.high, 1)}. The dark line is all buyers, at{' '}
        {percent(all, 1)}.
      </figcaption>
    </figure>
  );
}
