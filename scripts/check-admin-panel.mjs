// Follow the site's admin panel tutorial in the packed app, in the order the
// page gives, then check what each role on it may do.
import assert from "node:assert/strict"
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { parseCurl } from "./check-teams.mjs"
import { codeBlocks, pageRequests } from "./docs-pages.mjs"

const page = "admin-panel"

/** The file as the CLI wrote it, with the change the page makes to it. */
const changed = {
  "src/def9.config.ts": (source) =>
    source
      .replace(
        "\nexport default",
        '\nimport flags from "./modules/flags/index.ts"\n\nexport default'
      )
      .replace("admin()]", "admin(), flags()]"),
  "tsconfig.json": (source) => {
    const config = JSON.parse(source)
    config.compilerOptions.lib.push("DOM", "DOM.Iterable")
    config.compilerOptions.jsx = "react-jsx"
    return config
  },
}

/**
 * Follows the tutorial from a new app, in a folder of its own. `command` runs
 * the CLI there and `node` runs Node.
 */
export function followAdminPanel(root, manifest, { command, node }) {
  mkdirSync(root)
  writeFileSync(join(root, "package.json"), JSON.stringify(manifest))

  function write(file, source) {
    const path = join(root, file)
    if (changed[file])
      assert.deepEqual(
        file.endsWith(".json") ? JSON.parse(source) : source,
        changed[file](readFileSync(path, "utf8")),
        `The tutorial's ${file} isn't the app's own with its change`
      )
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, source)
  }
  function run(line) {
    if (line.startsWith("npx @def9/cli create ")) command("init")
    else if (line.startsWith("npx def9 ")) command(...line.split(" ").slice(2))
    // The page's app starts here. A build compiles the same files, and the
    // packages it installs are already beside this folder.
    else if (line === "npm run dev") command("build")
    else
      assert.match(line, /^(cd|npm install) /, `This check can't run ${line}`)
  }

  for (const { lang, file, code } of codeBlocks(page)) {
    if (file) write(file, code)
    else if (lang === "bash" && !code.startsWith("curl "))
      code.trim().split("\n").forEach(run)
  }
  assert.deepEqual(readdirSync(join(root, "migrations")), ["0001_add_flags.ts"])
  assert.match(command("migrate", "new", "none"), /No changes to write/)

  // The page changes its screens last, while the app is running.
  command("build")
  const assets = join(root, "dist/admin-app")
  const scripts = readdirSync(assets, { recursive: true })
    .filter((file) => file.endsWith(".js"))
    .map((file) => readFileSync(join(assets, file), "utf8"))
  assert.ok(
    scripts.some((source) => source.includes("Turn parts of the product on")),
    "The built admin doesn't have the tutorial's list"
  )
  const requests = JSON.stringify(pageRequests(page, {}).map(parseCurl))
  node("--input-type=module", "--eval", `await (${exercise})(${requests})`)
}

// Runs as a Node module inside the app, so it can't use this file's imports.
async function exercise([signUp, refused, ...others]) {
  const { default: assert } = await import("node:assert/strict")
  const { defineConfig, defineLogger } = await import("@def9/core")
  const { createApp } = await import("@def9/core/server")
  const { createRestAdapter } = await import("@def9/http")
  const { default: config } = await import("./dist/def9.config.js")
  assert.deepEqual(others, [], "The page has a request this check ignores")
  let token
  const logger = defineLogger({
    write({ message }) {
      token ??= /Setup token: (\S+)$/.exec(message)?.[1]
    },
  })
  const { framework: _, ...settings } = config
  const app = createApp(defineConfig({ ...settings, logger }))
  await app.start()
  try {
    const api = "http://127.0.0.1:39490/api/v1/"
    const cookies = {}
    /** Sends a request and returns its data, or its error. */
    async function send(who, method, path, status, body, headers) {
      const id = path.split("/")[0]
      const response = await createRestAdapter(
        app.modules.find((mod) => mod.id === id),
        { onError: (err) => console.error(err) }
      ).handle({
        url: api + path,
        method,
        headers: new Headers({ ...headers, cookie: cookies[who] ?? "" }),
        body,
        ip: "127.0.0.1",
      })
      assert.equal(response.status, status, `${who}: ${method} ${path}`)
      const cookie = response.headers.get("set-cookie")
      if (cookie) cookies[who] = cookie.split(";")[0]
      const { data, error } = await response.json()
      return error ?? data
    }
    const follow = ({ url, headers, body, sends, saves }, status) =>
      send(sends ?? saves, "POST", url.slice(api.length), status, body, headers)

    const password = "a temporary test password"
    const you = { token, email: "you@example.com", password }
    await send("you", "POST", "auth/setup", 200, you)

    // What the forms and the list's switches send.
    const flag = { description: "The one-page checkout", enabled: false }
    const invalid = { ...flag, name: "New Checkout" }
    assert.match(
      JSON.stringify(await send("you", "POST", "flags", 400, invalid)),
      /Use lowercase letters, numbers and hyphens/
    )
    const named = { ...flag, name: "new-checkout" }
    const { id } = await send("you", "POST", "flags", 201, named)
    await send("you", "POST", "flags", 409, named)
    const on = { enabled: true }
    await send("you", "PATCH", `flags/${id}`, 200, on)

    const ben = (await follow(signUp, 200)).user
    await send("ben.txt", "GET", "admin/access", 403)
    await send("ben.txt", "GET", "flags", 403)

    // The boxes the page has the reader check, by the names it gives them.
    const all = await send("you", "GET", "auth/roles/permissions", 200)
    const box = (module, label) => {
      const matches = all.filter(
        (item) => item.name.startsWith(`${module}:`) && item.label === label
      )
      assert.equal(matches.length, 1, `${module}: ${label}`)
      return matches[0].name
    }
    const role = await send("you", "POST", "auth/roles", 201, {
      name: "Support",
    })
    const grant = (permissions) =>
      send("you", "PUT", `auth/roles/permissions/${role.id}`, 200, {
        permissions,
      })
    const look = [
      box("admin", "Open the admin"),
      box("flags", "List"),
      box("flags", "View"),
    ]
    await grant(look)
    const holder = { userId: ben.id, roleId: role.id }
    await send("you", "POST", "auth/roles/assignments", 200, holder)

    await send("ben.txt", "GET", "admin/access", 200)
    const [seen] = await send("ben.txt", "GET", "flags", 200)
    assert.deepEqual([seen.name, seen.enabled], ["new-checkout", true])
    assert.equal((await follow(refused, 403)).code, "FORBIDDEN")
    const off = { enabled: false }
    await send("ben.txt", "PATCH", `flags/${id}`, 403, off)
    await grant([...look, box("flags", "Update")])
    await send("ben.txt", "PATCH", `flags/${id}`, 200, off)
    await send("ben.txt", "DELETE", `flags/${id}`, 403)
    await send("you", "DELETE", `flags/${id}`, 200)
  } finally {
    await app.close()
  }
}
