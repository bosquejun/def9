// Sends steady traffic to a real app and prints what it handled. It reports
// numbers to compare between changes and has no pass mark, because they depend
// on the machine. It fails only when a request does.
import { appendFileSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { parseArgs } from "node:util"

import auth, { bearer, session } from "@def9/auth"
import { defineConfig, defineLogger, envInt } from "@def9/core"
import { createApp } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"
import { z } from "zod"

const { values } = parseArgs({
  options: {
    seconds: { type: "string", default: "5" },
    connections: { type: "string", default: "20" },
  },
})
const seconds = envInt({ min: 1, max: 600 }).parse(values.seconds)
const connections = envInt({ min: 1, max: 1000 }).parse(values.connections)

const directory = mkdtempSync(join(tmpdir(), "def9-load-"))
const app = createApp(
  defineConfig({
    framework: fastify({ port: 0 }),
    database: sqlite({ filename: join(directory, "app.sqlite") }),
    logger: defineLogger({ write() {} }),
    security: { rateLimit: false },
    modules: [auth({ strategies: [session(), bearer()] })],
  })
)

type Result = { name: string; times: number[]; failed: number }

/** Repeats a request on every connection until the time is up. */
async function measure(
  name: string,
  send: () => Promise<Response>
): Promise<Result> {
  const times: number[] = []
  let failed = 0
  const end = performance.now() + seconds * 1000
  await Promise.all(
    Array.from({ length: connections }, async () => {
      while (performance.now() < end) {
        const startedAt = performance.now()
        const response = await send()
        await response.arrayBuffer()
        times.push(performance.now() - startedAt)
        if (!response.ok) failed++
      }
    })
  )
  return { name, times: times.sort((a, b) => a - b), failed }
}

const row = ({ name, times, failed }: Result) => {
  const at = (share: number) =>
    (times[Math.floor((times.length - 1) * share)] ?? 0).toFixed(1)
  return `| ${name} | ${Math.round(times.length / seconds)} | ${at(0.5)} | ${at(0.95)} | ${at(0.99)} | ${failed} |`
}

try {
  const address = await app.start()
  const manage = app.api(auth).asSystem("load test")
  const { data: role } = await manage.createRole({ name: "reader" })
  await manage.setRolePermissions({
    id: role.id,
    permissions: ["auth:users.list", "auth:roles.manage"],
  })
  const { data: key } = await manage.createApiKey({
    name: "load",
    roleIds: [role.id],
  })
  const headers = { authorization: `Bearer ${z.string().parse(key.key)}` }

  const { data: edited } = await manage.createRole({ name: "edited" })
  const grants = [["auth:users.list"], ["auth:apiKeys.manage"]]
  let turn = 0

  const results = [
    await measure("Health check", () => fetch(`${address}/api/health`)),
    await measure("Permission check and list", () =>
      fetch(`${address}/api/v1/users`, { headers })
    ),
    // Each swaps a role's permissions in one transaction.
    await measure("Transaction", () =>
      fetch(`${address}/api/v1/auth/roles/permissions/${edited.id}`, {
        method: "PUT",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ permissions: grants[turn++ % 2] }),
      })
    ),
  ]
  const report = [
    `${connections} connections, ${seconds} seconds each, Node ${process.version}`,
    "",
    "| Request | Per second | p50 ms | p95 ms | p99 ms | Failed |",
    "| --- | --- | --- | --- | --- | --- |",
    ...results.map(row),
    "",
  ].join("\n")
  process.stdout.write(report)
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, report)
  }
  if (results.some(({ failed }) => failed)) process.exitCode = 1
} finally {
  await app.close()
  rmSync(directory, { recursive: true, force: true })
}
