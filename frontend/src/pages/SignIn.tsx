import { Navigate, useLocation } from 'react-router';
import { useSession, useSignIn } from '@/features/auth/session';

export default function SignIn() {
  const session = useSession();
  const signIn = useSignIn();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  if (session.data?.username) return <Navigate to={from} replace />;
  return (
    <div className="max-w-sm">
      <h1>Analyst sign-in</h1>
      <p className="mt-2">Analysts can review flags. Everything else is open to all visitors.</p>
      <form
        className="mt-6 grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          signIn.mutate({
            username: String(form.get('username')),
            password: String(form.get('password')),
          });
        }}
      >
        <label className="grid gap-1">
          <span>Username</span>
          <input name="username" className="field" autoComplete="username" required />
        </label>
        <label className="grid gap-1">
          <span>Password</span>
          <input
            name="password"
            type="password"
            className="field"
            autoComplete="current-password"
            required
          />
        </label>
        {signIn.error && <p role="alert">You are not signed in. {signIn.error.message}</p>}
        <button type="submit" className="button" disabled={signIn.isPending}>
          Sign in
        </button>
      </form>
    </div>
  );
}
