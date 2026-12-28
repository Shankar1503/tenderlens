import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { change, get } from '@/lib/api';

export function useSession() {
  return useQuery({
    queryKey: ['session'],
    queryFn: () => get<{ username: string | null }>('/auth/me'),
    staleTime: 60_000,
  });
}

export function useSignIn() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (login: { username: string; password: string }) =>
      change<{ username: string }>('POST', '/auth/login', login),
    onSuccess: (session) => client.setQueryData(['session'], session),
  });
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => change('POST', '/auth/logout'),
    onSuccess: () => client.setQueryData(['session'], { username: null }),
  });
}
