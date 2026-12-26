import assert from "node:assert/strict"
import { test } from "node:test"

import { startApp } from "./support/app.ts"
import { images } from "./support/images.ts"

test("anyone can see the name and logo of an organization they know the slug of", async () => {
  const app = await startApp()
  try {
    const as = await app.signUp("dana@example.test", "Dana")
    const created = await app.call("/organizations", {
      method: "POST",
      body: { name: "Acme", slug: "acme", logo: images.png() },
      as,
    })
    const org: string = created.body.data.id
    const brand = (id: string) => app.call(`/organizations/brands/${id}`)
    const acme = { slug: "acme", name: "Acme", logo: images.png() }
    // An older address has the ID in it, and still opens the organization.
    for (const id of ["acme", org]) {
      const { status, body } = await brand(id)
      assert.equal(status, 200)
      assert.deepEqual(body.data, acme)
    }

    const updated = await app.call("/organizations/current", {
      method: "PATCH",
      body: { name: "Acme Inc", logo: null },
      as,
      org,
    })
    assert.equal(updated.status, 200)
    assert.deepEqual((await brand("acme")).body.data, {
      slug: "acme",
      name: "Acme Inc",
      logo: null,
    })

    const removed = await app.call("/organizations/current", {
      method: "DELETE",
      as,
      org,
    })
    assert.equal(removed.status, 200)
    for (const id of ["acme", org, "nobody"]) {
      const { status, body } = await brand(id)
      assert.equal(status, 404, id)
      assert.equal(body.error.code, "ORGANIZATION_NOT_FOUND")
    }
  } finally {
    await app.close()
  }
})
