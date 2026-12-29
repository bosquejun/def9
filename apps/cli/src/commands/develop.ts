import { relative, resolve, sep } from "node:path"

import { watch } from "chokidar"

import {
  prepareServerEntry,
  readBuildScript,
  startProjectBuild,
} from "../build.ts"
import { commandHeading, startProgress, status } from "../progress.ts"
import { requireMatchingVersions } from "../versions.ts"
import { createAdminServer } from "./develop-admin.ts"
import { createSiteServer } from "./develop-sites.ts"
import { startChild } from "./child-process.ts"

async function watchProject(
  cwd: string,
  onChange: (path?: string) => void,
  signal: AbortSignal,
  backend: "auto" | "polling" = "auto"
): Promise<void> {
  if (signal.aborted) return
  const watcher = watch(cwd, {
    backend,
    ignoreInitial: true,
    followSymlinks: false,
    ignored(path) {
      const [root] = relative(cwd, resolve(cwd, path)).split(sep)
      return !(
        root === "" ||
        root === "src" ||
        root === "migrations" ||
        root === ".env" ||
        root === "package.json" ||
        /^tsconfig(?:\..+)?\.json$/.test(root)
      )
    },
  })
  let stop!: () => void
  let fallback = false
  try {
    await new Promise<void>((done, fail) => {
      stop = () => done()
      signal.addEventListener("abort", stop, { once: true })
      watcher.on("error", fail).once("ready", () => {
        watcher.on("all", (_event, path) => onChange(path))
        onChange()
      })
    })
  } catch (error) {
    if (
      backend !== "auto" ||
      !(
        error instanceof Error &&
        "code" in error &&
        (error.code === "EMFILE" || error.code === "ENOSPC")
      )
    ) {
      throw error
    }
    fallback = true
  } finally {
    signal.removeEventListener("abort", stop)
    await watcher.close()
  }

  if (fallback) await watchProject(cwd, onChange, signal, "polling")
}

export async function develop(version: string) {
  const cwd = process.cwd()
  commandHeading("Develop", "Watch for changes · Ctrl+C to stop")
  await readBuildScript()
  await requireMatchingVersions(version)
  const admin = await createAdminServer(cwd)
  const sites = await createSiteServer(cwd, admin.port + 1)

  type Child = ReturnType<typeof startChild>
  let activeBuild: Child | undefined
  let server: Child | undefined
  let rebuilding: Promise<void> | undefined
  let debounce: ReturnType<typeof setTimeout> | undefined
  let dirty = false
  let stopping = false

  function startServer() {
    const env = { ...process.env }
    delete env.DEF9_CLI_NO_BANNER
    delete env.DEF9_CLI_NO_ANIMATION
    const next = startChild(
      process.execPath,
      ["--env-file-if-exists=.env", "dist/server.js"],
      {
        env: {
          ...env,
          DEF9_ADMIN_DEV_URL: admin.url,
          DEF9_ADMIN_DEV_TOKEN: admin.token,
          DEF9_SITE_DEV_URL: sites.url,
        },
        onMessage(message) {
          admin.onMessage(message)
          sites.onMessage(message)
        },
      }
    )
    server = next
    void next.exited.then(
      ({ code, signal }) => reportExit(next, code ?? signal),
      (error: unknown) => reportExit(next, error)
    )
  }

  function reportExit(child: Child, reason: unknown) {
    if (server !== child || stopping) return
    server = undefined
    status(
      `Def9 server exited (${String(reason)}). Waiting for changes.`,
      "warning",
      process.stderr
    )
  }

  async function rebuild() {
    try {
      const script = await readBuildScript()
      if (stopping) return
      // The running server writes its own logs directly to the terminal.
      const progress = startProgress(
        server ? "Rebuilding application" : "Compiling application",
        !server
      )
      activeBuild = startProjectBuild(script, {
        processGroup: true,
        onOutput: progress.onOutput,
      })
      const { code } = await activeBuild.exited.finally(progress.stop)
      activeBuild = undefined
      if (stopping) return
      if (code !== 0) {
        const detail = server ? " The current server is still running." : ""
        status(
          `Def9 build failed.${detail} Waiting for changes.`,
          "warning",
          process.stderr
        )
        return
      }
      if (dirty) return
      await prepareServerEntry()
      if (stopping || dirty) return

      const previous = server
      server = undefined
      if (previous) {
        status("Restarting the Def9 server.")
        await previous.stop()
      }
      if (!stopping) {
        if (!previous && process.stdout.isTTY && !process.env.CI)
          status("Starting the Def9 server")
        startServer()
      }
    } catch (error) {
      if (!stopping)
        status(
          `Def9 could not rebuild. ${error instanceof Error ? error.message : String(error)} Waiting for changes.`,
          "error",
          process.stderr
        )
    } finally {
      activeBuild = undefined
    }
  }

  function queueRebuild(path?: string) {
    if (stopping) return
    if (path && (admin.reloads(path) || sites.reloads(path))) return
    dirty = true
    if (rebuilding) return

    clearTimeout(debounce)
    debounce = setTimeout(() => {
      dirty = false
      rebuilding = rebuild().finally(() => {
        rebuilding = undefined
        if (dirty) queueRebuild()
      })
    }, 100)
  }

  const shutdown = new AbortController()
  const stop = () => {
    stopping = true
    shutdown.abort()
  }
  process.on("SIGINT", stop)
  process.on("SIGTERM", stop)

  try {
    await watchProject(cwd, queueRebuild, shutdown.signal)
  } finally {
    stopping = true
    clearTimeout(debounce)
    await Promise.allSettled([
      activeBuild?.stop(),
      server?.stop(),
      admin.stop(),
      sites.stop(),
      rebuilding,
    ])
  }
  // npm passes Ctrl+C on a second time, and it can come late. Node stops
  // listening for it while it winds down, which would look like a crash.
  process.exit()
}
