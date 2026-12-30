import { createHash, randomBytes, randomInt, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, 32, COST);
  return `${salt.toString('base64url')}.${key.toString('base64url')}`;
}

// Checked when no account matches, so a wrong email takes as long as a wrong password.
const nobody = hashPassword(randomBytes(16).toString('hex'));

export async function checkPassword(password, stored) {
  const [salt, key] = (stored || (await nobody)).split('.').map((part) => Buffer.from(part, 'base64url'));
  const actual = await scrypt(password.normalize('NFKC'), salt, 32, COST);
  return timingSafeEqual(actual, key) && Boolean(stored);
}

/** For long random values only. Passwords need hashPassword. */
export const digest = (value) => createHash('sha256').update(value).digest('base64url');

/** Six digits for an email. Kept safe by a short life and few tries, not by its length. */
export const newEmailCode = () => String(randomInt(1_000_000)).padStart(6, '0');

export const newToken = () => randomBytes(32).toString('base64url');

const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // no look-alikes
export const newRecoveryCode = () =>
  Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');
export const recoveryDigest = (code) => digest(code.toUpperCase().replace(/[^A-Z0-9]/g, ''));
