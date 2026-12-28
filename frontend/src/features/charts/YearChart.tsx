import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { count, fiscalYear, percent } from '@/lib/format';
import { rateTicks } from './points';

export interface YearPoint {
  year: number;
  /** Null when the rate is unknown. The reason then goes in the note under the chart. */
  rate: number | null;
  part: number | null;
  whole: number | null;
}

interface Props {
  title: string;
  points: YearPoint[];
  /** What is counted, such as "single-bid tenders" of "tenders with a known bid count". */
  part: string;
  whole: string;
  note?: string | undefined;
}

/** A rate per year. The table below holds the same numbers for anyone who cannot use the chart. */
export function YearChart({ title, points, part, whole, note }: Props) {
  const rows = points.map((point) => ({ ...point, label: fiscalYear(point.year) }));
  const ticks = rateTicks(rows.map((row) => row.rate ?? 0));
  return (
    <figure>
      <figcaption>
        <h3>{title}</h3>
        <p className="text-sm text-muted-foreground">Share of {whole}, by financial year</p>
      </figcaption>
      <div aria-hidden className="mt-3 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            accessibilityLayer={false}
            data={rows}
            margin={{ top: 18, right: 0, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: 'var(--input)' }}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 13 }}
              interval="preserveStartEnd"
            />
            <YAxis
              width={44}
              tickLine={false}
              axisLine={false}
              domain={[0, ticks.at(-1)!]}
              ticks={ticks}
              tickFormatter={(value: number) => percent(value)}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 13 }}
            />
            <Tooltip
              cursor={{ fill: 'var(--muted)' }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as (typeof rows)[number] | undefined;
                if (!active || !row || row.rate === null) return null;
                return (
                  <div className="rounded-md border bg-background px-3 py-2 text-sm shadow-sm">
                    <strong>{row.label}</strong>
                    <br />
                    {percent(row.rate, 1)}: {count(row.part!)} of {count(row.whole!)} tenders
                  </div>
                );
              }}
            />
            <Bar
              dataKey="rate"
              fill="var(--series)"
              radius={[4, 4, 0, 0]}
              maxBarSize={40}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="rate"
                position="top"
                fill="var(--foreground)"
                fontSize={13}
                formatter={(value) => (typeof value === 'number' ? percent(value) : '')}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {note && <p className="mt-2 text-sm text-muted-foreground">{note}</p>}
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-primary">Show the numbers</summary>
        <table className="mt-2 w-full text-left">
          <thead className="border-b">
            <tr>
              <th className="py-1 pr-3 font-medium">Year</th>
              <th className="py-1 pr-3 text-right font-medium">Rate</th>
              <th className="py-1 pr-3 text-right font-medium">{part}</th>
              <th className="py-1 text-right font-medium">{whole}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.year} className="border-b">
                <td className="py-1 pr-3">{row.label}</td>
                <td className="py-1 pr-3 text-right">
                  {row.rate === null ? 'incomplete' : percent(row.rate, 1)}
                </td>
                <td className="py-1 pr-3 text-right">{row.part === null ? '' : count(row.part)}</td>
                <td className="py-1 text-right">{row.whole === null ? '' : count(row.whole)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
