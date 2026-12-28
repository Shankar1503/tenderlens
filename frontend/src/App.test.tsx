import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';

const row = {
  _id: '2016_HP_1_1',
  source: 'hp_health',
  title: 'Repair of a hospital roof',
  buyer: 'Health',
  published_at: '2016-06-01T10:00:00Z',
  bid_count: null,
  estimated_value: null,
  value_currency: null,
  score: 12.4,
  flags: ['R4'],
};

/** Answers each request from the list, by the start of its path. */
function serve(answers: Record<string, [number, unknown]>) {
  const fake = vi.fn(async (url: string) => {
    const path = url.replace('/api/v1', '');
    const key = Object.keys(answers).find((start) => path.startsWith(start));
    const [status, body] = key ? answers[key]! : [200, { username: null, buyers: [], years: [] }];
    return Response.json(body, { status });
  });
  vi.stubGlobal('fetch', fake);
  return fake;
}

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

vi.stubGlobal('scrollTo', () => undefined);
afterEach(cleanup);

it('says that missing values are not recorded, and names each flag', async () => {
  serve({ '/tenders': [200, { items: [row], page: 1, pageSize: 25, total: 1 }] });
  open('/tenders?source=hp_health');
  const link = await screen.findByRole('link', { name: row.title });
  expect(link.closest('tr')!.textContent).toContain('not recorded');
  expect(link.closest('tr')!.textContent).toContain('Possible split purchase');
});

it('sorts on the server and keeps the order in the request', async () => {
  const fake = serve({ '/tenders': [200, { items: [row], page: 1, pageSize: 25, total: 1 }] });
  open('/tenders?source=assam&year=2019');
  await userEvent.click(await screen.findByRole('button', { name: 'Published' }));
  const last = fake.mock.calls
    .map(([url]) => url)
    .filter((url) => url.includes('/tenders?'))
    .at(-1);
  expect(last).toContain('year=2019');
  expect(last).toContain('sort=published_at&order=desc');
  const header = screen.getByRole('columnheader', { name: 'Published' });
  expect(header.getAttribute('aria-sort')).toBe('descending');
});

it('offers a way out when nothing matches', async () => {
  serve({ '/tenders': [200, { items: [], page: 1, pageSize: 25, total: 0 }] });
  open('/tenders?source=assam&q=nothing');
  expect(await screen.findByText('No tender matches these filters')).toBeDefined();
  expect(screen.getByRole('link', { name: 'Clear filters' }).getAttribute('href')).toBe(
    '/tenders?source=assam',
  );
});

it('explains an error and tries again on request', async () => {
  serve({
    '/tenders/': [404, { error: { code: 'not_found', message: 'No tender with this ID' } }],
  });
  open('/tenders/assam/unknown');
  expect((await screen.findByRole('alert')).textContent).toContain('No tender with this ID');
  expect(screen.getByRole('button', { name: 'Try again' })).toBeDefined();
});

it('keeps the menu when a page breaks', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  serve({ '/tenders/': [200, { title: 'A tender without its other fields' }] });
  open('/tenders/assam/broken');
  expect(await screen.findByText('This page stopped working')).toBeDefined();
  expect(screen.getByRole('link', { name: 'Buyers' })).toBeDefined();
});
