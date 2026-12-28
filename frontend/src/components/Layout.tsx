import { Suspense, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useSession, useSignOut } from '@/features/auth/session';
import { useSource } from '@/lib/source';

const PAGES = [
  { path: '/', name: 'Overview' },
  { path: '/tenders', name: 'Tenders' },
  { path: '/buyers', name: 'Buyers' },
  { path: '/suppliers', name: 'Suppliers' },
  { path: '/predict', name: 'Predictor' },
  { path: '/methodology', name: 'Methodology' },
];

function Account() {
  const { data } = useSession();
  const signOut = useSignOut();
  const { pathname, search } = useLocation();
  if (!data?.username) {
    return (
      <Link className="text-link" to="/sign-in" state={{ from: pathname + search }}>
        Analyst sign-in
      </Link>
    );
  }
  return (
    <span className="flex items-center gap-3">
      {data.username}
      <button type="button" className="text-link" onClick={() => signOut.mutate()}>
        Sign out
      </button>
    </span>
  );
}

export function Layout() {
  const source = useSource();
  const { pathname, hash } = useLocation();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);

  // A new page starts at the top, and a screen reader starts reading there. A link to a
  // section is left alone, because the page itself moves to that section.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (hash) return;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname, hash]);

  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-background focus:p-3"
      >
        Skip to content
      </a>
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3">
          <Link to={`/?source=${source}`} className="mr-2 text-xl font-bold [font-stretch:120%]">
            TenderLens
          </Link>
          <nav aria-label="Main" className="order-last w-full md:order-none md:w-auto">
            <ul className="flex flex-wrap gap-x-5">
              {PAGES.map(({ path, name }) => (
                <li key={path}>
                  <NavLink
                    end={path === '/'}
                    to={`${path}?source=${source}`}
                    className="inline-flex min-h-11 items-center border-b-2 border-transparent hover:border-border aria-[current=page]:border-primary aria-[current=page]:font-semibold"
                  >
                    {name}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto">
            <Account />
          </div>
        </div>
      </header>
      <main
        id="main"
        ref={main}
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 outline-none"
      >
        <Suspense fallback={<p role="status">Loading</p>}>
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </Suspense>
      </main>
      <footer className="border-t bg-muted">
        <div className="mx-auto grid max-w-6xl gap-2 px-4 py-6 text-sm">
          <p>
            A flag means a tender is worth a human look. It is not evidence of wrongdoing.{' '}
            <Link className="text-link" to="/methodology">
              How flags and scores work
            </Link>
          </p>
          <p>
            Data by CivicDataLab:{' '}
            <a className="text-link" href="https://github.com/CivicDataLab/assam-tenders-data">
              Assam tenders
            </a>{' '}
            under the{' '}
            <a className="text-link" href="https://opendatacommons.org/licenses/odbl/">
              Open Database License
            </a>
            , and{' '}
            <a className="text-link" href="https://data.open-contracting.org/en/publication/77">
              Himachal Pradesh health tenders
            </a>{' '}
            under{' '}
            <a className="text-link" href="https://creativecommons.org/licenses/by/4.0/">
              CC BY 4.0
            </a>
            . TenderLens cleaned the data and added flags and scores.
          </p>
        </div>
      </footer>
    </div>
  );
}
