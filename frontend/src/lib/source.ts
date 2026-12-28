import { useSearchParams } from 'react-router';
import type { Source } from './api';

/** The state on show. It lives in the address, so that a view can be shared. */
export function useSource(): Source {
  const [params] = useSearchParams();
  return params.get('source') === 'hp_health' ? 'hp_health' : 'assam';
}
