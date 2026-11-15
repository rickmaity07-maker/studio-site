import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const KEY_LEN = 64;

/** Hash format: scrypt$<salt hex>$<key hex> */
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEY_LEN);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

/* Nobody types more than this; longer input would only cost scrypt time. */
export const MAX_PASSWORD_LENGTH = 256;
const STORED = /^scrypt\$([0-9a-f]{32})\$([0-9a-f]{128})$/;

/*
  Never throws, and only accepts a well-formed stored hash: an odd or empty hex
  string would decode to a short (even empty) key, which a derived key of the
  same length would match.
*/
export async function verifyPassword(password: string, stored: string) {
  const match = STORED.exec(stored);
  if (!match || password.length > MAX_PASSWORD_LENGTH) return false;
  try {
    const expected = Buffer.from(match[2], "hex");
    const actual = await scryptAsync(password, Buffer.from(match[1], "hex"), expected.length);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
