// Uses the sample's admin with only a keyboard, then with reduced motion.
// Focus must always land somewhere useful, never on nothing.
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { apiClient, signIn, startServer } from "./app-server.mjs"
import { openChrome } from "./chrome.mjs"
import { press, says } from "./page-checks.mjs"

const root = mkdtempSync(join(tmpdir(), "def9-keyboard-"))
const token = randomUUID()
const admin = { email: "admin@example.test", password: randomUUID() }
const settings = "/admin/settings/auth"

async function openAdmin(page) {
  await signIn(page, admin)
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
    await page.lands('radio "Dark"')
    for (const theme of ["Light", "System", "Dark"]) {
      await page.press("ArrowRight")
      await page.lands(`radio "${theme}"`)
    }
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

/** Picks a wide picture as the logo. The file dialog isn't part of the page. */
async function pickLogo(page) {
  await page.run(async () => {
    const canvas = new OffscreenCanvas(1200, 400)
    canvas.getContext("2d").fillRect(0, 0, 1200, 400)
    const picked = new DataTransfer()
    picked.items.add(new File([await canvas.convertToBlob()], "logo.png"))
    const input = document.querySelector("input[type=file]")
    input.files = picked.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  // The app's own security policy could keep the page from reading it.
  await page.until("the logo, as a square", () =>
    page.run(() => {
      const { src, naturalWidth, naturalHeight } =
        document.querySelector("form img")
      return src.startsWith("data:") && naturalWidth === naturalHeight
    })
  )
}

/** The page is this organization's own, and nothing on it names the app. */
async function checkBrand(page, name) {
  await page.until(`${name}'s name in the browser tab and its logo`, () =>
    page.run(
      (name) =>
        document.title.endsWith(name) &&
        document.querySelector('img[src^="data:"]')?.naturalWidth > 0 &&
        !document.querySelector(".def9-loader-art"),
      name
    )
  )
  const { icon, app } = await page.run(() => ({
    icon: document.querySelector('link[rel="icon"]').href,
    app: [
      ...document.querySelectorAll(
        'img:not([src^="data:"]), .def9-module-illustration'
      ),
    ]
      .map((element) => element.outerHTML.slice(0, 200))
      .concat(document.body.innerText.match(/Def9/gi) ?? []),
  }))
  assert.match(icon, /^data:image/, "The browser tab has the app's icon")
  assert.deepEqual(app, [], `A page of ${name} shows the app's brand`)
}

/**
 * Staff create an organization for someone else, who has no account yet and
 * becomes its owner with the link that staff send them.
 */
async function handOver(page, base) {
  await page.go("/admin/organizations/new")
  await page.lands('input "Name"')
  await page.type("Harbor Coffee")
  await pickLogo(page)
  await page.tabTo('radio "Me"')
  await page.press("ArrowRight")
  await page.lands('radio "Someone else"')
  await press(page, 'button "Create organization"')
  await page.lands('h1 "Harbor Coffee is ready"')
  const link = await page.run(
    () => /http\S+\?invite=[\w-]+/.exec(document.body.innerText)?.[0]
  )
  assert.ok(link, "The owner's link doesn't show")

  const owner = await openChrome({ base })
  try {
    const { pathname, search } = new URL(link)
    await owner.go(pathname + search)
    await owner.lands('input "Email"')
    await says(owner, "Sign in to join Harbor Coffee")
    await says(owner, "invited as its owner")
    await checkBrand(owner, "Harbor Coffee")
    await press(owner, 'button "Create an account"')
    await owner.lands('input "Name"')
    for (const value of ["Maya Chen", "maya@example.test"]) {
      await owner.type(value)
      await owner.press("Tab")
    }
    await owner.type(randomUUID())
    await owner.press("Enter")
    await owner.lands('h1 "Join Harbor Coffee"')
    await checkBrand(owner, "Harbor Coffee")
    await press(owner, 'button "Join"')
    await owner.until("the organization to open", () =>
      owner.run(() => location.pathname === "/admin/o/harbor-coffee/")
    )
    // Its settings are open to them, and nothing of the whole app is.
    await owner.go("/admin/o/harbor-coffee/settings/organizations/general")
    await owner.tabTo('button "Change logo"')
    await owner.tabTo('button "Remove organization"')
    await says(owner, "Members")
    await says(owner, "API keys")
    await says(owner, "Roles")
    assert.ok(
      await owner.run(
        () => !/\b(Users|Usage data)\b/.test(document.body.innerText)
      ),
      "An owner sees the settings of the whole app"
    )
    await owner.go("/admin/o/harbor-coffee/")
    await checkBrand(owner, "Harbor Coffee")
    // They can sign in at its own address, where a new account has no place.
    await owner.run(() => fetch("/api/v1/auth/sign-out", { method: "POST" }))
    await owner.go("/admin/o/harbor-coffee/")
    await owner.lands('input "Email"')
    await says(owner, "Sign in to Harbor Coffee")
    await checkBrand(owner, "Harbor Coffee")
    assert.ok(
      await owner.run(() => !/Create an account/.test(document.body.innerText)),
      "An organization's own page offers a new account"
    )
    assert.deepEqual(owner.errors, [])
  } finally {
    await owner.close()
  }
}

/** The brand follows the open organization, and goes when none is open. */
async function switchOrganizations(page, call) {
  const tab = () =>
    page.run(() => ({
      name: document.title.split(" · ").at(-1),
      icon: document.querySelector('link[rel="icon"]').href,
      loader: !document.documentElement.classList.contains("def9-no-logo"),
    }))
  const choose = async (open, next) => {
    await page.tabTo(`button "Organization: ${open}"`)
    await page.press("Enter")
    await page.until(`${next} in the menu`, async () => {
      if ((await page.focused())?.name.endsWith(next)) return true
      await page.press("ArrowDown")
    })
    await page.press("Enter")
    await page.until(`${next} to open`, () =>
      page.run(
        (next) =>
          document
            .querySelector('button[aria-label^="Organization: "]')
            ?.ariaLabel.endsWith(next),
        next
      )
    )
  }
  await page.go("/admin/")
  const app = await tab()
  assert.ok(app.loader, "The whole app's loader isn't its own")

  // Setting one up for someone else doesn't let the admin in.
  await assert.rejects(
    call("organizations/current", undefined, "GET", {
      tenant: "harbor-coffee",
    }),
    /aren't a member/
  )
  // The first admin belongs to these two, and only the first has a logo.
  const { logo } = await call("organizations/brands/harbor-coffee")
  await call("organizations", { name: "Canal Books", logo })
  await call("organizations", { name: "Rivera Studio" })
  await page.go("/admin/o/canal-books/")
  await checkBrand(page, "Canal Books")
  const books = await tab()
  await choose("Canal Books", "Rivera Studio")
  const studio = await tab()
  assert.equal(studio.name, "Rivera Studio")
  assert.match(studio.icon, /^data:image\/svg/)
  assert.ok(![books.icon, app.icon].includes(studio.icon))
  assert.ok(!studio.loader && !books.loader)
  await choose("Rivera Studio", "Whole app")
  assert.deepEqual(await tab(), app, "An organization's brand stayed behind")
}

/** With reduced motion, nothing may loop: a 1ms loop flashes. */
async function checkReducedMotion(base) {
  const page = await openChrome({ base, reducedMotion: true })
  try {
    await openAdmin(page)
    const running = await page.run(() => {
      // A loop of its own, since nothing on the page may be looping.
      const loop = document.createElement("div")
      loop.style.animation = "def9-scan 2s infinite"
      const skeleton = document.createElement("div")
      skeleton.className = "def9-skeleton"
      document.body.append(loop, skeleton)
      return document.getAnimations().map(({ animationName, effect }) => ({
        name: animationName,
        on: [loop, skeleton].indexOf(effect.target),
        ...effect.getComputedTiming(),
      }))
    })
    assert.ok(running.some(({ on }) => on === 0))
    assert.ok(!running.some(({ on }) => on === 1), "A skeleton still sweeps")
    for (const { name, duration, iterations } of running)
      assert.ok(duration <= 1 && iterations === 1, `${name} still moves`)
  } finally {
    await page.close()
  }
}

const server = await startServer({
  cwd: new URL("../apps/sample/", import.meta.url),
  token,
  env: {
    DEF9_SQLITE_PATH: join(root, "app.sqlite"),
    // Prints usage data and sends none, so the admin asks about it.
    DEF9_TELEMETRY_DISABLED: "false",
    DEF9_TELEMETRY_DEBUG: "1",
    XDG_CONFIG_HOME: root,
  },
})
let page
try {
  const { base } = server
  page = await openChrome({ base })

  // The first admin is made with the keyboard too.
  // Until then, the admin leads to the page for it.
  await page.go("/admin", "h1", "/admin/auth/setup")
  await page.lands('input "Setup token"')
  for (const value of [token, admin.email, admin.password]) {
    await page.type(value)
    if (value !== admin.password) await page.press("Tab")
  }
  await page.press("Enter")
  await page.lands('h1 "Help improve Def9')
  await page.tabTo('switch "Share anonymous usage data')
  for (const shares of ["false", "true"]) {
    await page.press("Space")
    await page.until(`sharing to be ${shares}`, () =>
      page.run(
        (expected) =>
          document.activeElement.getAttribute("aria-checked") === expected,
        shares
      )
    )
  }
  await page.tabTo('button "Continue"')
  await page.press("Enter")
  await page.until("the admin to open", () =>
    page.run(() => Boolean(document.getElementById("content")))
  )

  const call = apiClient(base)
  await call("auth/sign-in", admin)
  const role = await call("auth/roles", { name: "Support" })
  for (const name of ["Backups", "Deploys"])
    await call("auth/api-keys", { name, roleIds: [] })

  for (const [name, task] of Object.entries(tasks)) {
    try {
      await task(page, { role })
    } catch (error) {
      throw new Error(`Couldn't ${name} by keyboard`, { cause: error })
    }
  }
  await handOver(page, base)
  await switchOrganizations(page, call)
  for (const path of ["sessions", "users", `roles/${role.id}`])
    await checkControls(page, `${settings}/${path}`)
  assert.deepEqual(page.errors, [])
  await checkReducedMotion(base)
  console.log(
    `The admin works by keyboard: first setup, choose what to share, ${Object.keys(tasks).join(", ")}, hand an organization to its owner, switch organizations. Reduced motion stops every loop.`
  )
} finally {
  await page?.close()
  await server.close()
  rmSync(root, { recursive: true, force: true })
}
