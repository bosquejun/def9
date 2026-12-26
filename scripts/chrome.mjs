// Drives the Chrome that's installed on this computer with real key presses,
// over its debugging port. It starts with an empty profile of its own.
import { spawn } from "node:child_process"
import { once } from "node:events"
import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

const places = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
]
/** The key codes Chrome wants, and the text a key types. */
const keys = {
  Tab: [9],
  Enter: [13, "\r"],
  Escape: [27],
  Backspace: [8],
  Space: [32, " "],
  ArrowRight: [39],
  ArrowDown: [40],
}

async function endpoint(chrome) {
  let log = ""
  for await (const chunk of chrome.stderr) {
    log += chunk
    const [url] = /ws:\/\/\S+/.exec(log) ?? []
    if (url) return new URL(url)
  }
  throw new Error(`Chrome didn't start: ${log}`)
}

/** Opens a browser with one page. `reducedMotion` is the system preference. */
export async function openChrome({ base, reducedMotion = false }) {
  const path = places.find((place) => place && existsSync(place))
  if (!path) throw new Error("Install Chrome, or set CHROME_PATH to it")
  const profile = mkdtempSync(join(tmpdir(), "def9-chrome-"))
  const chrome = spawn(
    path,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--disable-background-networking",
      "--disable-sync",
      "--use-mock-keychain",
      // CI's containers can't nest Chrome's sandbox. It only opens this app.
      ...(process.env.CI ? ["--no-sandbox"] : []),
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] }
  )
  const { host } = await endpoint(chrome)
  const targets = await (await fetch(`http://${host}/json`)).json()
  const page = targets.find(({ type }) => type === "page")
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await once(socket, "open")

  let count = 0
  const waiting = new Map()
  const errors = []
  socket.addEventListener("message", ({ data }) => {
    const { id, result, error, method, params } = JSON.parse(data)
    if (method === "Runtime.exceptionThrown")
      errors.push(params.exceptionDetails.exception?.description)
    if (!waiting.has(id)) return
    const { resolve, reject } = waiting.get(id)
    waiting.delete(id)
    if (error) reject(new Error(error.message))
    else resolve(result)
  })
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      waiting.set(++count, { resolve, reject })
      socket.send(JSON.stringify({ id: count, method, params }))
    })
  /** Runs a function in the page. It can't use anything from outside itself. */
  async function run(callback, ...args) {
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression: `(${callback})(...${JSON.stringify(args)})`,
      awaitPromise: true,
      returnByValue: true,
    })
    if (exceptionDetails)
      throw new Error(exceptionDetails.exception?.description)
    return result.value
  }

  await send("Page.enable")
  await send("Runtime.enable")
  await send("Emulation.setFocusEmulationEnabled", { enabled: true })
  const resize = (width) =>
    send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    })
  await resize(1280)
  await send("Emulation.setEmulatedMedia", {
    features: [
      {
        name: "prefers-reduced-motion",
        value: reducedMotion ? "reduce" : "no-preference",
      },
    ],
  })

  async function press(key, times = 1) {
    const [windowsVirtualKeyCode, text] = keys[key]
    const event = { key: text === " " ? " " : key, code: key }
    for (let index = 0; index < times; index++) {
      for (const type of [text ? "keyDown" : "rawKeyDown", "keyUp"])
        await send("Input.dispatchKeyEvent", {
          type,
          ...event,
          windowsVirtualKeyCode,
          ...(type === "keyDown" && { text }),
        })
      await delay(30)
    }
  }
  /** What has keyboard focus, or null when nothing does. */
  const focused = () =>
    run(() => {
      const element = document.activeElement
      if (!element || element === document.body) return null
      const text = (nodes) =>
        [...nodes]
          .map((node) => node?.textContent ?? "")
          .join(" ")
          .replace(/\s+/g, " ")
          .trim()
      const ids = element.getAttribute("aria-labelledby")?.split(" ") ?? []
      const box = element.getBoundingClientRect()
      return {
        role: element.getAttribute("role") ?? element.localName,
        name:
          text(ids.map((id) => document.getElementById(id))) ||
          element.getAttribute("aria-label") ||
          text(element.labels ?? []) ||
          text([element]),
        inView: box.bottom > 0 && box.top < innerHeight,
      }
    })
  const describe = (focus) =>
    focus
      ? `${focus.role} "${focus.name.slice(0, 60)}"${focus.inView ? "" : ", out of view"}`
      : "nothing"

  return {
    errors,
    run,
    press,
    focused,
    describe,
    resize,
    type: (text) => send("Input.insertText", { text }),
    /**
     * Opens a page and waits for `ready`, a selector, to match in it. Name the
     * page it leads to in `arrives` when that's another one.
     */
    async go(path, ready = "h1", arrives = path) {
      await send("Page.navigate", { url: base + path })
      await this.until(`${arrives} to have ${ready}`, () =>
        run(
          (path, ready) =>
            location.pathname === path &&
            Boolean(document.querySelector(ready)),
          new URL(arrives, base).pathname,
          ready
        )
      )
    },
    /** Replaces the text of the focused field. */
    async retype(text) {
      await run(() => document.activeElement.select())
      if (text) await this.type(text)
      else await press("Backspace")
    },
    /** Waits for something to become true, for up to 8 seconds. */
    async until(what, check) {
      for (let tries = 0; tries < 160; tries++) {
        // The page can be on its way out while it's asked.
        if (await Promise.resolve(check()).catch(() => false)) return
        await delay(50)
      }
      throw new Error(
        `Waited for ${what}. Focus is on ${describe(await focused())}`
      )
    },
    /** Waits until focus is where `expected` says, such as `button "Add"`. */
    async lands(expected) {
      await this.until(`focus on ${expected}`, async () =>
        describe(await focused()).startsWith(expected)
      )
    },
    /** Presses Tab until focus is there. */
    async tabTo(expected) {
      for (let steps = 0; steps < 90; steps++) {
        await press("Tab")
        if (describe(await focused()).startsWith(expected)) return
      }
      throw new Error(`Tab never reached ${expected}`)
    },
    async close() {
      socket.close()
      const closed = once(chrome, "close")
      chrome.kill()
      await closed
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
    },
  }
}
