import assert from "node:assert/strict"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { after, test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"

import { createNextApp } from "./support/next-app.ts"
import { createAdmin } from "./support/pages.ts"

const app = createNextApp()
after(() => app.remove())

const strict = /default-src 'none'; script-src 'self'/

test("next build makes the admin, and next start serves it", async () => {
  // A page for every address must not get the admin's.
  const everything = join(app.root, "src/app/[...slug]")
  mkdirSync(everything, { recursive: true })
  writeFileSync(
    join(everything, "page.tsx"),
    `export default async function Page({ params }: PageProps<"/[...slug]">) {
      "use cache"
      return <p>The app's {(await params).slug.join("/")}</p>
    }
    export const generateStaticParams = () => [{ slug: ["about"] }]`
  )
  app.migrate()
  const build = app.run(["build"])
  assert.equal(build.status, 0, build.output)
  assert.match(
    readFileSync(join(app.root, "public/admin/.gitignore"), "utf8"),
    /^\*$/m
  )

  const { url } = await app.start("start")
  const index = await (await fetch(`${url}/admin`)).text()
  assert.match(index, /<title>Test admin<\/title>/)
  // A link straight to a screen, and a reload there, get the same page.
  for (const path of [
    "/admin",
    "/admin/changelog",
    "/admin/auth/users/usr_1",
  ]) {
    const response = await fetch(url + path)
    assert.equal(response.status, 200, path)
    assert.equal(await response.text(), index, path)
    assert.match(response.headers.get("content-security-policy") ?? "", strict)
    assert.equal(response.headers.get("x-frame-options"), "DENY")
    assert.equal(response.headers.get("cache-control"), "no-cache")
  }

  const [script] = /\/admin\/assets\/[^"]+\.js/.exec(index) ?? []
  const [style] = /\/admin\/assets\/[^"]+\.css/.exec(index) ?? []
  for (const file of [script, style]) {
    assert.ok(file, index)
    const response = await fetch(url + file)
    assert.equal(response.status, 200, file)
    assert.match(response.headers.get("cache-control") ?? "", /immutable/)
  }
  const missing = await fetch(`${url}/admin/assets/index-gone.js`)
  assert.doesNotMatch(missing.headers.get("cache-control") ?? "", /immutable/)
  assert.notEqual(await missing.text(), index)

  // The admin's headers stay with the admin.
  const about = await fetch(`${url}/about`)
  assert.match(await about.text(), /The app/)
  assert.equal(about.headers.get("content-security-policy"), null)

  // The admin and the API share an address, so one session covers both.
  const cookie = await createAdmin(url)
  const users = await fetch(`${url}/api/v1/users`, { headers: { cookie } })
  assert.equal(users.status, 200, await users.text())
})

test("next dev serves the admin with hot reload", async () => {
  // Left out of the pattern that keeps a proxy away from the admin.
  const proxy = join(app.root, "src/proxy.ts")
  const source = `import { NextResponse } from "next/server"
    export const proxy = () => NextResponse.next()\n`
  writeFileSync(proxy, source)
  const { url, output } = await app.start("dev", {
    DEF9_AUTH_SETUP_TOKEN: undefined,
    DEF9_SQLITE_PATH: join(app.root, "dev.sqlite"),
  })
  // The files of an earlier build are still there, and don't answer.
  assert.ok(existsSync(join(app.root, "public/admin/index.html")))
  const page = await fetch(`${url}/admin/changelog`)
  const html = await page.text()
  assert.equal(page.status, 200, output())
  assert.match(html, /\/admin\/@vite\/client/)
  assert.equal((await fetch(`${url}/admin`)).status, 200)
  const matcher =
    /src\/proxy\.ts also runs for the admin.*(export const config = .*)/
  const [, line] = matcher.exec(output()) ?? []
  assert.ok(line, output())

  // The link that creates the first admin works as it is.
  await fetch(`${url}/api/health`)
  const [, link] = /Open this link: (\S+)#token=/.exec(output()) ?? []
  assert.equal(link, `${url}/admin/auth/setup`)

  const client = await (await fetch(`${url}/admin/@vite/client`)).text()
  const [, token] = /wsToken = "([^"]+)"/.exec(client) ?? []
  assert.ok(token)
  // Next.js changes this address on the way to Vite.
  const picture = `${url}/admin/@fs${app.root}/node_modules/@def9/admin/dist/app/access/blocks.svg?import&raw`
  assert.match(await (await fetch(picture)).text(), /export default "<svg/)

  const socket = new WebSocket(
    `${url.replace("http", "ws")}/admin/live?token=${token}`,
    "vite-hmr"
  )
  const messages: string[] = []
  socket.addEventListener("message", ({ data }) => messages.push(String(data)))
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve)
    socket.addEventListener("error", reject)
  })
  const screen = join(app.root, "src/modules/changelog/admin/index.tsx")
  const [, main] = /src="(\/admin\/main\.js[^"]*)"/.exec(html) ?? []
  const entry = await (await fetch(url + main)).text()
  const [, address] =
    /from "([^"]*changelog\/admin\/index\.tsx[^"]*)"/.exec(entry) ?? []
  assert.ok(address, entry)
  assert.match(await (await fetch(url + address)).text(), /Draft one/)
  writeFileSync(
    screen,
    readFileSync(screen, "utf8").replace("Draft one", "Draft two")
  )
  for (let wait = 0; wait < 50; wait++) {
    if (messages.some((text) => /index\.tsx|full-reload/.test(text))) break
    await delay(100)
  }
  assert.match(messages.join("\n"), /index\.tsx|full-reload/)
  socket.close()

  // The line from the warning is one that Next.js accepts.
  writeFileSync(proxy, source + line)
  const again = await app.start("dev")
  assert.equal((await fetch(`${again.url}/admin`)).status, 200)
  assert.doesNotMatch(again.output(), /also runs for the admin|[Ii]nvalid/)
})

