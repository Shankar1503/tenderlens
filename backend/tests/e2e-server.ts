/** The real API on made-up data, for the browser tests in frontend/e2e. */
import { createApp } from '../src/app.js';
import { connectDb } from '../src/db/connection.js';
import { seed } from './seed.js';

const uri = new URL(process.env.MONGODB_TEST_URI ?? process.env.MONGODB_URI ?? '');
// Always this database, so that the real data cannot be touched.
uri.pathname = '/tenderlens_e2e_test';
await connectDb(uri.href);
await seed();
createApp({ corsOrigin: 'http://localhost:5174' }).listen(4100, () => {
  console.log('Test API listening on port 4100');
});
