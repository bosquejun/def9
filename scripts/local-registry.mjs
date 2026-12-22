#!/usr/bin/env node
// Serves this checkout's packages as an npm registry on this computer, so the
// install guide works before anything is published. Other packages come from
// npm. Run `bun run build` first. Pass a version after the port to also serve
// the same packages under it, tagged `next`, so checks can upgrade an app.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"

import { pack, packages } from "./packages.mjs"

const port = Number(process.argv[2] ?? 4873)
const nextVersion = process.argv[3]
const folder = mkdtempSync(join(tmpdir(), "def9-registry-"))
process.on("exit", () => rmSync(folder, { recursive: true, force: true }))
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => process.exit())

// Git for Windows has a tar of its own, which reads C: as another computer.
const tar =
  process.platform === "win32"
    ? join(process.env.SystemRoot, "System32", "tar.exe")
    : "tar"

/** The same archive as another version, which needs that version of the rest. */
function repack(file) {
  const directory = join(folder, "next", basename(file, ".tgz"))
  mkdirSync(directory, { recursive: true })
  execFileSync(tar, ["-xzf", file, "-C", directory])
  const path = join(directory, "package/package.json")
  const manifest = JSON.parse(readFileSync(path, "utf8"))
  manifest.version = nextVersion
  for (const ranges of [manifest.dependencies, manifest.peerDependencies])
    for (const name of Object.keys(ranges ?? {}))
      if (names.has(name)) ranges[name] = `^${nextVersion}`
  writeFileSync(path, JSON.stringify(manifest))
  const archive = `${directory}-next.tgz`
  // macOS adds its own file attributes, which pnpm refuses.
  const args = ["--no-xattrs", "-czf", archive, "-C", directory, "package"]
  execFileSync(tar, args, { env: { ...process.env, COPYFILE_DISABLE: "1" } })
  return archive
}

const names = new Set(packages.map(({ manifest }) => manifest.name))
const files = await Promise.all(packages.map((pkg) => pack(pkg, folder)))
if (nextVersion) files.push(...files.map(repack))
const archives = files.map((file) => {
  const data = readFileSync(file)
  // Bun resolves workspace: and catalog: ranges while packing.
  const manifest = JSON.parse(
    execFileSync(tar, ["-xzOf", file, "package/package.json"])
  )
  const integrity = `sha512-${createHash("sha512").update(data).digest("base64")}`
  return { file: basename(file), data, manifest, integrity }
})

const server = createServer((request, response) => {
  const path = decodeURIComponent(request.url ?? "/").slice(1)
  const archive = archives.find(({ file }) => path === `-/${file}`)
  if (archive) {
    response.setHeader("content-type", "application/octet-stream")
    return response.end(archive.data)
  }
  const found = archives.filter(({ manifest }) => manifest.name === path)
  if (!found.length) {
    const location = new URL(request.url, "https://registry.npmjs.org").href
    return response.writeHead(302, { location }).end()
  }
  const versions = Object.fromEntries(
    found.map(({ file, manifest, integrity }) => {
      const tarball = `http://${request.headers.host}/-/${file}`
      return [manifest.version, { ...manifest, dist: { tarball, integrity } }]
    })
  )
  const tags = { latest: found[0].manifest.version }
  if (nextVersion) tags.next = nextVersion
  response.setHeader("content-type", "application/json")
  response.end(JSON.stringify({ name: path, "dist-tags": tags, versions }))
})

server.listen(port, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${server.address().port}/`
  console.log(`Serving ${names.size} Def9 packages at ${url}

In another terminal, use this registry and a fresh npm cache:

  export npm_config_registry=${url} npm_config_cache=$(mktemp -d)

Then follow the install guide. Press Ctrl+C here to stop.`)
})