test("an app that turned its admin off serves none, not even an old one", async () => {
  const file = join(app.root, "src/def9.config.ts")
  const source = readFileSync(file, "utf8")
  const off = source.replace("admin({", "admin({ enabled: false,")
  assert.notEqual(off, source)
  writeFileSync(file, off)

  const built = join(app.root, "public/admin")
  assert.ok(existsSync(join(built, "index.html")))
  const dev = await app.start("dev")
  for (const path of ["/admin", "/admin/index.html"]) {
    const page = await (await fetch(dev.url + path)).text()
    assert.doesNotMatch(page, /<title>Test admin|@vite\/client/, path)
  }
  assert.equal(existsSync(built), false)

  // One that a build left at another path goes too. The app's files stay.
  const moved = join(app.root, "public/manage")
  mkdirSync(moved)
  writeFileSync(
    join(moved, ".gitignore"),
    "# Def9 builds the admin into this folder, and replaces it.\n*\n"
  )
  const own = join(app.root, "public/downloads")
  mkdirSync(own)
  writeFileSync(join(own, ".gitignore"), "*\n")
  const { status, output } = app.run(["build"])
  assert.equal(status, 0, output)
  assert.equal(existsSync(moved), false)
  assert.equal(existsSync(built), false)
  assert.ok(existsSync(join(own, ".gitignore")))

  const { url } = await app.start("start")
  const page = await (await fetch(`${url}/admin`)).text()
  assert.doesNotMatch(page, /<title>Test admin/)
  assert.equal((await fetch(`${url}/api/health`)).status, 200)
  writeFileSync(file, source)
})

test("a build stops when the app has a page at the admin's path", () => {
  const folder = join(app.root, "src/app/(team)/admin/reports")
  mkdirSync(folder, { recursive: true })
  writeFileSync(
    join(folder, "page.tsx"),
    "export default function Page() { return null }"
  )
  const { status, output } = app.run(["build"])
  assert.notEqual(status, 0)
  assert.match(
    output,
    /admin goes to \/admin, but this app has src\/app\/\(team\)\/admin\/reports\/page\.tsx/
  )
})
