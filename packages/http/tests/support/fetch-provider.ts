import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { Readable } from "node:stream"

import type { FrameworkProvider } from "@def9/core/adapters"
import { createFetchHost, type FetchHost } from "@def9/http"

/** Serves the fetch host with Node's own server, as a framework built on web requests would. */
export function fetchFramework({ proxied = false } = {}): FrameworkProvider {
  return {
    create(context) {
      if (!context) throw new Error("Expected the app's context")
      let host: FetchHost
      const server = createServer(async (incoming, outgoing) => {
        const { method = "GET", url = "/", headers, socket } = incoming
        const forwarded = proxied && headers["x-forwarded-proto"]
        const body = ["GET", "HEAD"].includes(method)
          ? undefined
          : (Readable.toWeb(incoming) as ReadableStream)
        const response = await host(
          new Request(new URL(url, "http://internal.invalid"), {
            method,
            headers: Object.entries(headers).flatMap(([name, value]) =>
              typeof value === "string" ? [[name, value]] : []
            ) as [string, string][],
            body,
            duplex: "half",
          } as RequestInit),
          {
            host: headers.host ?? "",
            secure: forwarded === "https",
            ip: socket.remoteAddress,
          }
        )
        outgoing.writeHead(
          response.status,
          Object.fromEntries(response.headers)
        )
        if (response.body) {
          for await (const chunk of response.body) outgoing.write(chunk)
        }
        outgoing.end()
      })
      return {
        mount(modules) {
          host = createFetchHost(modules, {
            ...context,
            listenHost: proxied ? undefined : "127.0.0.1",
          })
        },
        start: () =>
          new Promise((resolve) =>
            server.listen(0, "127.0.0.1", () =>
              resolve(
                `http://127.0.0.1:${(server.address() as AddressInfo).port}`
              )
            )
          ),
        close: () =>
          new Promise((resolve) => {
            server.close(() => resolve())
            server.closeAllConnections()
          }),
      }
    },
  }
}
