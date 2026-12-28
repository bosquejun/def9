#!/usr/bin/env node
// Rehearses the deploy and backup guides with the packages on npm: a
// production build, migrations, HTTPS in front, a backup of the running app, a
// restore, a clean stop and a crash. Pass a version or tag to try another one.
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import http from "node:http"
import https from "node:https"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

import { writeWaitlist } from "./check-waitlist.mjs"
import { pageFiles } from "./docs-pages.mjs"

const version = process.argv[2] ?? "latest"
const host = "app.example.com"
const root = realpathSync(mkdtempSync(join(tmpdir(), "def9-deploy-")))
const app = join(root, "my-app")
const live = join(root, "data", "app.sqlite")
const saved = join(root, "backups", "app.sqlite")
const restored = join(root, "data", "restored.sqlite")
const setup = randomUUID()
const pepper = randomUUID()
const owner = { email: "owner@example.com", password: randomUUID() }
const guest = { email: "guest@example.com", password: randomUUID() }

// Only what a server would have, so nothing leaks in from this checkout.
const env = {
  PATH: process.env.PATH,
  HOME: root,
  npm_config_cache: fileURLToPath(
    new URL("../node_modules/.cache/def9-npm", import.meta.url)
  ),
  npm_config_audit: "false",
  npm_config_fund: "false",
  npm_config_update_notifier: "false",
  DEF9_TELEMETRY_DISABLED: "true",
}
const run = (cwd, command, ...args) =>
  execFileSync(command, args, { cwd, env, stdio: "pipe" }).toString()

async function freePort() {
  const server = createServer().listen(0, "127.0.0.1")
  await once(server, "listening")
  const { port } = server.address()
  server.close()
  await once(server, "close")
  return port
}

/** The guide's settings, with this rehearsal's paths and secrets. */
function configure(database, port) {
  const file = pageFiles("deploy").get(".env")
  const text = file
    .replace("/var/lib/my-app/app.sqlite", database)
    .replace("REPLACE_WITH_A_LONG_RANDOM_SECRET", pepper)
  assert.ok(text.includes(database) && text.includes(pepper))
  writeFileSync(
    join(app, ".env"),
    `${text}DEF9_PORT=${port}\nDEF9_AUTH_SETUP_TOKEN=${setup}\n`
  )
}

function start() {
  const child = spawn("npm", ["start"], { cwd: app, env, detached: true })
  let log = ""
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (chunk) => (log += chunk))
  return {
    child,
    exited: once(child, "exit"),
    log: () => log.replaceAll(setup, "<token>"),
  }
}

/** Ends TLS and passes requests on with the headers Caddy adds. */
async function openProxy(port) {
  const key = join(root, "key.pem")
  const cert = join(root, "cert.pem")
  const subject = [
    "-subj",
    `/CN=${host}`,
    "-addext",
    `subjectAltName=DNS:${host}`,
  ]
  run(
    root,
    "openssl",
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "1",
    "-keyout",
    key,
    "-out",
    cert,
    ...subject
  )
  const ca = readFileSync(cert)
  const server = https.createServer(
    { key: readFileSync(key), cert: ca },
    (request, response) => {
      const headers = {
        ...request.headers,
        "x-forwarded-for": request.socket.remoteAddress,
        "x-forwarded-proto": "https",
        "x-forwarded-host": request.headers.host,
      }
      const { method, url: path } = request
      const upstream = http.request(
        { host: "127.0.0.1", port, method, path, headers },
        (answer) => {
          response.writeHead(answer.statusCode, answer.rawHeaders)
          answer.pipe(response)
        }
      )
      upstream.on("error", () => response.writeHead(502).end())
      request.pipe(upstream)
    }
  )
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  return { server, ca, port: server.address().port }
}

let proxy
let upstreamPort
/** One request over HTTPS, checked against the certificate and the name. */
async function request(path, { body, headers = {}, method } = {}) {
  const text = body && JSON.stringify(body)
  const outgoing = https.request({
    host: "127.0.0.1",
    port: proxy.port,
    servername: host,
    ca: proxy.ca,
    agent: false,
    path,
    method: method ?? (body ? "POST" : "GET"),
    headers: {
      host,
      ...(text && {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(text),
      }),
      ...headers,
    },
  })
  outgoing.end(text)
  const [response] = await once(outgoing, "response")
  let answer = ""
  for await (const chunk of response) answer += chunk
  return { status: response.statusCode, headers: response.headers, answer }
}

async function call(path, status, { cookie, tenant, ...options } = {}) {
  const headers = {
    ...(cookie && { cookie }),
    ...(tenant && { "def9-tenant": tenant }),
    ...options.headers,
  }
  const response = await request(`/api/v1/${path}`, { ...options, headers })
  assert.equal(response.status, status, `${path}: ${response.answer}`)
  const { data } = JSON.parse(response.answer)
  const [session] = response.headers["set-cookie"] ?? []
  if (!session) return data
  assert.match(session, /; Secure/i)
  assert.match(session, /; HttpOnly/i)
  return { ...data, cookie: session.split(";")[0] }
}

