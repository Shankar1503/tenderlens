import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  // Must name the database, because Mongoose would otherwise silently use "test".
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\/[^/]+\/[^/?]+/),
  CORS_ORIGIN: z.url().default('http://localhost:5173'),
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
