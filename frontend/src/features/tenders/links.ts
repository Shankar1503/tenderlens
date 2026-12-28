import type { Source } from '@/lib/api';

export const tenderPath = (source: Source, id: string) =>
  `/tenders/${source}/${id}?source=${source}`;

export const buyerPath = (source: Source, buyer: string) =>
  `/buyers?${new URLSearchParams({ source, buyer })}`;
