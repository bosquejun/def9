import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import auth, { bearer, session } from "@def9/auth"
import { sqlite, sqliteDb } from "@def9/sqlite"

import { admin, startApp } from "./support/app.ts"

test("keys issued as API tokens keep working after the rename", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-api-keys-"))
  const module = auth({ strategies: [session(), bearer()] })
  try {
    const before = await startApp(module, directory)
    const { cookie } = await before.call("/sign-in", {
      method: "POST",
      body: admin,
    })
    const created = await before.call("/api-keys", {
      method: "POST",
      headers: { cookie: cookie?.split(";")[0] ?? "" },
      body: { name: "ci" },
    })
    assert.equal(created.status, 200)
    const { id, key } = created.body.data
    await before.close()

    // Puts the table back as it was before the 0005_api_keys migration.
    const connection = await sqlite({
      filename: join(directory, "app.sqlite"),
    }).open()
    try {
      const db = sqliteDb<{
        auth__tokens: { id: string }
        def9_module_auth_migrations: { name: string }
      }>(connection)
      await db.schema
        .alterTable("auth__api_keys")
        .renameTo("auth__tokens")
        .execute()
      await db.schema
        .alterTable("auth__tokens")
        .renameColumn("keyHash", "tokenHash")
        .execute()
      await db
        .updateTable("auth__tokens")
        .set({ id: id.replace("key_", "tok_") })
        .execute()
      await db
        .deleteFrom("def9_module_auth_migrations")
        .where("name", "=", "0005_api_keys")
        .execute()
    } finally {
      await connection.close()
    }

    const after = await startApp(module, directory)
    try {
      const headers = { authorization: `Bearer ${key}` }
      const caller = await after.call("/session", { headers })
      assert.equal(caller.body.data.user.email, admin.email)
      const body = { id }
      const revoked = await after.call("/api-keys/revoke", {
        method: "POST",
        headers,
        body,
      })
      assert.equal(revoked.status, 200)
      assert.equal((await after.call("/session", { headers })).status, 401)
    } finally {
      await after.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
