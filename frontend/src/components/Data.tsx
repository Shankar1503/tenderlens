import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

interface Props<T> {
  query: UseQueryResult<T>;
  /** Height of the placeholder, so that the page does not jump. */
  height?: string;
  children: (data: T) => ReactNode;
}

/** Shows a placeholder, an error with a retry button, or the data. */
export function Data<T>({ query, height = '20rem', children }: Props<T>) {
  if (query.data !== undefined) return children(query.data);
  if (query.isError) {
    return (
      <div role="alert" className="rounded-md border p-6">
        <h2>This could not be loaded</h2>
        <p className="mt-1">{query.error.message}</p>
        <button type="button" className="button-quiet mt-4" onClick={() => void query.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <div role="status" className="animate-pulse rounded-md bg-muted" style={{ height }}>
      <span className="sr-only">Loading</span>
    </div>
  );
}
