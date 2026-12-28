import { Flag } from 'lucide-react';
import { ruleName } from '@/lib/rules';

export function FlagMark({ rule }: { rule: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Flag aria-hidden className="size-3.5 shrink-0 fill-flag text-flag" />
      {ruleName(rule)}
    </span>
  );
}
