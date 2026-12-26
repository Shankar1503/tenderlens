import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { loadConfig } from '../core/config.js';
import { parse } from '../core/validate.js';
import { connectDb, disconnectDb } from '../db/connection.js';
import { newAnalyst } from '../schemas/inputs.js';
import { createAnalyst } from '../services/auth.js';

/** Asks without showing what is typed, because the readline output goes nowhere. */
async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const prompt = createInterface({ input: process.stdin, output: silent, terminal: true });
  const answer = await prompt.question('');
  prompt.close();
  process.stdout.write('\n');
  return answer;
}

try {
  const username = process.argv[2];
  if (!username) throw new Error('Usage: npm run create-analyst -- USERNAME');
  const password = await askHidden('Password (at least 12 characters, not shown): ');
  const analyst = parse(newAnalyst, { username, password });
  await connectDb(loadConfig().MONGODB_URI);
  await createAnalyst(analyst.username, analyst.password);
  console.log(`Created ${analyst.username}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await disconnectDb();
}
