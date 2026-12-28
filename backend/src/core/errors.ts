import type { ErrorRequestHandler, RequestHandler } from 'express';

/** An error that is safe to show to the client. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound: RequestHandler = (req) => {
  throw new ApiError(404, 'not_found', `No route for ${req.method} ${req.path}`);
};

// Express recognises an error handler by its four arguments, so `_next` must stay.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ApiError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  // Express marks requests that it cannot read, such as broken JSON, with a 4xx status.
  if (
    err instanceof Error &&
    'status' in err &&
    Number(err.status) >= 400 &&
    Number(err.status) < 500
  ) {
    const message = 'The request could not be read';
    res.status(Number(err.status)).json({ error: { code: 'bad_request', message } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: 'internal_error', message: 'Something went wrong' } });
};
