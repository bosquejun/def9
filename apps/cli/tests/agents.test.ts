import assert from "node:assert/strict"
import { mkdir, writeFile } from "node:fs/promises"
import { dirname } from "node:path"
import { test } from "node:test"

import { setUp } from "./support/project.ts"

const block = /<!-- def9:start\b.*?-->.*?<!-- def9:end -->/s
const blocks = (text: string) => text.split("<!-- def9:start").length - 1
const esm = { name: "app", type: "module" }

type App = Awaited<ReturnType<typeof setUp>>

async function write(app: App, file: string, text: string) {
  await mkdir(dirname(app.path(file)), { recursive: true })
  await writeFile(app.path(file), text)
}

/** Puts a CLI in the app whose block has this text, as an install would. */
async function installCli(app: App, text: string) {
  const root = "node_modules/@def9/cli"
  await write(app, `${root}/package.json`, `{ "version": "9.0.0" }`)
  await write(
    app,
    `${root}/templates/agents.md`,
    `<!-- def9:start -->\n${text}\n<!-- def9:end -->\n`
  )
}

test("create points agents at the installed docs and names the commands", async (t) => {
  const app = await setUp(t, esm)
  const { stdout } = await app.run({}, ["create", "board"])
  assert.match(stdout, /Created AGENTS\.md/)
  const text = await app.read("board/AGENTS.md")
  assert.match(text, /`node_modules\/@def9\/core\/docs\/llms\.txt`/)
  assert.match(text, /`npx def9 check`/)
  assert.doesNotMatch(text, /\{\{/)
  // AGENTS.md is enough for Claude Code when there is no CLAUDE.md.
  await assert.rejects(app.read("board/CLAUDE.md"), { code: "ENOENT" })
})

test("the path and commands fit a workspace and its package manager", async (t) => {
  const app = await setUp(t, esm)
  await write(app, "pnpm-lock.yaml", "")
  await write(app, "node_modules/@def9/core/package.json", "{}")
  await app.run({}, ["create", "api"])
  const text = await app.read("api/AGENTS.md")
  assert.match(text, /`\.\.\/node_modules\/@def9\/core\/docs\/llms\.txt`/)
  assert.match(text, /`pnpm def9 check`/)
})

test("init adds to existing files once and keeps what they say", async (t) => {
  const app = await setUp(t, esm)
  const mine = "# House rules\n\nUse $& and tabs."
  await write(app, "AGENTS.md", mine)
  await write(app, "CLAUDE.md", "Mine\r\nToo\r\n")
  await app.run()
  const [agents, claude] = [
    await app.read("AGENTS.md"),
    await app.read("CLAUDE.md"),
  ]
  assert.ok(agents.startsWith(`${mine}\n\n<!-- def9:start`))
  // Claude Code doesn't read AGENTS.md next to a CLAUDE.md.
  assert.ok(claude.startsWith("Mine\r\nToo\r\n\r\n<!-- def9:start"))
  assert.doesNotMatch(claude, /[^\r]\n/)

  await writeFile(app.path("AGENTS.md"), `${agents}\nMore of mine.\n`)
  await app.run()
  assert.equal(await app.read("AGENTS.md"), `${agents}\nMore of mine.\n`)
  assert.equal(await app.read("CLAUDE.md"), claude)
  assert.equal(blocks(agents), 1)
})

test("init leaves a CLAUDE.md that imports AGENTS.md alone", async (t) => {
  for (const [file, line] of [
    ["CLAUDE.md", "@AGENTS.md\n"],
    [".claude/CLAUDE.md", "See @../AGENTS.md\n"],
  ]) {
    const app = await setUp(t, esm)
    await write(app, file, line)
    await app.run()
    assert.equal(await app.read(file), line)
    assert.equal(blocks(await app.read("AGENTS.md")), 1)
  }
})

test("init leaves a block without its end alone", async (t) => {
  const app = await setUp(t, esm)
  const text = "<!-- def9:start -->\nMine\n"
  await write(app, "AGENTS.md", text)
  const { stdout, stderr } = await app.run()
  assert.match(stdout + stderr, /without its end/)
  assert.equal(await app.read("AGENTS.md"), text)
})

test("upgrade writes the new version's block and nothing around it", async (t) => {
  const app = await setUp(t, esm)
  await write(app, "AGENTS.md", "Before\n")
  await app.run()
  const old = await app.read("AGENTS.md")
  await writeFile(app.path("AGENTS.md"), `${old}After\n`)

  await installCli(app, "Read {{docs}} and run {{def9}} check. $&")
  const upgrade = () => app.run({ RELEASE: "9.0.0" }, ["upgrade"])
  await upgrade()
  const expected = old.replace(
    block,
    () =>
      "<!-- def9:start -->\nRead node_modules/@def9/core/docs and run npx def9 check. $&\n<!-- def9:end -->"
  )
  assert.equal(await app.read("AGENTS.md"), `${expected}After\n`)

  // An app that is already current gets it too.
  await installCli(app, "Newer")
  assert.match((await upgrade()).stdout, /already at 9\.0\.0/)
  assert.match(await app.read("AGENTS.md"), /-->\nNewer\n<!--/)
})

test("upgrade doesn't bring back a block someone removed", async (t) => {
  const app = await setUp(t, esm)
  await app.run()
  await writeFile(app.path("AGENTS.md"), "Mine\n")
  await write(app, "CLAUDE.md", "Mine too\n")
  await app.run({ RELEASE: "9.0.0" }, ["upgrade"])
  assert.equal(await app.read("AGENTS.md"), "Mine\n")
  assert.equal(await app.read("CLAUDE.md"), "Mine too\n")
})
