import assert from "node:assert/strict"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"

import { createProject } from "./support/app.ts"

test("def9 develop serves the sites with hot reload", async (t) => {
  const app = await createProject(t)
  const develop = app.def9("develop")
  const [, address] = await develop.waitFor(/listening at (http:\/\/[\w.:]+)/)
  const [, site] = await develop.waitFor(
    /Site with hot reload at (http:\/\/localhost:\d+)\/\n/
  )
  const text = async (url: string) => (await fetch(url)).text()

  // Both sites and the API share one address, as they do once built.
  assert.match(await text(`${site}/products/1`), /Storefront[^]*\/main\.ts/)
  assert.match(await text(`${site}/portal`), /Portal[^]*\/portal\/main\.ts/)
  assert.match(await text(`${site}/portal/invoices`), /Portal/)
  assert.match(
    await text(`${site}/api/v1/portals/greeting`),
    /Hello from portal/
  )
  assert.match(await text(`${site}/api/unknown`), /"NOT_FOUND"/)

  // The app sends its visitors there.
  for (const [from, to] of [
    ["/", "/"],
    ["/products/1?tab=a", "/products/1?tab=a"],
    ["/portal", "/portal/"],
  ]) {
    const response = await fetch(address + from, { redirect: "manual" })
    assert.equal(response.status, 302, from)
    assert.equal(response.headers.get("location"), site + to)
  }

  // An edit reaches open pages, and leaves the app running.
  const socketUrl = async (path: string) => {
    const client = await text(`${site}${path}@vite/client`)
    const [, token] = /wsToken = "([^"]+)"/.exec(client) ?? []
    return `${site.replace("http", "ws")}${path}?token=${token}`
  }
  const updates: string[] = []
  await text(`${site}/portal/main.ts`)
  const socket = new WebSocket(await socketUrl("/portal/"), "vite-hmr")
  t.after(() => socket.close())
  socket.onmessage = ({ data }) => updates.push(String(data))
  await new Promise((done, fail) => {
    socket.onopen = done
    socket.onerror = fail
  })
  await app.write("src/modules/portal/web/main.ts", 'document.title = "new"\n')
  const deadline = Date.now() + 10_000
  while (!updates.some((data) => /full-reload|"update"/.test(data))) {
    assert.ok(Date.now() < deadline, `No update: ${updates.join()}`)
    await delay(25)
  }
  assert.match(await text(`${site}/portal/main.ts`), /"new"/)
  await delay(500)
  assert.doesNotMatch(develop.output, /Restarting/)

  // A new vite.config applies without a restart either.
  await app.write(
    "src/modules/storefront/web/vite.config.ts",
    `import { defineConfig } from "vite"
const rename = (html: string) => html.replace("Storefront", "Renamed")
export default defineConfig({
  plugins: [{ name: "rename", transformIndexHtml: rename }],
})
`
  )
  let page = ""
  while (!page.includes("Renamed")) {
    assert.ok(Date.now() < deadline + 10_000, page + develop.output)
    page = await text(`${site}/`)
    await delay(50)
  }

  // The server's own files still restart the app, and the sites stay up.
  await app.write(
    "src/modules/portal/server/handlers.ts",
    `import { defineHandlers } from "@def9/core/server"
import portal from "../index.ts"
export default defineHandlers(portal, { getGreeting: () => ({ text: "Changed" }) })
`
  )
  await develop.waitFor(/Restarting[^]*listening at/)
  let greeting = ""
  while (!greeting.includes("Changed")) {
    assert.ok(Date.now() < deadline + 20_000, greeting)
    greeting = await fetch(`${site}/api/v1/portals/greeting`).then(
      (response) => response.text(),
      () => ""
    )
    await delay(50)
  }
  assert.equal(await develop.stop(), 0)
})
