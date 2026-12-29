import { spawn } from "node:child_process"
import { once } from "node:events"
import {
  mkdir,
  mkdtemp,
  realpath,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { delimiter, dirname, join } from "node:path"
import type { TestContext } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

const packageRoot = fileURLToPath(new URL("../../", import.meta.url))
const cli = join(packageRoot, "node_modules/@def9/cli/bin/def9.mjs")

const module = (id: string) => `import { defineModule } from "@def9/core"
import { contract } from "./contract.ts"

const ${id} = defineModule({
  id: "${id}",
  contract,
  server: () => import("./server/handlers.ts"),
  site: () => import("./site.ts"),
})

export default ${id}
`
const contract = `import { defineContract, query } from "@def9/core"
import { z } from "zod"

export const contract = defineContract({
  operations: {
    getGreeting: query({
      path: "/greeting",
      auth: "public",
      input: z.object({}),
      output: z.object({ text: z.string() }),
    }),
  },
})
`
const handlers = (
  id: string
) => `import { defineHandlers } from "@def9/core/server"
import ${id} from "../index.ts"

export default defineHandlers(${id}, {
  getGreeting: () => ({ text: "Hello from ${id}" }),
})
`
const site = (options: string) => `import { viteSite } from "@def9/vite"

const site = viteSite(${options})

export default site
`
const page = (title: string) => `<!doctype html>
<title>${title}</title>
<link rel="icon" href="/logo.svg" />
<script type="module" src="/main.ts"></script>
`

/** An app with a site at / and another at /portal, as someone would write it. */
export const files = {
  "package.json": JSON.stringify({
    name: "app",
    type: "module",
    scripts: { "build:source": "tsc" },
  }),
  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      target: "ES2022",
      module: "NodeNext",
      lib: ["ES2022"],
      types: ["node"],
      strict: true,
      skipLibCheck: true,
      rewriteRelativeImportExtensions: true,
      rootDir: "src",
      outDir: "dist",
      noEmitOnError: true,
    },
    include: ["src"],
    exclude: ["src/modules/*/web"],
  }),
  "src/def9.config.ts": `import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"
import portal from "./modules/portal/index.ts"
import storefront from "./modules/storefront/index.ts"

export default defineConfig({
  framework: fastify({ port: 0 }),
  modules: [storefront(), portal()],
})
`,
  "src/modules/storefront/index.ts": module("storefront"),
  "src/modules/storefront/contract.ts": contract,
  "src/modules/storefront/server/handlers.ts": handlers("storefront"),
  "src/modules/storefront/site.ts": site(
    '{ allow: { scripts: ["https://stats.example.com"] } }'
  ),
  "src/modules/storefront/web/index.html": page("Storefront"),
  // Browser code may use the contract. The document would fail to compile in
  // the server's build, which leaves this folder out.
  "src/modules/storefront/web/main.ts": `import { contract } from "../contract.ts"
import "./main.css"
document.body.textContent = BUILT_WITH + Object.keys(contract.operations)
`,
  "src/modules/storefront/web/main.css": "body { color: green }",
  "src/modules/storefront/web/vite.config.ts": `import { defineConfig } from "vite"
export default defineConfig({ define: { BUILT_WITH: '"own-config"' } })
`,
  "src/modules/storefront/web/public/logo.svg": "<svg/>",
  "src/modules/storefront/web/public/assets/my-portrait.svg": "<svg/>",
  "src/modules/portal/index.ts": module("portal"),
  "src/modules/portal/contract.ts": contract,
  "src/modules/portal/server/handlers.ts": handlers("portal"),
  "src/modules/portal/site.ts": site('{ path: "/portal" }'),
  "src/modules/portal/web/index.html": page("Portal"),
  "src/modules/portal/web/main.ts": `document.title = "ready"\n`,
}

export async function createProject(t: TestContext) {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), "def9 vite ")))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const write = async (path: string, text: string) => {
    await mkdir(dirname(join(cwd, path)), { recursive: true })
    await writeFile(join(cwd, path), text)
  }
  for (const [path, text] of Object.entries(files)) await write(path, text)
  const link = async (name: string, target: string) => {
    const path = join(cwd, "node_modules", name)
    await mkdir(dirname(path), { recursive: true })
    await symlink(target, path, "junction")
  }
  await link("@def9/vite", packageRoot)
  for (const name of [
    "@def9/core",
    "@def9/fastify",
    "@types/node",
    "vite",
    "zod",
  ])
    await link(name, join(packageRoot, "node_modules", name))

  /** Runs a script in the app until the test ends, and collects its output. */
  function run(runtime: string, script: string, ...args: string[]) {
    const child = spawn(runtime, [script, ...args], {
      cwd,
      env: {
        ...process.env,
        NODE_ENV: undefined,
        PATH: `${join(packageRoot, "../../node_modules/.bin")}${delimiter}${process.env.PATH}`,
      },
    })
    const closed = once(child, "close")
    const result = { output: "" }
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding("utf8").on("data", (text: string) => {
        result.output += text
      })
    }
    async function stop() {
      if (child.exitCode === null && child.signalCode === null) child.kill()
      const [code] = await closed
      return code as number | null
    }
    t.after(stop)
    return {
      closed,
      stop,
      get output() {
        return result.output
      },
      async waitFor(pattern: RegExp) {
        const deadline = Date.now() + 30_000
        for (;;) {
          const match = pattern.exec(result.output)
          if (match) return match
          const failed = result.output.includes("Def9 build failed")
          if (failed || Date.now() > deadline || child.exitCode !== null)
            throw new Error(`Missing ${pattern}:\n${result.output}`)
          await delay(25)
        }
      },
    }
  }
  return {
    cwd,
    write,
    // Building a site needs Node, also when Bun runs the tests and the server.
    def9: (...args: string[]) => run("node", cli, ...args),
    serve: () => run(process.execPath, "dist/server.js"),
  }
}
