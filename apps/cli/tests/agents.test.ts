import assert from "node:assert/strict"
import { mkdir, readFile, symlink, writeFile } from "node:fs/promises"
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

test("init adds to an existing AGENTS.md once and keeps what it says", async (t) => {
  const app = await setUp(t, esm)
  await write(app, "AGENTS.md", "# House rules\r\n\r\nUse $& and tabs.")
  await app.run()
  const text = await app.read("AGENTS.md")
  assert.ok(
    text.startsWith(
      "# House rules\r\n\r\nUse $& and tabs.\r\n\r\n<!-- def9:start"
    )
  )
  assert.doesNotMatch(text, /[^\r]\n/)

  const edited = `${text}\r\nMore of mine.\r\n`
  await writeFile(app.path("AGENTS.md"), edited)
  await app.run()
  assert.equal(await app.read("AGENTS.md"), edited)
  assert.equal(blocks(edited), 1)
})

test("init says how a CLAUDE.md can import AGENTS.md, and never edits it", async (t) => {
  for (const [file, line] of [
    ["CLAUDE.md", "@AGENTS.md"],
    [".claude/CLAUDE.md", "@../AGENTS.md"],
  ]) {
    const app = await setUp(t, esm)
    const mine = Buffer.from("\ufeff# Mine \r\nSee AGENTS.md\n\n\n")
    await write(app, file, mine.toString())
    const output = async (args?: string[]) =>
      (await app.run({ RELEASE: "9.0.0" }, args)).stdout
    assert.ok((await output()).includes(`Add the line ${line} to ${file}.`))
    assert.deepEqual(await readFile(app.path(file)), mine)
    await output(["upgrade"])
    assert.deepEqual(await readFile(app.path(file)), mine)
    assert.equal(blocks(await app.read("AGENTS.md")), 1)

    await writeFile(app.path(file), `${line}\n`)
    assert.doesNotMatch(await output(), /CLAUDE\.md/)
    assert.equal(await app.read(file), `${line}\n`)
  }
})

test("init has nothing to add when CLAUDE.md is a link to AGENTS.md", async (t) => {
  const app = await setUp(t, esm)
  await write(app, "AGENTS.md", "Mine\n")
  await symlink("AGENTS.md", app.path("CLAUDE.md"))
  const { stdout, stderr } = await app.run()
  assert.doesNotMatch(stdout + stderr, /CLAUDE\.md/)
  assert.equal(blocks(await app.read("CLAUDE.md")), 1)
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
  await app.run({ RELEASE: "9.0.0" }, ["upgrade"])
  assert.equal(await app.read("AGENTS.md"), "Mine\n")
})