async function healthy(server) {
  for (let tries = 0; tries < 100; tries++) {
    const { status } = await request("/api/health")
    if (status === 200) return
    if (server.child.exitCode !== null) break
    await delay(100)
  }
  throw new Error(`The app did not start:\n${server.log()}`)
}

async function stop(server, database) {
  // Only npm gets the signal, so this also checks that npm passes it on.
  server.child.kill("SIGTERM")
  const timer = setTimeout(
    () => process.kill(-server.child.pid, "SIGKILL"),
    10_000
  )
  const [code, signal] = await server.exited
  clearTimeout(timer)
  assert.ok(
    code === 0 || signal === "SIGTERM",
    `Stopped with ${code} ${signal}`
  )
  // SQLite removes this file only when the app closes the database itself.
  assert.ok(!existsSync(`${database}-wal`), "The database was not closed")
  await assert.rejects(fetch(`http://127.0.0.1:${upstreamPort}/api/health`))
}

const step = (text) => console.log(`- ${text}`)
const emails = (rows) => rows.map(({ email }) => email).sort()
let server
try {
  run(root, "npx", "--yes", `@def9/cli@${version}`, "create", "my-app")
  writeWaitlist(app)
  for (const module of ["organizations", "admin"])
    run(app, "npx", "--no", "def9", "add", module)
  for (const [page, file] of [
    ["deploy", "src/migrate.ts"],
    ["backup", "src/backup.ts"],
  ])
    writeFileSync(join(app, file), pageFiles(page).get(file))
  run(app, "npm", "ci")
  run(app, "npm", "run", "build")
  run(app, "npm", "ci", "--omit=dev")
  const { version: installed } = JSON.parse(
    readFileSync(join(app, "node_modules/@def9/core/package.json"), "utf8")
  )
  step(`Built with Def9 ${installed} from npm on Node ${process.versions.node}`)

  const port = (upstreamPort = await freePort())
  for (const folder of ["data", "backups"]) mkdirSync(join(root, folder))
  configure(live, port)
  proxy = await openProxy(port)

  const early = start()
  const [refused] = await early.exited
  assert.notEqual(refused, 0)
  assert.match(early.log(), /pending/i)
  step("Refused to start before migrations")
  run(app, "node", "--env-file-if-exists=.env", "dist/migrate.js")

  server = start()
  await healthy(server)
  const { cookie } = await call("auth/setup", 200, {
    body: { ...owner, token: setup },
  })
  assert.equal((await request("/admin")).status, 200)
  const crossSite = { origin: "https://elsewhere.example", cookie }
  const forged = await request("/api/v1/organizations", {
    body: { name: "Forged" },
    headers: crossSite,
  })
  assert.equal(forged.status, 403)
  step("Served over HTTPS with secure cookies, and refused another site")

  const member = await call("auth/sign-up", 200, { body: guest })
  const { id: tenant } = await call("organizations", 201, {
    cookie,
    body: { name: "Orchid" },
  })
  const role = await call("auth/roles", 201, {
    cookie,
    tenant,
    body: { name: "guest" },
  })
  const { token } = await call("organizations/current/invites", 200, {
    cookie,
    tenant,
    body: { roleId: role.id },
  })
  await call("organizations/invites/accept", 200, {
    cookie: member.cookie,
    body: { token },
  })
  await call("waitlists/join", 200, { body: { email: "before@example.com" } })

  run(app, "node", "dist/backup.js", live, saved)
  await call("waitlists/join", 200, { body: { email: "after@example.com" } })
  await stop(server, live)
  step("Backed up while running, then stopped cleanly")

  run(app, "node", "dist/backup.js", saved, restored)
  configure(restored, port)
  server = start()
  await healthy(server)
  const again = await call("auth/sign-in", 200, { body: owner })
  const back = await call("auth/sign-in", 200, { body: guest })
  assert.deepEqual(
    (await call("organizations", 200, { cookie: back.cookie })).map(
      ({ id }) => id
    ),
    [tenant]
  )
  const list = () => call("waitlists", 200, { cookie: again.cookie })
  assert.deepEqual(emails(await list()), ["before@example.com"])
  step("Restored accounts, membership and data as they were at the backup")

  await call("waitlists/join", 200, { body: { email: "crash@example.com" } })
  process.kill(-server.child.pid, "SIGKILL")
  await server.exited
  server = start()
  await healthy(server)
  assert.deepEqual(emails(await list()), [
    "before@example.com",
    "crash@example.com",
  ])
  await stop(server, restored)
  step("Kept its data and sessions through a crash")
} finally {
  proxy?.server.close()
  if (server && server.child.exitCode === null && !server.child.signalCode)
    process.kill(-server.child.pid, "SIGKILL")
  rmSync(root, { recursive: true, force: true })
}
console.log("The deploy and backup guides work with the packages on npm.")
