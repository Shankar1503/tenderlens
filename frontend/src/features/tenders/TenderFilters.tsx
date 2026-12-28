import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { get, type Filters } from '@/lib/api';
import { fiscalYear } from '@/lib/format';
import { RULES } from '@/lib/rules';
import { useSource } from '@/lib/source';

interface SelectProps {
  label: string;
  name: string;
  all: string;
  options: { value: string; label: string }[];
}

/** The search and filters. Each one is kept in the address. */
export function TenderFilters({ onChange }: { onChange: (name: string, value: string) => void }) {
  const source = useSource();
  const [params] = useSearchParams();
  const { data } = useQuery({
    queryKey: ['filters', source],
    queryFn: () => get<Filters>('/filters', { source }),
  });

  const select = ({ label, name, all, options }: SelectProps) => (
    <label className="grid gap-1">
      <span>{label}</span>
      <select
        className="field"
        value={params.get(name) ?? ''}
        onChange={(event) => onChange(name, event.target.value)}
      >
        <option value="">{all}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
  const same = (values: string[] = []) => values.map((value) => ({ value, label: value }));

  return (
    <search className="grid gap-4">
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onChange('q', String(new FormData(event.currentTarget).get('q')).trim());
        }}
      >
        <label className="grid flex-1 gap-1">
          <span>Words in the title, or a tender ID</span>
          <input
            key={params.get('q')}
            className="field"
            type="search"
            name="q"
            minLength={2}
            maxLength={100}
            defaultValue={params.get('q') ?? ''}
          />
        </label>
        <button type="submit" className="button">
          Search
        </button>
      </form>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {select({
          label: 'Flag',
          name: 'rule',
          all: 'Any or none',
          options: Object.entries(RULES)
            .filter(([, rule]) => rule.sources.includes(source))
            .map(([value, rule]) => ({ value, label: rule.name })),
        })}
        {select({ label: 'Buyer', name: 'buyer', all: 'All buyers', options: same(data?.buyers) })}
        {select({
          label: 'Category',
          name: 'category',
          all: 'All categories',
          options: same(data?.categories),
        })}
        {select({
          label: 'Financial year',
          name: 'year',
          all: 'All years',
          options: (data?.years ?? []).map((year) => ({
            value: String(year),
            label: fiscalYear(year),
          })),
        })}
      </div>
    </search>
  );
}
