// Follow the site's multi-tenant tutorial in the packed app, and send the
// requests it shows.
import assert from "node:assert/strict"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { pageFiles, pageRequests } from "./docs-pages.mjs"

const page = "multi-tenant-api"
const config = "src/def9.config.ts"

/** What a curl command sends, and the cookie files it reads and writes. */
export function parseCurl(command) {
  const [, ...words] = Array.from(
    command.replaceAll("\\\n", " ").matchAll(/'([^']*)'|\S+/g),
    ([word, quoted]) => quoted ?? word
  )
  const request = { headers: {} }
  while (words.length) {
    const word = words.shift()
    if (word === "-H") {
      const [name, value] = words.shift().split(": ")
      request.headers[name] = value
    } else if (word === "-d") request.body = JSON.parse(words.shift())
    else if (word === "-b") request.sends = words.shift()
    else if (word === "-c") request.saves = words.shift()
    else {
      assert.match(word, /^http:/, `This check can't read ${word} in curl`)
      request.url = word
    }
  }
  return request
}

/**
 * Follows the tutorial from a new app, in a folder of its own. `command` runs
 * the CLI there and `node` runs Node.
 */
export function followTeams(root, manifest, { command, node }) {
  mkdirSync(root)
  const read = (file) => readFileSync(join(root, file), "utf8")
  writeFileSync(join(root, "package.json"), JSON.stringify(manifest))
  command("init")
  command("add", "organizations")
  const added = read(config)

  const files = pageFiles(page)
  assert.deepEqual([...files.keys()].sort(), [
    config,
    "src/modules/notes/contract.ts",
    "src/modules/notes/index.ts",
    "src/modules/notes/server/handlers.ts",
    "src/modules/notes/server/migrations.ts",
    "src/modules/notes/server/models.ts",
  ])
  assert.equal(
    files
      .get(config)
      .replace('import notes from "./modules/notes/index.ts"\n\n', "")
      .replace(", notes()", ""),
    added,
    "The tutorial's config isn't what def9 add writes plus the notes module"
  )
  for (const [file, source] of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), source)
  }
  command("check")
  const requests = JSON.stringify(pageRequests(page, {}).map(parseCurl))
  node("--input-type=module", "--eval", `await (${exerciseTeams})(${requests})`)
}

// Runs as a Node module inside the app, so it can't use this file's imports.
async function exerciseTeams(requests) {
  const { default: assert } = await import("node:assert/strict")
  const { defineConfig, defineLogger } = await import("@def9/core")
  const { createApp } = await import("@def9/core/server")
  const { createRestAdapter } = await import("@def9/http")
  const { default: config } = await import("./dist/def9.config.js")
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
    const adapters = new Map(
      app.modules.map((mod) => [
        mod.id,
        createRestAdapter(mod, { onError: (err) => console.error(err) }),
      ])
    )
    const api = "http://127.0.0.1:39490/api/v1/"
    const cookies = {}
    // What the reader fills in, by the name the page gives it.
    const values = { YOUR_PASSWORD: "a temporary test password" }

    /** Sends a request and returns its data, or its error's code. */
    async function send(request, status) {
      const { url, headers, body, sends, saves } = JSON.parse(
        Object.entries(values).reduce(
          (text, [name, value]) => text.replaceAll(name, value),
          JSON.stringify(request)
        )
      )
      const id = url.slice(api.length).split("/")[0]
      const response = await adapters.get(id).handle({
        url,
        method: body ? "POST" : "GET",
        headers: new Headers({
          ...headers,
          ...(sends && { cookie: cookies[sends] }),
        }),
        body,
        ip: "127.0.0.1",
      })
      assert.equal(response.status, status, url)
      if (saves)
        cookies[saves] = response.headers.get("set-cookie").split(";")[0]
      const { data, error } = await response.json()
      return error?.code ?? data
    }
    const steps = requests.values()
    const next = (status) => send(steps.next().value, status)

    // The reader arrives with an admin account.
    const email = "you@example.com"
    const setup = { token, email, password: "YOUR_PASSWORD" }
    await send({ url: api + "auth/setup", body: setup }, 200)
    await next(200)
    values.ORG_ID = (await next(201)).id
    const note = await next(201)
    values.NOTE_ID = note.id
    values.ROLE_ID = (await next(201)).id
    values.INVITE_TOKEN = (await next(200)).token

    await next(200)
    const joined = await next(200)
    assert.equal(joined.id, values.ORG_ID)
    assert.deepEqual(await next(200), [note])

    // Cleo is refused by name, and with the note's ID from elsewhere.
    await next(200)
    assert.equal(await next(404), "TENANT_NOT_FOUND")
    values.NORTHWIND_ID = (await next(201)).id
    assert.equal(await next(404), "NOT_FOUND")
    assert.ok(steps.next().done, "The page has a request this check ignores")

    // What the page says without showing a request for it.
    const as = (person, tenant) => ({
      sends: `${person}.txt`,
      headers: tenant ? { "Def9-Tenant": tenant } : {},
    })
    const notes = api + "notes"
    const invites = api + "organizations/current/invites"
    const accept = api + "organizations/invites/accept"
    const invite = { roleId: "ROLE_ID" }
    const used = { token: "INVITE_TOKEN" }
    for (const [request, status, answer] of [
      [{ ...as("you"), url: notes }, 400, "TENANT_REQUIRED"],
      [{ ...as("ben", "ORG_ID"), url: invites, body: invite }, 403],
      [{ ...as("cleo"), url: accept, body: used }, 400, "INVALID_INVITE"],
      [{ ...as("cleo", "org_none"), url: notes }, 404, "TENANT_NOT_FOUND"],
      [{ ...as("cleo", "NORTHWIND_ID"), url: notes }, 200, []],
      // Running the app doesn't open the organizations in it.
      [{ ...as("you", "NORTHWIND_ID"), url: notes }, 404, "TENANT_NOT_FOUND"],
    ])
      assert.deepEqual(await send(request, status), answer ?? "FORBIDDEN")
    const written = { body: "Ben was here" }
    await send({ ...as("ben", "ORG_ID"), url: notes, body: written }, 201)
  } finally {
    await app.close()
  }
}
