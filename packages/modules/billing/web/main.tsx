import { createRoot } from "react-dom/client"
import { createClient, Def9Error } from "@def9/client"
import { contract } from "../src/contract.ts"
import { settingsSchema } from "../src/pages.ts"
import {
  billingReturnUrl,
  intentStorageName,
  readIntent,
  outcome,
  returnTenant,
  resultOf,
  type Snapshot,
} from "../src/client/return.ts"
import { Screen, type State } from "./screen.tsx"
import "./style.css"

const element = document.getElementById("root")!
const root = createRoot(element)
const config = settingsSchema.parse(
  JSON.parse(decodeURIComponent(element.dataset.settings!))
)
if (!config) throw new Error("Billing pages disabled")
const settings = config
if (settings.appearance.branding?.favicon) {
  const link = document.createElement("link")
  link.rel = "icon"
  link.href = settings.appearance.branding.favicon
  document.head.append(link)
}
const path = location.pathname.replace(/\/$/, "")
const script = path === "/billing/test-return"
const hint = path === "/billing/return" ? outcome(location.search) : undefined
const ids = new URLSearchParams(location.search).getAll("checkout_id")
const checkoutId =
  hint === "subscribed" &&
  ids.length === 1 &&
  /^[A-Za-z0-9_-]{1,255}$/.test(ids[0])
    ? ids[0]
    : undefined
const search = location.search
history.replaceState(null, "", path)
function storedIntent() {
  if (script) return
  try {
    return readIntent(sessionStorage.getItem(intentStorageName))
  } catch {
    return
  }
}
let intent = storedIntent()
const tenant = hint ? returnTenant(search, intent) : undefined
if (intent && tenant !== (intent.organization ? intent.customer : undefined))
  intent = undefined
const api = createClient({
  modules: { billing: contract },
  tenant: tenant ?? undefined,
}).billing
let generation = 0
let running = false
let snapshot: Snapshot | undefined

function render(state: State) {
  const route =
    state === "failed" ||
    state === "pending" ||
    state === "canceled" ||
    state === "error"
      ? state
      : ["trial", "changed", "active", "paid", "complete"].includes(state)
        ? "success"
        : undefined
  if (route) history.replaceState(null, "", "/billing/" + route)
  else if (!script && state !== "checking")
    history.replaceState(null, "", "/billing/return")
  root.render(
    <Screen
      state={state}
      settings={settings}
      account={snapshot}
      retry={() => void check(true)}
      portal={portal}
    />
  )
}
function clear() {
  if (intent) {
    try {
      sessionStorage.removeItem(intentStorageName)
    } catch {
      /* Storage may be disabled. */
    }
  }
  intent = undefined
}
function fail(e: unknown) {
  snapshot = undefined
  if (
    tenant &&
    e instanceof Def9Error &&
    [400, 401, 403, 404].includes(e.status ?? 0)
  ) {
    clear()
    render("neutral")
    return
  }
  if (e instanceof Def9Error && (e.status === 401 || e.status === 403)) {
    snapshot = undefined
    clear()
    render(e.status === 401 ? "signedOut" : "forbidden")
  } else render("error")
}
async function portal() {
  if (running || !snapshot) return
  running = true
  render("checking")
  try {
    const { data } = await api.openPortal({
      page: "payment_method",
      returnTo: billingReturnUrl(snapshot, { action: "updated" }),
    })
    location.assign(data.url)
  } catch (e) {
    running = false
    fail(e)
  }
}
async function check(manual = false) {
  if (running) return
  running = true
  const id = ++generation
  render("checking")
  try {
    const read = async (refresh = false) => {
      const { data } = await (refresh
        ? api.refreshAccount({ checkoutId })
        : api.getAccount({}))
      if (id !== generation) return false
      if (intent && data.customer.id !== intent.customer) clear()
      snapshot = data
      return true
    }
    if (
      tenant === null ||
      (hint === "subscribed" &&
        (tenant || new URLSearchParams(search).has("checkout_id")) &&
        !checkoutId)
    ) {
      render("neutral")
      return
    }
    if (!(await read()) || !snapshot) return
    if (
      tenant &&
      (snapshot.customer.type !== "organization" ||
        snapshot.customer.id !== tenant ||
        !snapshot.canManage)
    ) {
      snapshot = undefined
      clear()
      render("neutral")
      return
    }
    if (
      snapshot.canManage &&
      (manual ||
        hint === "subscribed" ||
        hint === "changed" ||
        hint === "updated")
    ) {
      if (!(await read(true))) return
    }
    let result: State = resultOf(snapshot, hint, intent)
    for (const delay of [2000, 5000, 10000]) {
      if (result !== "pending") break
      await new Promise((resolve) => setTimeout(resolve, delay))
      if (id !== generation || !(await read(!!checkoutId))) return
      result = resultOf(snapshot, hint, intent)
    }
    if (path === "/billing/failed" && snapshot.payment) result = "due"
    if (hint === "updated" && result === "neutral") result = "updated"
    if (result !== "pending") clear()
    render(result)
  } catch (e) {
    if (id === generation) fail(e)
  } finally {
    if (id === generation) running = false
  }
}
if (script) render("terminal")
else {
  if (path === "/billing/error") render("error")
  else if (path === "/billing/canceled") render("canceled")
  else if (path === "/billing/pending") render("pending")
  else if (!hint && path !== "/billing/failed") render("neutral")
  else void check()
  window.addEventListener("pagehide", () => {
    generation++
    running = false
    snapshot = undefined
    render("checking")
  })
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload()
  })
}
