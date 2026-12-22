// Uses the sample's admin with only a keyboard, then with reduced motion.
// Focus must always land somewhere useful, never on nothing.
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

import { openChrome } from "./chrome.mjs"

const root = mkdtempSync(join(tmpdir(), "def9-keyboard-"))
const token = randomUUID()
const admin = { email: "admin@example.test", password: randomUUID() }
const settings = "/admin/settings/auth"

const server = spawn(process.execPath, ["dist/server.js"], {
  cwd: new URL("../apps/sample/", import.meta.url),
  env: {
    PATH: process.env.PATH,
    DEF9_SQLITE_PATH: join(root, "app.sqlite"),
    DEF9_PORT: "0",
    DEF9_HOST: "127.0.0.1",
    DEF9_AUTH_SETUP_TOKEN: token,
    DEF9_SECURE_COOKIES: "false",
  },
})
let log = ""
for (const stream of [server.stdout, server.stderr])
  stream.on("data", (chunk) => {
    log += chunk
  })

async function address() {
  for (let tries = 0; tries < 400 && server.exitCode === null; tries++) {
    const [, base] = /listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(log) ?? []
    if (base) return base
    await delay(50)
  }
  throw new Error(log.replaceAll(token, "<redacted>"))
}

let cookie = ""
async function call(base, path, body) {
  const response = await fetch(`${base}/api/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: { cookie, ...(body && { "content-type": "application/json" }) },
    body: JSON.stringify(body),
  })
  const { data, error } = await response.json()
  assert.equal(error, null)
  cookie ||= response.headers.getSetCookie()[0]?.split(";")[0] ?? ""
  return data
}

async function signIn(page) {
  await page.go("/admin")
  await page.lands('input "Email"')
  await page.type(admin.email)
  await page.press("Tab")
  await page.type(admin.password)
  await page.press("Enter")
  await page.until("the admin to open", () =>
    page.run(() => Boolean(document.getElementById("content")))
  )
}

/** Opens a dialog from the focused button and confirms with its last one. */
async function confirm(page, label) {
  await page.press("Enter")
  await page.lands('button "Cancel"')
  await page.press("Tab")
  await page.lands(`button "${label}"`)
  await page.press("Enter")
}

const tasks = {
  async "move between pages"(page) {
    await page.go("/admin")
    await page.tabTo('a "Settings"')
    await page.press("Enter")
    await page.lands('h1 "Appearance"')
    await page.press("Tab")
    await page.lands("input")
    await page.go(`${settings}/roles`)
    await page.tabTo('a "Skip to content"')
    await page.press("Enter")
    await page.press("Tab")
    await page.lands('a "New role"')
  },
  async "collapse and open the sidebar"(page) {
    await page.go("/admin")
    await page.tabTo('button "Close sidebar"')
    await page.press("Enter")
    await page.lands('button "Open sidebar"')
    await page.press("Enter")
    await page.lands('button "Close sidebar"')
  },
  async "create and revoke an API key"(page) {
    await page.go(`${settings}/api-keys`)
    await page.tabTo('button "New API key"')
    await page.press("Enter")
    await page.lands('input "Key name"')
    await page.type("Zebra")
    await page.press("Enter")
    await page.lands('h2 "Save your key now"')
    await page.tabTo('button "Done"')
    await page.press("Enter")
    await page.lands('h1 "API keys"')
    await page.tabTo('button "Revoke Zebra"')
    await confirm(page, "Revoke key")
    // The next row's button, not the top of the page.
    await page.lands('button "Revoke Deploys"')
  },
  async "change a role's permissions"(page, { role }) {
    await page.go(`${settings}/roles`)
    await page.tabTo('a "Support"')
    await page.press("Enter")
    await page.lands('h1 "Support"')
    assert.ok(await page.run((id) => location.href.endsWith(id), role.id))
    await page.tabTo('checkbox "Open the admin')
    for (const [button, count] of [
      ["Discard", "0"],
      ["Save permissions", "1"],
    ]) {
      await page.press("Space")
      await page.tabTo(`button "${button}"`)
      await page.press("Enter")
      // The bar closes, and focus returns to the last permission before it.
      await page.lands('checkbox "')
      await page.until(`${count} permissions`, () =>
        page.run(
          (count) =>
            document
              .querySelector("[role=tab]")
              ?.textContent.endsWith(`Permissions${count}`),
          count
        )
      )
      assert.ok((await page.focused()).inView)
      if (count === "1") break
      await page.press("Tab")
      await page.tabTo('checkbox "Open the admin')
    }
  },
  async "create a role in steps"(page) {
    await page.go(`${settings}/roles/new`)
    await page.lands('input "Name"')
    await page.press("Enter")
    await page.until("the missing name to be announced", () =>
      page.run(() =>
        [...document.querySelectorAll("[role=alert]")].some(
          ({ textContent }) => textContent === "Give the role a name."
        )
      )
    )
    await page.type("Editor")
    await page.press("Enter")
    await page.lands('group "Permissions"')
    await page.tabTo('button "Continue"')
    await page.press("Enter")
    await page.lands('group "People"')
    await page.tabTo('button "Create role"')
    await page.press("Enter")
    await page.lands('h1 "Editor"')
  },
  async "keep focus on a button that fails"(page) {
    await page.go("/admin/organizations/join")
    assert.match(await page.run(() => document.title), /^Join/)
    await page.tabTo('input "Invite code"')
    await page.type("unknown")
    await page.press("Tab")
    await page.press("Enter")
    await page.until("the error", () =>
      page.run(() => /unknown, used/.test(document.body.textContent))
    )
    await page.lands('button "Join"')
  },
}

/** Every control on a page has a name, and shows when it has focus. */
async function checkControls(page, path) {
  await page.go(path)
  for (let steps = 0; steps < 60; steps++) {
    await page.press("Tab")
    const focus = await page.focused()
    if (!focus) return
    assert.ok(focus.name, `${path}: a ${focus.role} has no name`)
    assert.ok(focus.inView, `${path}: ${focus.name} is out of view`)
  }
}

/** With reduced motion, nothing may loop: a 1ms loop flashes. */
async function checkReducedMotion(base) {
  const page = await openChrome({ base, reducedMotion: true })
  try {
    await signIn(page)
    const running = await page.run(() => {
      const skeleton = document.createElement("div")
      skeleton.className = "animate-pulse"
      document.body.append(skeleton)
      return document.getAnimations().map(({ animationName, effect }) => ({
        name: animationName,
        ...effect.getComputedTiming(),
      }))
    })
    assert.ok(running.some(({ name }) => name === "pulse"))
    for (const { name, duration, iterations } of running)
      assert.ok(duration <= 1 && iterations === 1, `${name} still moves`)
  } finally {
    await page.close()
  }
}

let page
try {
  const base = await address()
  page = await openChrome({ base })

  // The first admin is made with the keyboard too.
  await page.go("/admin")
  await page.lands('input "Email"')
  await page.type(admin.email)
  await page.press("Tab")
  await page.type(admin.password)
  await page.press("Tab")
  await page.press("Enter")
  await page.until("the setup button", () =>
    page.run(() => /Create the first admin/.test(document.body.textContent))
  )
  await page.lands('button "Sign in"')
  await page.press("Tab")
  await page.press("Enter")
  await page.lands('input "Setup token"')
  for (const value of [token, admin.email, admin.password]) {
    await page.type(value)
    if (value !== admin.password) await page.press("Tab")
  }
  await page.press("Enter")
  await page.until("the admin to open", () =>
    page.run(() => Boolean(document.getElementById("content")))
  )

  await call(base, "auth/sign-in", admin)
  const role = await call(base, "auth/roles", { name: "Support" })
  for (const name of ["Backups", "Deploys"])
    await call(base, "auth/api-keys", { name, roleIds: [] })

  for (const [name, task] of Object.entries(tasks)) {
    try {
      await task(page, { role })
    } catch (error) {
      throw new Error(`Couldn't ${name} by keyboard`, { cause: error })
    }
  }
  for (const path of ["sessions", "users", `roles/${role.id}`])
    await checkControls(page, `${settings}/${path}`)
  assert.deepEqual(page.errors, [])
  await checkReducedMotion(base)
  console.log(
    `The admin works by keyboard: first setup, ${Object.keys(tasks).join(", ")}. Reduced motion stops every loop.`
  )
} finally {
  await page?.close()
  const closed = once(server, "close")
  server.kill()
  await closed
  rmSync(root, { recursive: true, force: true })
}
