import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// scrypt is slow and uses a lot of memory on purpose, so that guessing passwords from a
// stolen database is expensive. These are settings OWASP recommends (32 MB per hash).
const COST = { N: 2 ** 15, r: 8, p: 3 };
const KEY_LENGTH = 32;

function derive(password: string, salt: Buffer, cost: typeof COST): Promise<Buffer> {
  // Node refuses to use more than `maxmem`, and its default is too low for these settings.
  const options = { ...cost, maxmem: 256 * cost.N * cost.r };
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

// Returns "scrypt$N$r$p$salt$key". The random salt gives two users with the same password
// different hashes. The settings are stored too, so they can be raised later without
// breaking the old hashes.
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, N, r, p, salt, key] = stored.split("$");
  const expected = Buffer.from(key!, "base64");
  const actual = await derive(password, Buffer.from(salt!, "base64"), { N: Number(N), r: Number(r), p: Number(p) });
  // Takes the same time wherever the first difference is, so timing reveals nothing.
  return timingSafeEqual(actual, expected);
}
