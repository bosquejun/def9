// Builds and starts the app under test, away from its own data and settings.
import { execFile, spawn } from "node:child_process"
import { constants, cpSync, rmSync } from "node:fs"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

export const setupToken = "a-setup-token-that-only-these-checks-know"

/** What a command needs from this shell, and nothing personal or secret. */
export function cleanEnv(more) {
  const { HOME, USER, PATH, TMPDIR } = process.env
  // Leaves out this repository's tools and the developer's Claude Code add-ons.
  const path = PATH.split(":").filter(
    (dir) => !/node_modules|\.claude/.test(dir)
  )
  return {
    HOME,
    USER,
    PATH: path.join(":"),
    ...(TMPDIR && { TMPDIR }),
    LANG: "en_US.UTF-8",
    TERM: "dumb",
    ...more,
  }
}

/** Copies an app with its dependencies, sharing disk blocks where it can. */
export function copyApp(from, to) {
  cpSync(from, to, {
    recursive: true,
    verbatimSymlinks: true,
    mode: constants.COPYFILE_FICLONE,
  })
}

/** Deletes what earlier builds and starts left, such as an agent's own tests. */
export function resetApp(app) {
  for (const name of ["dist", ".data", "checks.sqlite"])
    rmSync(join(app, name), { recursive: true, force: true })
}

const appEnv = (app) =>
  cleanEnv({
    DEF9_CLI_NO_BANNER: "1",
    DEF9_PORT: "0",
    DEF9_SQLITE_PATH: join(app, "checks.sqlite"),
    DEF9_AUTH_SETUP_TOKEN: setupToken,
  })

/** Runs a command in the app. Its output becomes the error when it fails. */
export function runIn(app, command, ...args) {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { cwd: app, env: appEnv(app), encoding: "utf8", timeout: 120_000 },
      (error, stdout, stderr) =>
        error ? reject(new Error(tail(stdout + stderr))) : resolve(stdout)
    )
  })
}

/** Starts the built app as `npm start` does, and returns its address. */
export async function startApp(app) {
  const server = spawn("npm", ["start"], {
    cwd: app,
    env: appEnv(app),
    detached: true,
  })
  const closed = new Promise((resolve) => server.once("close", resolve))
  let log = ""
  for (const stream of [server.stdout, server.stderr])
    stream.on("data", (chunk) => (log += chunk))
  async function stop() {
    // npm runs the server as a child, so stop the whole group.
    if (server.exitCode === null) process.kill(-server.pid, "SIGTERM")
    await closed
  }
  const deadline = Date.now() + 30_000
  while (server.exitCode === null && Date.now() < deadline) {
    const url = /Def9 API listening at (http:\/\/\S+)/.exec(log)?.[1]
    if (url) return { url, stop, log: () => log }
    await delay(50)
  }
  await stop()
  throw new Error(tail(log) || "The app didn't start within 30 seconds")
}

const tail = (text) => text.trim().split("\n").slice(-12).join("\n")
