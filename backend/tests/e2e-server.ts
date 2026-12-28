/** The built website and the real API on made-up data, for the browser tests in frontend/e2e. */
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { connectDb } from '../src/db/connection.js';
import { seed } from './seed.js';

const uri = new URL(process.env.MONGODB_TEST_URI ?? process.env.MONGODB_URI ?? '');
// Always this database, so that the real data cannot be touched.
uri.pathname = '/tenderlens_e2e_test';
await connectDb(uri.href);
await seed();
const webDir = fileURLToPath(new URL('../../frontend/dist', import.meta.url));
createApp({ webDir }).listen(4100, () => {
  console.log('Test site listening on port 4100');
});
