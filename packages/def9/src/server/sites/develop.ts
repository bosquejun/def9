import { once } from "node:events"
import {
  createServer,
  request as sendRequest,
  type IncomingMessage,
  type ServerResponse,
} from "node:http"

import { findSite, type Site } from "../../app/site.ts"

type LocatedSite = {
  site: Site
  path: string
  root: string
  workDir: string
}

/** Passes a request on to the app, so its cookies and origin still match. */
function forward(
  apiUrl: string,
  request: IncomingMessage,
  response: ServerResponse
) {
  const { hostname, port } = new URL(apiUrl)
  const upstream = sendRequest(
    {
      hostname: hostname.replace(/^\[|\]$/g, ""),
      port,
      path: request.url,
      method: request.method,
      headers: request.headers,
    },
    (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers)
      answer.pipe(response)
      answer.once("error", () => response.destroy())
    }
  )
  upstream.once("error", () => {
    if (response.headersSent) return void response.destroy()
    response
      .writeHead(502, { "content-type": "text/plain" })
      .end("The app isn't answering. It may be starting again.")
  })
  response.once("close", () => upstream.destroy())
  request.pipe(upstream)
}

/**
 * Serves all sites at one address, as a built app does, so links and cookies
 * work between them. Whatever isn't a site's goes to the app.
 */
export async function serveSites(
  sites: readonly LocatedSite[],
  {
    port,
    apiUrl,
    reserved,
  }: { port: number; apiUrl: string; reserved: readonly string[] }
) {
  const server = createServer()
  const running = await Promise.all(
    sites.map(async ({ site, path, root, workDir }) => ({
      path,
      ...(await site.develop({ path, root, workDir, server })),
    }))
  )
  server.on("request", (request, response) => {
    const [path] = (request.url ?? "/").split("?")
    const site = findSite(running, path, reserved)
    if (site) site.handle(request, response)
    else forward(apiUrl, request, response)
  })
  server.listen(port, "localhost")
  await once(server, "listening")
  return {
    urls: sites.map(({ path }) => `http://localhost:${port}${path}`),
    async close() {
      await Promise.all(running.map((site) => site.close()))
      server.close()
      server.closeAllConnections()
    },
  }
}
