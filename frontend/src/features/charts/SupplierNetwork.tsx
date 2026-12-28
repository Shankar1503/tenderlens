import { useState } from 'react';
import type { SupplierLink } from '@/lib/api';
import { count, percent } from '@/lib/format';
import { officeName } from './office';

const ROW = 34;
const WIDTH = 760;
const LEFT = 300;
const RIGHT = 460;

const shorten = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;

/** Offices on the left, suppliers on the right. A thicker line means more awards. */
export function SupplierNetwork({ links }: { links: SupplierLink[] }) {
  const [active, setActive] = useState<string | null>(null);
  const offices = [...new Set(links.map((link) => link.office))];
  const suppliers = [...new Set(links.map((link) => link.supplier_key))];
  const names = new Map(links.map((link) => [link.supplier_key, link.supplier_name]));
  const rows = Math.max(offices.length, suppliers.length);
  const height = rows * ROW + 10;
  const y = (list: string[], item: string) =>
    ((list.indexOf(item) + 0.5) * (height - 10)) / list.length + 5;
  const most = Math.max(...links.map((link) => link.awards));
  const touches = (link: SupplierLink) =>
    active === null || link.office === active || link.supplier_key === active;
  const shown = links.filter((link) => active !== null && touches(link));

  const label = (id: string, text: string, side: 'left' | 'right', list: string[]) => {
    const linked =
      active === null ||
      links.some((link) => touches(link) && (link.office === id || link.supplier_key === id));
    return (
      <text
        key={id}
        x={side === 'left' ? LEFT - 10 : RIGHT + 10}
        y={y(list, id)}
        dy="0.35em"
        textAnchor={side === 'left' ? 'end' : 'start'}
        fontSize="14"
        fill="var(--foreground)"
        opacity={linked ? 1 : 0.35}
        className="cursor-pointer"
        onMouseEnter={() => setActive(id)}
        onMouseLeave={() => setActive(null)}
      >
        {shorten(text, 40)}
        <title>{text}</title>
      </text>
    );
  };

  return (
    <figure>
      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-label="Links between offices and suppliers. The table below holds the same numbers."
          viewBox={`0 0 ${WIDTH} ${height}`}
          className="w-full min-w-[40rem]"
        >
          {links.map((link) => {
            const from = y(offices, link.office);
            const to = y(suppliers, link.supplier_key);
            const middle = (LEFT + RIGHT) / 2;
            return (
              <path
                key={`${link.office}/${link.supplier_key}`}
                d={`M${LEFT},${from} C${middle},${from} ${middle},${to} ${RIGHT},${to}`}
                fill="none"
                stroke="var(--series)"
                strokeWidth={Math.max(1.5, (12 * link.awards) / most)}
                strokeOpacity={touches(link) ? 0.55 : 0.08}
              >
                <title>
                  {link.supplier_name}: {link.awards} of {link.office_awards} awards by{' '}
                  {officeName(link)}
                </title>
              </path>
            );
          })}
          {offices.map((office) =>
            label(office, officeName(links.find((l) => l.office === office)!), 'left', offices),
          )}
          {suppliers.map((key) => label(key, names.get(key)!, 'right', suppliers))}
        </svg>
      </div>
      <figcaption className="mt-2 min-h-12 text-sm">
        {shown.length === 0
          ? 'Offices are on the left and suppliers on the right. A thicker line means more awards. Point at a name to see its links.'
          : shown
              .slice(0, 4)
              .map(
                (link) =>
                  `${link.supplier_name}: ${count(link.awards)} of ${count(link.office_awards)} awards (${percent(link.share)})`,
              )
              .join('. ')}
      </figcaption>
    </figure>
  );
}
