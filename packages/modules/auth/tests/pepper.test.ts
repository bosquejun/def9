import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import auth from "@def9/auth"
import { sqlite, sqliteDb } from "@def9/sqlite"

import { admin, startApp } from "./support/app.ts"

const secretA = "a".repeat(32)
const secretB = "b".repeat(32)
const ada = { email: "ada@example.test", password: "correct horse" }
const bob = { email: "bob@example.test", password: "battery staple" }

async function storedHashes(directory: string) {
  const connection = await sqlite({
    filename: join(directory, "app.sqlite"),
  }).open()
  try {
    const rows = await sqliteDb<{
      auth__users: { email: string; passwordHash: string }
    }>(connection)
      .selectFrom("auth__users")
      .select(["email", "passwordHash"])
      .where("email", "!=", admin.email)
      .orderBy("email")
      .execute()
    return Object.fromEntries(
      rows.map(({ email, passwordHash }) => [email, passwordHash.split("$")[0]])
    )
  } finally {
    await connection.close()
  }
}

async function withApp(
  directory: string,
  options: Parameters<typeof auth>[0],
  run: (app: Awaited<ReturnType<typeof startApp>>) => Promise<void>
) {
  const app = await startApp(auth(options), directory)
  try {
    return await run(app)
  } finally {
    await app.close()
  }
}

const signIn = (
  app: Awaited<ReturnType<typeof startApp>>,
  user: { email: string; password: string }
) => app.call("/sign-in", { method: "POST", body: user })

test("a pepper is added to old hashes, rotated, and required to verify", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-pepper-"))
  try {
    await withApp(directory, {}, async (app) => {
      for (const user of [ada, bob]) {
        const response = await app.call("/sign-up", {
          method: "POST",
          body: user,
        })
        assert.equal(response.status, 200)
      }
    })
    assert.deepEqual(await storedHashes(directory), {
      [ada.email]: "scrypt",
      [bob.email]: "scrypt",
    })

    // Adding a pepper keeps old hashes working and upgrades them at sign-in.
    const first = { pepper: { id: "k1", secret: secretA } }
    await withApp(directory, first, async (app) => {
      assert.equal((await signIn(app, ada)).status, 200)
      assert.equal((await signIn(app, bob)).status, 200)
    })
    assert.deepEqual(await storedHashes(directory), {
      [ada.email]: "scrypt@k1",
      [bob.email]: "scrypt@k1",
    })

    // A wrong secret under the same ID rejects the password.
    await withApp(
      directory,
      { pepper: { id: "k1", secret: secretB } },
      async (app) => {
        const response = await signIn(app, ada)
        assert.equal(response.body.error.code, "INVALID_CREDENTIALS")
      }
    )

    // Rotating keeps the old pepper for verification and moves Ada to the new one.
    const rotated = {
      pepper: { id: "k2", secret: secretB, previous: { k1: secretA } },
    }
    await withApp(directory, rotated, async (app) => {
      assert.equal((await signIn(app, ada)).status, 200)
    })
    assert.deepEqual(await storedHashes(directory), {
      [ada.email]: "scrypt@k2",
      [bob.email]: "scrypt@k1",
    })

    // Dropping k1 while Bob's hash still uses it fails loudly, not as a wrong password.
    await withApp(
      directory,
      { pepper: { id: "k2", secret: secretB } },
      async (app) => {
        assert.equal((await signIn(app, ada)).status, 200)
        assert.equal((await signIn(app, bob)).status, 500)
        const [error] = app.errors
        assert.ok(error instanceof Error)
        assert.match(error.message, /uses pepper k1, which is not configured/)
      }
    )
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test("DEF9_AUTH_PEPPER supplies the pepper when the config sets none", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-pepper-"))
  process.env.DEF9_AUTH_PEPPER = secretA
  process.env.DEF9_AUTH_PEPPER_ID = "env1"
  try {
    await withApp(directory, {}, async (app) => {
      await app.call("/sign-up", { method: "POST", body: ada })
    })
    assert.deepEqual(await storedHashes(directory), {
      [ada.email]: "scrypt@env1",
    })
    process.env.DEF9_AUTH_PEPPER = "too short"
    await assert.rejects(
      startApp(auth(), directory),
      (error) =>
        error instanceof Error &&
        (error.cause instanceof Error
          ? error.cause.message
          : error.message
        ).includes("Invalid environment variable DEF9_AUTH_PEPPER")
    )
  } finally {
    delete process.env.DEF9_AUTH_PEPPER
    delete process.env.DEF9_AUTH_PEPPER_ID
    rmSync(directory, { recursive: true, force: true })
  }
})

test("a pepper shorter than 32 characters is rejected at install", () => {
  assert.throws(() => auth({ pepper: { id: "k1", secret: "short" } }))
})
