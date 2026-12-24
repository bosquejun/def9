// Uses the docs site's UI previews in Chrome: every example by keyboard at
// phone and desktop widths, the preview's own controls, and the theme builder.
// Build the site first.
import assert from "node:assert/strict"
import { readFileSync, statSync } from "node:fs"
import { createServer } from "node:http"
import { once } from "node:events"
import { extname, join, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { previewNames as names } from "../apps/docs/src/lib/previews.ts"
import { openChrome } from "./chrome.mjs"

const out = fileURLToPath(new URL("../apps/docs/out/", import.meta.url))
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
}
const isFile = (path) => statSync(path, { throwIfNoEntry: false })?.isFile()

const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://localhost")
  const path = join(out, decodeURIComponent(pathname))
  const file = [path, `${path}.html`, join(path, "index.html")].find(isFile)
  if (!file || !file.startsWith(out.replace(/[\\/]$/, "") + sep))
    return response.writeHead(404).end()
  response.setHeader(
    "content-type",
    types[extname(file)] ?? "application/octet-stream"
  )
  response.end(readFileSync(file))
}).listen(0, "127.0.0.1")
await once(server, "listening")
const base = `http://127.0.0.1:${server.address().port}`

assert.ok(names.length >= 15 && new Set(names).size === names.length)

/**
 * Opens a page and waits until React runs its controls. They come with the
 * HTML, so a key pressed any sooner would do nothing.
 */
async function open(page, path, ready) {
  await page.go(path, ready)
  await page.until(`${path} to respond`, () =>
    page.run(() =>
      [...document.querySelectorAll("button, input")].every((control) =>
        Object.keys(control).some((key) => key.startsWith("__reactProps$"))
      )
    )
  )
}

/** Every control has a name and shows on screen when it has focus. */
async function checkPreview(page, name, width) {
  await page.resize(width)
  await open(page, `/preview/${name}`, "main > *")
  const extra = await page.run(
    () => document.documentElement.scrollWidth - innerWidth
  )
  assert.ok(extra <= 0, `${name} is ${extra}px too wide at ${width}px`)
  for (let steps = 0; steps < 30; steps++) {
    await page.press("Tab")
    const focus = await page.focused()
    if (!focus) break
    assert.ok(focus.name, `${name}: a ${focus.role} has no name`)
    assert.ok(focus.inView, `${name}: ${focus.name} is out of view`)
  }
}

const has = (page, text) =>
  page.run((text) => document.body.innerText.includes(text), text)

/** Creates, renames, finds and deletes a record with only the keyboard. */
async function useResources(page) {
  await open(page, "/preview/resources", "main > *")
  await page.tabTo('button "New task"')
  await page.press("Enter")
  await page.tabTo('input "Title"')
  await page.type("Water the plants")
  await page.press("Enter")
  await page.until("the new task", () => has(page, "Water the plants"))
  await open(page, "/preview/resources", "main > *")
  await page.tabTo('button "Review launch copy"')
  await page.press("Enter")
  await page.tabTo('input "Title"')
  await page.retype("Review the launch")
  await page.press("Enter")
  await page.until("the new title", () => has(page, "Review the launch"))
  await open(page, "/preview/resources", "main > *")
  await page.tabTo('input "Find tasks"')
  await page.type("nothing like this")
  await page.until("the empty search", () => has(page, "No matches"))
  await page.retype("launch")
  await page.tabTo('button "Delete"')
  await page.press("Enter")
  await page.lands('button "Cancel"')
  await page.press("Tab")
  await page.press("Enter")
  await page.until("the task to go", () => has(page, "No matches"))
}

