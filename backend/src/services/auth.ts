import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ApiError } from '../core/errors.js';
import { Session, User } from '../db/models.js';

const derive = promisify<string, string, number, Buffer>(scrypt);
export const SESSION_MS = 12 * 60 * 60 * 1000;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await derive(password, salt, 64)).toString('hex')}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [salt = '', expected = ''] = stored.split(':');
  const actual = await derive(password, salt, 64);
  const wanted = Buffer.from(expected, 'hex');
  return wanted.length === actual.length && timingSafeEqual(wanted, actual);
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

// Checked when the username is unknown, so that both failures take the same time.
const nobody = hashPassword(randomBytes(16).toString('hex'));

/** Returns a random token. Only its hash is stored, so a leaked database cannot sign anyone in. */
export async function signIn(username: string, password: string): Promise<string> {
  const user = await User.findOne({ username }).lean();
  const matches = await checkPassword(password, user?.password_hash ?? (await nobody));
  if (!user || !matches) throw new ApiError(401, 'wrong_login', 'Wrong username or password');
  const token = randomBytes(32).toString('base64url');
  await Session.create({
    _id: hashToken(token),
    user_id: user._id,
    expires_at: new Date(Date.now() + SESSION_MS),
  });
  return token;
}

export async function findUser(token: string): Promise<string | null> {
  const session = await Session.findOne({
    _id: hashToken(token),
    expires_at: { $gt: new Date() },
  }).lean();
  if (!session) return null;
  const user = await User.findById(session.user_id).lean();
  return user?.username ?? null;
}

export async function signOut(token: string): Promise<void> {
  await Session.deleteOne({ _id: hashToken(token) });
}

export async function createAnalyst(username: string, password: string): Promise<void> {
  if (await User.exists({ username })) throw new Error(`"${username}" already exists`);
  await User.create({ username, password_hash: await hashPassword(password) });
}
