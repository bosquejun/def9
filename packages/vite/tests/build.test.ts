import assert from "node:assert/strict"
import { test } from "node:test"

import { createProject } from "./support/app.ts"

test("def9 build bundles each site, and the app serves them", async (t) => {
  const app = await createProject(t)
  const build = app.def9("build")
  assert.deepEqual(await build.closed, [0, null], build.output)
  assert.match(build.output, /Built the site for \/\n/)
  assert.match(build.output, /Built the site for \/portal\n/)

  const server = app.serve()
  const [, address] = await server.waitFor(/listening at (http:\/\/[\w.:]+)/)
  const get = (path: string, init?: RequestInit) => fetch(address + path, init)
  const titleOf = async (path: string) =>
    /<title>(.*)<\/title>/.exec(await (await get(path)).text())?.[1]

  for (const path of ["/", "/products/1?tab=a", "/portals"])
    assert.equal(await titleOf(path), "Storefront", path)
  for (const path of ["/portal", "/portal/", "/portal/invoices/1"])
    assert.equal(await titleOf(path), "Portal", path)

  const page = await get("/")
  const policy = page.headers.get("content-security-policy") ?? ""
  assert.match(policy, /script-src 'self' https:\/\/stats\.example\.com;/)
  assert.doesNotMatch(
    (await get("/portal")).headers.get("content-security-policy") ?? "",
    /stats/
  )

  // The site's own vite.config applies, and its code can use the contract.
  const [, script] =
    /src="(\/_assets\/[^"]+\.js)"/.exec(await page.text()) ?? []
  const code = await get(script)
  assert.match(code.headers.get("cache-control") ?? "", /immutable/)
  assert.match(await code.text(), /own-config/)
  const [, nested] =
    /src="(\/portal\/_assets\/[^"]+\.js)"/.exec(
      await (await get("/portal")).text()
    ) ?? []
  assert.equal((await get(nested)).status, 200)

  // Files from public/ have no hash, so browsers have to check them again.
  const picture = await get("/assets/my-portrait.svg")
  assert.equal(picture.headers.get("cache-control"), "no-cache")

  // Everything else keeps its own answer.
  const greeting = await get("/api/v1/portals/greeting")
  assert.match(await greeting.text(), /Hello from portal/)
  for (const path of [
    "/api",
    "/api/v1/unknown",
    "/api/v1/portals/unknown",
    "/_assets/old.js",
    "/missing.png",
  ]) {
    const response = await get(path)
    assert.equal(response.status, 404, path)
    assert.match(await response.text(), /"NOT_FOUND"/, path)
  }
  assert.equal((await get("/", { method: "POST" })).status, 404)
  assert.equal((await get("/api/health")).status, 200)
})

test("the build explains what is missing", async (t) => {
  const app = await createProject(t)
  await app.write(
    "src/modules/portal/site.ts",
    `import { viteSite } from "@def9/vite"
const site = viteSite({ path: "/portal", root: "./pages" })
export default site
`
  )
  const missing = app.def9("build")
  assert.deepEqual(await missing.closed, [1, null])
  assert.match(missing.output, /Could not build the site of module portal/)
  assert.match(missing.output, /no index\.html in .*src.modules.portal.pages/)

  await app.write(
    "src/modules/portal/site.ts",
    `import { viteSite } from "@def9/vite"
const site = viteSite()
export default site
`
  )
  const twice = app.def9("build")
  assert.deepEqual(await twice.closed, [1, null])
  assert.match(
    twice.output,
    /Modules storefront and portal both have a site at \//
  )
})
