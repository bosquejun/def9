import {
  execFileSync,
  spawn,
  spawnSync,
  type ChildProcess,
} from "node:child_process"
import { once } from "node:events"
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from "node:fs"
import { createServer, type AddressInfo } from "node:net"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const packageRoot = fileURLToPath(new URL("../../", import.meta.url))
/** Next.js runs on Node here, also while Bun runs the tests. */
const node = process.versions.bun ? "node" : process.execPath
export const setupToken = "test-setup-token-0123456789abcdef"

/** Links a third-party package, or copies one of ours as npm would install it. */
function install(name: string, from: string, modules: string) {
  const target = join(modules, name)
  const source = join(from, "node_modules", name)
  if (existsSync(target) || !existsSync(source)) return
  const real = realpathSync(source)
  mkdirSync(dirname(target), { recursive: true })
  if (!name.startsWith("@def9/")) {
    symlinkSync(real, target, "dir")
    return
  }
  // Next.js bundles a package that is linked to a folder outside node_modules,
  // so a link would test something else than what an app installs.
  copyPackage(real, target, modules)
}

function copyPackage(source: string, target: string, modules: string) {
  mkdirSync(target, { recursive: true })
  cpSync(join(source, "package.json"), join(target, "package.json"))
  const { dependencies, peerDependencies, files } = JSON.parse(
    readFileSync(join(source, "package.json"), "utf8")
  ) as {
    files: string[]
    dependencies?: Record<string, string>
    peerDependencies?: Record<string, string>
  }
  for (const name of files) {
    // As npm does. The core's docs, for one, are only written for a release.
    if (!existsSync(join(source, name))) continue
    cpSync(join(source, name), join(target, name), { recursive: true })
  }
  for (const name of Object.keys({ ...dependencies, ...peerDependencies })) {
    install(name, source, modules)
  }
}

async function freePort() {
  const server = createServer().listen(0, "127.0.0.1")
  await once(server, "listening")
  const { port } = server.address() as AddressInfo
  server.close()
  await once(server, "close")
  return port
}

/** Puts the test app in a folder of its own, with Def9 installed as npm would. */
export function createNextApp() {
  const parent = join(packageRoot, ".test-apps")
  mkdirSync(parent, { recursive: true })
  const root = mkdtempSync(join(parent, "app-"))
  cpSync(join(packageRoot, "tests/app"), root, { recursive: true })
  const modules = join(root, "node_modules")
  copyPackage(packageRoot, join(modules, "@def9/nextjs"), modules)
  for (const name of [
    "@def9/admin",
    "@def9/auth",
    "@def9/sqlite",
    "@types/node",
    "@types/react",
    "react-dom",
  ]) {
    install(name, packageRoot, modules)
  }
  const typescript = join(packageRoot, "../../../node_modules/typescript")
  symlinkSync(realpathSync(typescript), join(modules, "typescript"), "dir")

  const env = {
    ...process.env,
    NODE_ENV: undefined,
    NEXT_TELEMETRY_DISABLED: "1",
    DEF9_TELEMETRY_DISABLED: "true",
    DEF9_AUTH_SETUP_TOKEN: setupToken,
    DEF9_SQLITE_PATH: join(root, "app.sqlite"),
  } as unknown as NodeJS.ProcessEnv
  const next = join(modules, "next/dist/bin/next")
  let running: ChildProcess | undefined

  async function stop() {
    if (!running || running.exitCode !== null) return
    const exited = once(running, "exit")
    running.kill("SIGTERM")
    await exited
  }

  /** Applies every migration, as `def9 migrate` does before a build. */
  function migrate(more: Record<string, string> = {}) {
    const script = `
      const { applyPendingMigrations } = await import("@def9/core/server")
      const { default: config } = await import("./src/def9.config.ts")
      await applyPendingMigrations(config)`
    execFileSync(node, ["--input-type=module", "-e", script], {
      cwd: root,
      env: { ...env, ...more },
      stdio: "pipe",
    })
  }

  return {
    root,
    migrate,
    /** Runs a command to its end and returns what it wrote. */
    run(args: string[], more: Record<string, string> = {}) {
      const { status, stdout, stderr } = spawnSync(node, [next, ...args], {
        cwd: root,
        env: { ...env, ...more },
        encoding: "utf8",
      })
      return { status, output: stdout + stderr }
    },
    /** Starts a server and resolves once it listens. */
    async start(
      command: "dev" | "start",
      more: Record<string, string | undefined> = {}
    ) {
      await stop()
      const port = await freePort()
      const child = spawn(node, [next, command, "--port", String(port)], {
        cwd: root,
        env: { ...env, ...more } as NodeJS.ProcessEnv,
        stdio: "pipe",
      })
      running = child
      let output = ""
      const listening = new Promise<void>((resolve, reject) => {
        for (const stream of [child.stdout, child.stderr]) {
          stream.on("data", (chunk) => {
            output += String(chunk)
            if (/Ready in/.test(output)) resolve()
          })
        }
        child.once("exit", () => reject(new Error(output)))
      })
      await listening
      return {
        url: `http://localhost:${port}`,
        output: () => output,
      }
    },
    async remove() {
      await stop()
      rmSync(root, { recursive: true, force: true })
    },
  }
}
