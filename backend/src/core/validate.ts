import type { z } from 'zod';
import { ApiError } from './errors.js';

/** Checks user input. Only values that pass a Zod schema may reach a database query. */
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) =>
    [issue.path.join('.'), issue.message].filter(Boolean).join(': '),
  );
  throw new ApiError(400, 'invalid_input', problems.join('; '));
}
