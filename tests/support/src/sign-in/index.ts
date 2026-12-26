import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { buffer } from "node:stream/consumers"

import { pages } from "./pages.ts"
import { routes } from "./routes.ts"
import { createStore, type FakeAccount, type ProviderId } from "./store.ts"

export type { FakeAccount, ProviderId } from "./store.ts"

/**
 * A stand-in for Google's and GitHub's sign-in, so tests neither need an app
 * registered there nor reach the network. It keeps to what both document, and
 * has a plain page to pick an account on in a browser.
 */
export async function startSignInProviders({ port = 0 } = {}) {
  const store = createStore()
  /** Every request the app itself made. */
  const requests: {
    method: string
    path: string
    body: string
    authorization?: string
  }[] = []
  const faults = {
    /** How many of the next requests fail, as when the provider is down. */
    failures: 0,
    /** Takes the place of an answer, by path. */
    answers: {} as Record<string, { status: number; body: unknown }>,
    /** Runs once before the next answer, while the app waits for it. */
    meanwhile: undefined as (() => Promise<unknown>) | undefined,
  }

  const server = createServer(async (request, response) => {
    const method = request.method ?? "GET"
    const url = new URL(request.url ?? "/", `http://${request.headers.host}`)
    const body = (await buffer(request)).toString("utf8")
    const page = pages(store, method, url)
    if (page) {
      const headers = page.location ? { location: page.location } : undefined
      response
        .writeHead(page.status, { "content-type": "text/html", ...headers })
        .end(page.html)
      return
    }
    const { authorization } = request.headers
    requests.push({ method, path: url.pathname, body, authorization })
    const { meanwhile } = faults
    faults.meanwhile = undefined
    await meanwhile?.()
    const send = (status: number, answer: unknown) =>
      response
        .writeHead(status, { "content-type": "application/json" })
        .end(JSON.stringify(answer))
    if (faults.failures > 0) {
      faults.failures -= 1
      send(503, { message: "Unavailable" })
      return
    }
    const answer = faults.answers[url.pathname]
    if (answer) {
      send(answer.status, answer.body)
      return
    }
    const route = routes[`${method} ${url.pathname}`]
    if (!route) {
      send(404, { message: "Not Found" })
      return
    }
    const result = route(store, {
      params: new URLSearchParams(body),
      headers: request.headers,
    })
    send(result.status, result.body)
  })
  await new Promise<void>((resolve) =>
    server.listen(port, "127.0.0.1", () => resolve())
  )
  const { port: opened } = server.address() as AddressInfo
  const url = `http://127.0.0.1:${opened}`

  /** What the person brings back from the provider's page. */
  function broughtBack(address: string) {
    const { searchParams } = new URL(address)
    return {
      state: searchParams.get("state") ?? "",
      code: searchParams.get("code") ?? "",
    }
  }

  return {
    url,
    requests,
    faults,
    /** What google() or github() takes to use the stand-in. */
    options: (provider: ProviderId) => ({ ...store.clients[provider], url }),
    returnAddresses: store.returnAddresses,
    addAccount: store.addAccount,

    /** Signs in at the provider with an account, and returns what comes back. */
    agree(provider: ProviderId, address: string, account: FakeAccount) {
      return broughtBack(store.agree(provider, address, account))
    },
    decline: store.decline,

    async close() {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}
