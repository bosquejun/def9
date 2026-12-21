#!/usr/bin/env node
// Serves this checkout's packages as an npm registry on this computer, so the
// install guide works before anything is published. Other packages come from
// npm. Run `bun run build` first.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"

import { pack, packages } from "./packages.mjs"

const port = Number(process.argv[2] ?? 4873)
const folder = mkdtempSync(join(tmpdir(), "def9-registry-"))
process.on("exit", () => rmSync(folder, { recursive: true, force: true }))
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => process.exit())

const files = await Promise.all(packages.map((pkg) => pack(pkg, folder)))
const archives = new Map(
  files.map((file) => {
    const data = readFileSync(file)
    // Bun resolves workspace: and catalog: ranges while packing.
    const manifest = JSON.parse(
      execFileSync("tar", ["-xzOf", file, "package/package.json"])
    )
    const integrity = `sha512-${createHash("sha512").update(data).digest("base64")}`
    return [manifest.name, { file: basename(file), data, manifest, integrity }]
  })
)

const server = createServer((request, response) => {
  const path = decodeURIComponent(request.url ?? "/").slice(1)
  const archive = [...archives.values()].find(
    ({ file }) => path === `-/${file}`
  )
  if (archive) {
    response.setHeader("content-type", "application/octet-stream")
    return response.end(archive.data)
  }
  const found = archives.get(path)
  if (!found) {
    const location = new URL(request.url, "https://registry.npmjs.org").href
    return response.writeHead(302, { location }).end()
  }
  const { file, manifest, integrity } = found
  const { version } = manifest
  const tarball = `http://${request.headers.host}/-/${file}`
  response.setHeader("content-type", "application/json")
  response.end(
    JSON.stringify({
      name: manifest.name,
      "dist-tags": { latest: version },
      versions: { [version]: { ...manifest, dist: { tarball, integrity } } },
    })
  )
})

server.listen(port, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${server.address().port}/`
  console.log(`Serving ${archives.size} Def9 packages at ${url}

In another terminal, use this registry and a fresh npm cache:

  export npm_config_registry=${url} npm_config_cache=$(mktemp -d)

Then follow the install guide. Press Ctrl+C here to stop.`)
})
