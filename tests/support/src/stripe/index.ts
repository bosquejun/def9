import { createHmac } from "node:crypto"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { buffer } from "node:stream/consumers"

import { parseParams, seconds, type FakeEvent } from "./objects.ts"
import { pages } from "./pages.ts"
import { routes, StripeRefusal } from "./routes.ts"
import { createStore } from "./store.ts"

export type { FakeEvent } from "./objects.ts"
export { StripeRefusal } from "./routes.ts"

// Put together here, so that no scanner takes them for real ones.
const keyFor = (live: boolean) =>
  ["sk", live ? "live" : "test", "standin"].join("_")
export const stripeWebhookSecret = ["whsec", "standin"].join("_")

/** Signs a payload the way Stripe does. */
export function signStripe(
  payload: string,
  { secret = stripeWebhookSecret, at = seconds() } = {}
) {
  const signature = createHmac("sha256", secret)
    .update(`${at}.${payload}`)
    .digest("hex")
  return `t=${at},v1=${signature}`
}

/**
 * A stand-in for Stripe's API, so tests neither need an account nor reach the
 * network. It keeps to what Stripe documents, and `store` does what people do
 * on Stripe's own pages. With `live` it takes a key for live payments, which
 * are as made up as the test ones.
 */
export async function startStripe({ live = false } = {}) {
  let origin = ""
  const key = keyFor(live)
  const store = createStore(() => origin, live)
  /** Every request the app made. `once` is its idempotency key. */
  const requests: { method: string; path: string; once: string | undefined }[] =
    []
  const answered = new Map<string, { asked: string; answer: string }>()
  const faults = {
    /** How many of the next requests fail, as when Stripe is down. */
    failures: 0,
    /** Runs before each answer, to change something or to refuse the request. */
    before: undefined as
      ((method: string, path: string) => Promise<void> | void) | undefined,
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost")
    const method = request.method ?? "GET"
    const body = (await buffer(request)).toString("utf8")
    const send = (status: number, answer: string, headers = {}) =>
      response
        .writeHead(status, { "content-type": "application/json", ...headers })
        .end(answer)

    if (!url.pathname.startsWith("/v1/")) {
      const page = pages(store, method, url.pathname)
      if (page.location) {
        response.writeHead(303, { location: page.location }).end()
        return
      }
      send(page.status, page.html, { "content-type": "text/html" })
      return
    }

    const header = request.headers["idempotency-key"]
    const once = typeof header === "string" ? header : undefined
    requests.push({ method, path: url.pathname, once })
    try {
      if (request.headers.authorization !== `Bearer ${key}`) {
        throw new StripeRefusal(401, {
          type: "invalid_request_error",
          message: `Invalid API Key provided: ${request.headers.authorization}`,
        })
      }
      if (faults.failures > 0) {
        faults.failures -= 1
        throw new StripeRefusal(500, {
          type: "api_error",
          message: "An unknown error occurred",
        })
      }
      await faults.before?.(method, url.pathname)
      const asked = `${method} ${url.pathname} ${body}`
      const earlier = once && answered.get(once)
      if (earlier && earlier.asked !== asked) {
        throw new StripeRefusal(400, {
          type: "idempotency_error",
          message: "Keys for idempotent requests can only be used once",
        })
      }
      if (earlier) {
        send(200, earlier.answer, { "idempotent-replayed": "true" })
        return
      }
      for (const [verb, path, answer] of routes) {
        const match = verb === method && path.exec(url.pathname)
        if (!match) continue
        const params = parseParams(method === "POST" ? body : url.search)
        const result = answer(store, { params, id: match[1] ?? "", origin })
        const json = JSON.stringify(result)
        if (once) answered.set(once, { asked, answer: json })
        send(200, json)
        return
      }
      throw new StripeRefusal(404, {
        type: "invalid_request_error",
        message: `Unrecognized request URL (${method}: ${url.pathname})`,
      })
    } catch (error) {
      if (!(error instanceof StripeRefusal)) {
        console.error(error)
        send(500, JSON.stringify({ error: { type: "api_error" } }))
        return
      }
      // Stripe asks for no retry of what it would refuse again.
      const retry =
        error.status >= 500 ? {} : { "stripe-should-retry": "false" }
      send(error.status, JSON.stringify({ error: error.error }), retry)
    }
  })
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve())
  )
  const { port } = server.address() as AddressInfo
  origin = `http://127.0.0.1:${port}`

  return {
    url: origin,
    key,
    store,
    requests,
    faults,

    /** An event as Stripe would send it. */
    deliver(event: FakeEvent) {
      const body = JSON.stringify(event)
      return { body, signature: signStripe(body) }
    },

    async close() {
      server.closeAllConnections()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}
export type FakeStripe = Awaited<ReturnType<typeof startStripe>>