/** The preview's controls change the example and leave the docs page alone. */
async function useControls(page) {
  await open(page, "/docs/ui/sheet", "iframe")
  const frame = () =>
    page.run(() => {
      const { contentDocument: doc, clientWidth } =
        document.querySelector("iframe")
      const dark = ({ documentElement }) =>
        documentElement.classList.contains("dark")
      return {
        ready: Boolean(doc?.querySelector("main button")),
        width: clientWidth,
        dark: doc ? dark(doc) : null,
        site: dark(document),
        dialog: Boolean(doc?.querySelector("[role=dialog]")),
        outside: Boolean(document.querySelector("[role=dialog]")),
      }
    })
  await page.run(() => document.querySelector("iframe").scrollIntoView())
  await page.until("the preview to load", async () => (await frame()).ready)
  const { site } = await frame()
  await page.tabTo('button "Phone · 375px"')
  await page.press("Enter")
  await page.until("a phone's width", async () => (await frame()).width === 375)
  await page.tabTo(`button "Switch to ${site ? "light" : "dark"} mode"`)
  await page.press("Enter")
  await page.until("the other theme", async () => (await frame()).dark !== site)
  assert.equal((await frame()).site, site)
  await page.run(() =>
    [
      ...document
        .querySelector("iframe")
        .contentDocument.querySelectorAll("button"),
    ]
      .find(({ textContent }) => textContent === "View details")
      .click()
  )
  await page.until("the sheet to open", async () => (await frame()).dialog)
  assert.equal((await frame()).outside, false, "The sheet left the preview")
}

/** The CSS the theme builder offers gives a site the colors it previewed. */
async function buildTheme(page) {
  await open(page, "/docs/ui/foundations")
  await page.tabTo('input "Button background"')
  await page.type("teal")
  await page.until("a refused color", () => has(page, "six-digit hex color"))
  await page.retype("#0f766e")
  await page.press("Tab")
  await page.type("#ffffff")
  await page.until("the download", () => has(page, "Download theme.css"))
  // The button fades to its new color.
  await page.until("the previewed color", () =>
    page.run(() =>
      [...document.querySelectorAll("button")].some(
        (button) =>
          button.textContent === "Save changes" &&
          getComputedStyle(button).backgroundColor === "rgb(15, 118, 110)"
      )
    )
  )
  const colors = await page.run(() => {
    const link = document.querySelector('a[download="theme.css"]')
    const preview = [...document.querySelectorAll("button")].find(
      ({ textContent }) => textContent === "Save changes"
    )
    const style = document.createElement("style")
    style.textContent = decodeURIComponent(link.href.split(",")[1])
    document.head.append(style)
    const copy = preview.cloneNode(true)
    copy.style.transition = "none"
    document.body.append(copy)
    return [preview, copy].map((button) => {
      const { backgroundColor, color } = getComputedStyle(button)
      return { backgroundColor, color }
    })
  })
  assert.deepEqual(colors[0], {
    backgroundColor: "rgb(15, 118, 110)",
    color: "rgb(255, 255, 255)",
  })
  assert.deepEqual(colors[1], colors[0])
}

/** Loading repeats, the empty drawing settles, and reduced motion skips both. */
async function checkMotion(page) {
  for (const [name, target, pseudo, expected] of [
    ["skeleton", '[data-slot="skeleton"]', "::after", "def9-scan"],
    ["empty-state", ".def9-empty-plane", null, "def9-project"],
  ]) {
    await open(page, "/preview/" + name, target)
    const { name: animation, reduced } = await page.run(
      (target, pseudo) => ({
        name: getComputedStyle(document.querySelector(target), pseudo)
          .animationName,
        reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
      }),
      target,
      pseudo
    )
    assert.equal(animation, reduced ? "none" : expected)
  }
}

/** Runs one list of steps in a browser of its own. */
async function inChrome(steps, reducedMotion = false) {
  const page = await openChrome({ base, reducedMotion })
  try {
    for (const step of steps) await step(page)
    assert.deepEqual(page.errors, [])
  } finally {
    await page.close()
  }
}

try {
  const checks = names.flatMap((name) =>
    [375, 1280].map((width) => (page) => checkPreview(page, name, width))
  )
  const half = checks.length / 2
  const results = await Promise.allSettled([
    inChrome(checks.slice(0, half)),
    inChrome(checks.slice(half)),
    inChrome([checkMotion, useResources, useControls, buildTheme]),
    inChrome([checkMotion], true),
  ])
  const failed = results.flatMap(({ reason }) => reason ?? [])
  if (failed.length) throw new AggregateError(failed)
  console.log(
    `${names.length} UI previews work by keyboard on a phone and a desktop, and keep their theme, width and dialogs to themselves.`
  )
} finally {
  server.close()
  server.closeAllConnections()
}
