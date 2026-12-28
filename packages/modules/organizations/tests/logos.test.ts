import assert from "node:assert/strict"
import { test } from "node:test"

import { startApp } from "./support/app.ts"
import { images } from "./support/images.ts"

const kilobyte = 1024

test("an organization shows its logo to its members until someone removes it", async () => {
  const app = await startApp()
  try {
    const as = await app.signUp("dana@example.test", "Dana")
    const created = await app.call("/organizations", {
      method: "POST",
      body: { name: "Acme", logo: images.png() },
      as,
    })
    assert.equal(created.status, 201)
    assert.equal(created.body.data.logo, images.png())
    const org: string = created.body.data.id
    const plain = await app.call("/organizations", {
      method: "POST",
      body: { name: "Beta" },
      as,
    })
    assert.equal(plain.body.data.logo, null)

    const listed = async () => {
      const { body } = await app.call("/organizations", { as })
      return body.data.map(({ logo }: { logo: string | null }) => logo)
    }
    const update = async (body: object) => {
      const updated = await app.call("/organizations/current", {
        method: "PATCH",
        body,
        as,
        org,
      })
      assert.equal(updated.status, 200)
      return updated.body.data
    }
    assert.deepEqual(await listed(), [images.png(), null])

    // What an update leaves out stays.
    const renamed = await update({ name: "Acme Inc" })
    assert.equal(renamed.name, "Acme Inc")
    assert.equal(renamed.logo, images.png())
    const redrawn = await update({ logo: images.webp() })
    assert.equal(redrawn.name, "Acme Inc")
    assert.equal(redrawn.logo, images.webp())
    assert.equal((await update({})).logo, images.webp())
    assert.equal((await update({ logo: null })).logo, null)
    assert.deepEqual(await listed(), [null, null])

    // Admins list every organization, so those come without their logos.
    const all = await app.call("/organizations/all", { as: app.adminCookie })
    for (const organization of all.body.data) {
      assert.ok(!("logo" in organization))
    }
  } finally {
    await app.close()
  }
})

test("a logo is a small PNG, JPEG or WebP image and nothing else", async () => {
  const app = await startApp()
  try {
    const as = await app.signUp("dana@example.test", "Dana")
    const { body } = await app.call("/organizations", {
      method: "POST",
      body: { name: "Acme" },
      as,
    })
    const send = (logo: unknown) =>
      app.call("/organizations/current", {
        method: "PATCH",
        body: { logo },
        as,
        org: body.data.id,
      })

    for (const image of Object.values(images)) {
      assert.equal((await send(image())).status, 200)
      assert.equal((await send(image(32 * kilobyte))).status, 200)
      const tooLarge = await send(image(33 * kilobyte))
      assert.equal(tooLarge.status, 400)
      assert.match(JSON.stringify(tooLarge.body), /at most 32 KB/)
    }

    const base64 = (text: string) => Buffer.from(text).toString("base64")
    const page = base64("<script>alert(1)</script>")
    for (const logo of [
      "",
      "https://example.test/logo.png",
      "javascript:alert(1)",
      `data:text/html;base64,${page}`,
      `data:image/svg+xml;base64,${base64("<svg onload='alert(1)'/>")}`,
      // What it claims to be has to match how it starts.
      `data:image/png;base64,${page}`,
      images.jpeg().replace("image/jpeg", "image/png"),
      images.png().replace("image/png", "image/webp"),
      `${images.png()}"onerror="alert(1)`,
      `${images.png()}\n`,
      ` ${images.png()}`,
    ]) {
      const refused = await send(logo)
      assert.equal(refused.status, 400, logo.slice(0, 60))
      assert.equal(refused.body.error.code, "VALIDATION_FAILED")
    }
  } finally {
    await app.close()
  }
})
