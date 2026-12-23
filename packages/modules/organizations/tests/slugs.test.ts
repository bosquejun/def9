import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { testDatabase, testDb } from "@def9/test-support"

import { startApp } from "./support/app.ts"

test("an organization gets a unique slug from its name, which names it too", async () => {
  const app = await startApp()
  try {
    const dana = await app.signUp("dana@example.test", "Dana")
    const sam = await app.signUp("sam@example.test", "Sam")
    const create = async (name: string) =>
      (
        await app.call("/organizations", {
          method: "POST",
          body: { name },
          as: dana,
        })
      ).body.data

    const first = await create("Café Acme, Inc.")
    assert.equal(first.slug, "cafe-acme-inc")
    assert.equal((await create("cafe acme inc")).slug, "cafe-acme-inc-2")
    assert.equal((await create("株式会社")).slug, "organization")
    // It would otherwise name the default organization.
    assert.equal((await create("Default")).slug, "default-2")

    const opened = await app.call("/organizations/current", {
      as: dana,
      org: first.slug,
    })
    assert.equal(opened.body.data.id, first.id)
    const staff = await app.call("/organizations/current", {
      as: app.adminCookie,
      org: first.slug,
    })
    assert.equal(staff.body.data.id, first.id)

    // A stranger reads the same answer whether the slug exists or not.
    for (const org of [first.slug, "nobody-has-this"]) {
      const refused = await app.call("/organizations/current", { as: sam, org })
      assert.equal(refused.status, 404)
      assert.equal(refused.body.error.code, "TENANT_NOT_FOUND")
    }

    // Links keep working after a rename.
    const renamed = await app.call("/organizations/current", {
      method: "PATCH",
      body: { name: "Globex" },
      as: dana,
      org: first.slug,
    })
    assert.equal(renamed.body.data.name, "Globex")
    assert.equal(renamed.body.data.slug, "cafe-acme-inc")
  } finally {
    await app.close()
  }
})

test("organizations created before slugs existed get one", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-slugs-"))
  try {
    const before = await startApp({}, [], directory)
    const as = await before.signUp("dana@example.test", "Dana")
    for (const name of ["Acme", "Acme!"]) {
      await before.call("/organizations", {
        method: "POST",
        body: { name },
        as,
      })
    }
    await before.stop()

    const connection = await testDatabase({ directory }).open()
    try {
      const db = testDb<{
        def9_module_organizations_migrations: { name: string }
      }>(connection)
      await db.schema.dropIndex("organizations__organizations_slug").execute()
      await db.schema
        .alterTable("organizations__organizations")
        .dropColumn("slug")
        .execute()
      await db
        .deleteFrom("def9_module_organizations_migrations")
        .where("name", "=", "0002_slug")
        .execute()
    } finally {
      await connection.close()
    }

    const after = await startApp({}, [], directory)
    try {
      const all = await after.call("/organizations/all", {
        as: after.adminCookie,
      })
      assert.deepEqual(
        all.body.data.map(({ slug }: { slug: string }) => slug).sort(),
        ["acme", "acme-2", "default"]
      )
    } finally {
      await after.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
