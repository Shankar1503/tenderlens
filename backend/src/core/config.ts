import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  // Must name the database, because Mongoose would otherwise silently use "test".
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\/[^/]+\/[^/?]+/),
  // How many proxies stand in front of the server. Without this, all visitors look like one.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  // Folder with the built website. Empty in development, where Vite serves the website.
  WEB_DIR: z.string().optional(),
});

export type Config = z.infer<typeof schema>;

/** Reads settings from the environment. Names bad variables but never prints their values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Missing or invalid environment variables: ${names}`);
  }
  return result.data;
}
