import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import auth, { bearer, session } from "@def9/auth"
import { sqlite, sqliteDb } from "@def9/sqlite"

import { startApp } from "./support/app.ts"
import { rewindSessionDetails } from "./support/rewind.ts"

test("keys that acted as a user stop working when keys get their own roles", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-api-keys-"))
  const module = auth({ strategies: [session(), bearer()] })
  try {
    const before = await startApp(module, directory)
    const { data: key } = await before.app
      .api(auth)
      .asSystem("test")
      .createApiKey({ name: "old" })
    await before.close()

    // Puts the tables back as they were before the 0006_app_api_keys migration.
    const connection = await sqlite({
      filename: join(directory, "app.sqlite"),
    }).open()
    try {
      // Later migrations are undone too, so 0006 runs again before them.
      await rewindSessionDetails(connection)
      const db = sqliteDb<{ def9_module_auth_migrations: { name: string } }>(
        connection
      )
      await db.schema.dropTable("auth__api_key_roles").execute()
      await db.schema
        .alterTable("auth__api_keys")
        .renameColumn("createdBy", "userId")
        .execute()
      await db
        .deleteFrom("def9_module_auth_migrations")
        .where("name", "=", "0006_app_api_keys")
        .execute()
    } finally {
      await connection.close()
    }

    const after = await startApp(module, directory)
    try {
      const headers = { authorization: `Bearer ${key.key}` }
      assert.equal((await after.call("/session", { headers })).status, 401)
      const manage = after.app.api(auth).asSystem("test")
      assert.deepEqual((await manage.listApiKeys()).data, [])
    } finally {
      await after.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
