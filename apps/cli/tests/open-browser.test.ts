import assert from "node:assert/strict"
import { test } from "node:test"

import { browserCommand, canOpenBrowser } from "../src/open-browser.ts"

const url = "http://localhost:39491/admin/auth/setup#token=abc"

test("opens an address with each system's own command", () => {
  assert.deepEqual(browserCommand(url, "darwin"), ["open", [url]])
  assert.deepEqual(browserCommand(url, "linux"), ["xdg-open", [url]])
  assert.deepEqual(browserCommand(url, "win32"), [
    "rundll32",
    ["url.dll,FileProtocolHandler", url],
  ])
})

test("opens a browser only for someone at this computer", () => {
  assert.equal(canOpenBrowser({}, true, "darwin"), true)
  assert.equal(canOpenBrowser({}, true, "win32"), true)
  assert.equal(canOpenBrowser({}, false, "darwin"), false)
  assert.equal(canOpenBrowser({ CI: "true" }, true, "darwin"), false)
  assert.equal(canOpenBrowser({ SSH_CONNECTION: "1" }, true, "darwin"), false)
  assert.equal(canOpenBrowser({}, true, "linux"), false)
  assert.equal(canOpenBrowser({ DISPLAY: ":0" }, true, "linux"), true)
})
