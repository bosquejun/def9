import {
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto"

import { z } from "zod"

import { authEnv } from "../../env.ts"
import { type Pepper } from "../../pepper.ts"

// OWASP's scrypt profile: N=2^15, r=8, p=3, about 32 MiB per hash.
const cost = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const keyLength = 32

/**
 * A stored hash is `scrypt$N$r$p$salt$key`, or `scrypt@<pepperId>$…` when a
 * pepper was mixed in, so verification knows which key to use.
 */
const storedHashSchema = z
  .string()
  .regex(/^scrypt(?:@[A-Za-z0-9_-]{1,32})?\$\d+\$\d+\$\d+\$[\w-]+\$[\w-]+$/)

function derive(input: string, salt: Buffer, options: ScryptOptions) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(input, salt, keyLength, options, (error, key) =>
      error ? reject(error) : resolve(key)
    )
  )
}

/** Reads the pepper from DEF9_AUTH_PEPPER and DEF9_AUTH_PEPPER_ID when the config sets none. */
export function pepperFromEnv(): Pepper | undefined {
  const { DEF9_AUTH_PEPPER: secret, DEF9_AUTH_PEPPER_ID: id } = authEnv.values()
  return secret === undefined ? undefined : { id: id ?? "1", secret }
}

/**
 * Hashes and checks passwords with scrypt, optionally keyed by a server-side
 * pepper: an HMAC-SHA256 of the password under the pepper's secret is what
 * scrypt hashes, so a leaked database alone cannot be cracked offline.
 */
export function createPasswordHasher(pepper?: Pepper) {
  const secrets = new Map<string, string>(
    Object.entries(pepper?.previous ?? {})
  )
  if (pepper) secrets.set(pepper.id, pepper.secret)

  function prepare(password: string, pepperId: string | undefined) {
    const normalized = password.normalize("NFKC")
    if (pepperId === undefined) return normalized
    const secret = secrets.get(pepperId)
    if (secret === undefined) {
      throw new Error(
        `A stored password hash uses pepper ${pepperId}, which is not configured. Add it to auth({ pepper: { previous } }).`
      )
    }
    return createHmac("sha256", secret).update(normalized).digest("base64url")
  }

  async function hash(password: string) {
    const salt = randomBytes(16)
    const key = await derive(prepare(password, pepper?.id), salt, cost)
    return [
      pepper ? `scrypt@${pepper.id}` : "scrypt",
      cost.N,
      cost.r,
      cost.p,
      salt.toString("base64url"),
      key.toString("base64url"),
    ].join("$")
  }

  // Checked when no account matches, so timing does not reveal which emails exist.
  const dummyHash = hash(randomBytes(16).toString("hex"))

  return {
    hash,

    /**
     * Checks a password in constant time. A null hash never matches.
     * `rehash` is true when the hash predates the current pepper or cost.
     */
    async verify(password: string, stored: string | null) {
      const parsed = storedHashSchema.safeParse(stored)
      const value = parsed.success ? parsed.data : await dummyHash
      const [scheme, n, r, p, salt, key] = value.split("$")
      const pepperId = scheme.includes("@") ? scheme.split("@")[1] : undefined
      const expected = Buffer.from(key, "base64url")
      const actual = await derive(
        prepare(password, pepperId),
        Buffer.from(salt, "base64url"),
        { N: Number(n), r: Number(r), p: Number(p), maxmem: cost.maxmem }
      )
      const valid =
        parsed.success &&
        expected.length === keyLength &&
        timingSafeEqual(actual, expected)
      const rehash =
        pepperId !== pepper?.id ||
        Number(n) !== cost.N ||
        Number(r) !== cost.r ||
        Number(p) !== cost.p
      return { valid, rehash: valid && rehash }
    },
  }
}

export type PasswordHasher = ReturnType<typeof createPasswordHasher>
