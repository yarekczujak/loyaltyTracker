import {createHash, randomBytes, scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const KEY_LENGTH = 64;

/** a token for the customer's phone or the staff's session: 256 random bits */
export const newToken = () => randomBytes(32).toString('base64url');

/** the tokens are stored as hashes only - a leaked database gives no account away */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

/** checked against a dummy when the e-mail is unknown: both answers take the same time */
const DUMMY_HASH = await hashPassword(randomBytes(16).toString('hex'));

export async function verifyPassword(password: string, stored: string | undefined) {
  const [scheme, salt, key] = (stored ?? DUMMY_HASH).split('$');
  if (scheme !== 'scrypt' || !salt || !key) {
    return false;
  }
  const expected = Buffer.from(key, 'base64');
  const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length);
  return timingSafeEqual(actual, expected) && stored !== undefined;
}

/** "Bearer <token>" from the Authorization header */
export function bearer(header: string | undefined) {
  const match = header?.match(/^Bearer (\S+)$/);
  return match ? match[1] : null;
}
