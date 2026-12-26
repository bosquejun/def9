import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { testDatabase, testDb } from "@def9/test-support"

import { slugify, slugifyTyped } from "../dist/contract/slug.js"
import { startApp } from "./support/app.ts"

test("an address that someone types turns into a slug as they go", () => {
  const typed = (text: string) => {
    let value = ""
    for (const letter of text) value = slugifyTyped(value + letter)
    return value
  }
  assert.equal(typed("Acme, Inc"), "acme-inc")
  assert.equal(typed("  Café — Zürich"), "cafe-zurich")
  // They may go on after a separator, and sending it drops the end.
  assert.equal(typed("acme_"), "acme-")
  assert.equal(slugify("acme-"), "acme")
  assert.equal(typed("-"), "")
  assert.equal(typed("a".repeat(60)), "a".repeat(48))
  // No room is left for what comes after the separator.
  assert.equal(typed(`${"a".repeat(47)} b`), "a".repeat(47))
})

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

test("someone can choose the slug, and hears of a free one when it's taken", async () => {
  const app = await startApp()
  try {
    const as = await app.signUp("dana@example.test", "Dana")
    const create = (slug: string, name = "Acme") =>
      app.call("/organizations", { method: "POST", body: { name, slug }, as })

    const first = await create("hq")
    assert.equal(first.status, 201)
    assert.equal(first.body.data.slug, "hq")
    const taken = await create("hq")
    assert.equal(taken.status, 409)
    assert.equal(taken.body.error.code, "SLUG_TAKEN")
    assert.deepEqual(taken.body.error.details, { free: "hq-2" })
    assert.match(taken.body.error.message, /hq\. hq-2 is free/)

    // Of two people who want the same one, one gets it.
    const race = await Promise.all([create("pier"), create("pier")])
    assert.deepEqual(race.map(({ status }) => status).sort(), [201, 409])

    // A free one is never too long to use.
    const long = "a".repeat(48)
    assert.equal((await create(long)).status, 201)
    const { free } = (await create(long)).body.error.details
    assert.equal(free.length, 48)
    assert.equal((await create(free)).status, 201)

    for (const slug of [
      "",
      "Acme",
      "acme inc",
      "acme--inc",
      "-acme",
      "acme-",
      // Only IDs have one, and the default organization's has none.
      "org_acme",
      "default",
      "a".repeat(49),
    ]) {
      const refused = await create(slug)
      assert.equal(refused.status, 400, slug)
      assert.equal(refused.body.error.code, "VALIDATION_FAILED")
    }
  } finally {
    await app.close()
  }
})

test("an app from before slugs, logos and first owners keeps its data", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-slugs-"))
  try {
    const before = await startApp({}, [], directory)
    const as = await before.signUp("dana@example.test", "Dana")
    const created = []
    for (const name of ["Acme", "Acme!"]) {
      const body = { name }
      created.push(
        await before.call("/organizations", { method: "POST", body, as })
      )
    }
    const invite = await before.call("/organizations/current/invites", {
      method: "POST",
      body: { roleId: created[0].body.data.roleId },
      as,
      org: created[0].body.data.id,
    })
    await before.stop()

    const connection = await testDatabase({ directory }).open()
    try {
      const db = testDb<{
        def9_module_organizations_migrations: { name: string }
        organizations__organizations: { id: string; name: string }
      }>(connection)
      await db
        .updateTable("organizations__organizations")
        .set({ name: "Default organization" })
        .where("id", "=", "default")
        .execute()
      await db.schema.dropIndex("organizations__organizations_slug").execute()
      for (const [table, column] of [
        ["organizations__organizations", "slug"],
        ["organizations__organizations", "logo"],
        ["organizations__invites", "firstOwner"],
      ]) {
        await db.schema.alterTable(table).dropColumn(column).execute()
      }
      await db
        .deleteFrom("def9_module_organizations_migrations")
        .where("name", ">=", "0003_slug")
        .execute()
    } finally {
      await connection.close()
    }

    const after = await startApp({}, [], directory)
    try {
      const slugs = async (query = "") => {
        const { body } = await after.call(`/organizations/all${query}`, {
          as: after.adminCookie,
        })
        return body.data.map(({ slug }: { slug: string }) => slug).sort()
      }
      assert.deepEqual(await slugs(), ["acme", "acme-2"])
      const existing = await after.call("/organizations/current", {
        as: after.adminCookie,
        org: "default",
      })
      assert.equal(existing.body.data.name, "Existing data")
      // Staff find an organization by the address someone sent them.
      assert.deepEqual(await slugs("?search=acme-2"), ["acme-2"])

      const sam = await after.signUp("sam@example.test", "Sam")
      const joined = await after.call("/organizations/invites/accept", {
        method: "POST",
        body: { token: invite.body.data.token },
        as: sam,
      })
      assert.equal(joined.status, 200)
      assert.equal(joined.body.data.logo, null)
    } finally {
      await after.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
