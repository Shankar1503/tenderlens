import type { SupplierLink } from '@/lib/api';

/** The source writes "Buyer||Division||Office". The last part tells offices apart. */
export const officeName = ({ office }: Pick<SupplierLink, 'office'>) =>
  office.split('||').at(-1)!.trim();
