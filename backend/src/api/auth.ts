import { Router, type Request, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ApiError } from '../core/errors.js';
import { parse } from '../core/validate.js';
import { loginBody } from '../schemas/inputs.js';
import { findUser, SESSION_MS, signIn, signOut } from '../services/auth.js';

const COOKIE = 'session';

/** At most `limit` requests per window from one address. */
export const limitRequests = (limit: number, minutes: number) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: () => {
      throw new ApiError(429, 'too_many_requests', 'Too many requests. Please try again later');
    },
  });

export function readToken(req: Request): string | null {
  const pairs = (req.headers.cookie ?? '').split(';').map((part) => part.trim());
  return pairs.find((pair) => pair.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || null;
}

async function currentUser(req: Request): Promise<string | null> {
  const token = readToken(req);
  return token ? findUser(token) : null;
}

/** Stops visitors who are not signed in. The username is then in res.locals. */
export const requireAnalyst: RequestHandler = async (req, res, next) => {
  const username = await currentUser(req);
  if (!username) throw new ApiError(401, 'not_signed_in', 'Please sign in first');
  res.locals.username = username;
  next();
};

export function authRouter(secureCookies: boolean): Router {
  const router = Router();
  // httpOnly: page scripts cannot read it. sameSite: other sites cannot send it with a POST.
  const options = { httpOnly: true, sameSite: 'lax', secure: secureCookies, path: '/' } as const;

  router.post('/auth/login', limitRequests(10, 15), async (req, res) => {
    const { username, password } = parse(loginBody, req.body);
    const token = await signIn(username, password);
    res.cookie(COOKIE, token, { ...options, maxAge: SESSION_MS }).json({ username });
  });

  router.post('/auth/logout', async (req, res) => {
    const token = readToken(req);
    if (token) await signOut(token);
    res.clearCookie(COOKIE, options).status(204).end();
  });

  router.get('/auth/me', async (req, res) => {
    res.json({ username: await currentUser(req) });
  });
  return router;
}
