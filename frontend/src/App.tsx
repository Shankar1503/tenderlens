import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy } from 'react';
import { Link, Route, Routes } from 'react-router';
import { Layout } from '@/components/Layout';
import { RequestError } from '@/lib/api';

// Each page is downloaded when it is first opened, which keeps the first visit fast.
const Overview = lazy(() => import('@/pages/Overview'));
const Tenders = lazy(() => import('@/pages/Tenders'));
const TenderDetail = lazy(() => import('@/pages/TenderDetail'));
const Buyers = lazy(() => import('@/pages/Buyers'));
const Suppliers = lazy(() => import('@/pages/Suppliers'));
const Predictor = lazy(() => import('@/pages/Predictor'));
const Methodology = lazy(() => import('@/pages/Methodology'));
const SignIn = lazy(() => import('@/pages/SignIn'));

const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      // A wrong address will not become right, so only server problems are tried again.
      retry: (failures, error) =>
        failures < 2 &&
        !(error instanceof RequestError && error.status >= 400 && error.status < 500),
    },
  },
});

function NotFound() {
  return (
    <>
      <h1>There is no page here</h1>
      <p className="mt-2">
        <Link className="text-link" to="/">
          Go to the overview
        </Link>
      </p>
    </>
  );
}

export function App() {
  return (
    <QueryClientProvider client={client}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Overview />} />
          <Route path="tenders" element={<Tenders />} />
          <Route path="tenders/:source/:id" element={<TenderDetail />} />
          <Route path="buyers" element={<Buyers />} />
          <Route path="suppliers" element={<Suppliers />} />
          <Route path="predict" element={<Predictor />} />
          <Route path="methodology" element={<Methodology />} />
          <Route path="sign-in" element={<SignIn />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </QueryClientProvider>
  );
}
