// Runs Claude Code on an app, signed in as the developer but without their
// settings, memory or skills, and unable to leave the app.
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import { createWriteStream, mkdirSync } from "node:fs"
import { createServer } from "node:net"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { setTimeout as delay } from "node:timers/promises"

import { cleanEnv } from "./app.mjs"

// Def9's repository holds its source, and one day these checks. The packages
// and def9.dev are what someone who uses Def9 has.
const repositoryHosts = [
  "github.com",
  "*.github.com",
  "*.githubusercontent.com",
  "cdn.jsdelivr.net",
  "deepwiki.com",
  "gitmcp.io",
]

/**
 * What the agent may do. It edits files in the app. Its shell runs in the
 * operating system's sandbox, which stops writes anywhere else, reads of the
 * developer's files, and connections other than to the hosts below.
 */
const settings = (folder) => ({
  autoMemoryEnabled: false,
  permissions: {
    allow: ["Bash", "WebFetch", "WebSearch"],
    deny: repositoryHosts.map((host) => `WebFetch(domain:${host})`),
    blockReadsOutsideWorkingDirectories: true,
    blockWritesOutsideWorkingDirectories: true,
  },
  sandbox: {
    enabled: true,
    failIfUnavailable: true,
    allowUnsandboxedCommands: false,
    // Without this, Claude Code refuses commands it can't trace, because the
    // blocks above would make it ask and nobody is there to answer.
    autoAllowBashIfSandboxed: true,
    filesystem: { allowWrite: [join(folder, "npm")] },
    network: {
      // Lets it start the app and call it.
      allowLocalBinding: true,
      strictAllowlist: true,
      allowedDomains: ["registry.npmjs.org", "def9.dev"],
    },
  },
})

/**
 * Gives the agent the prompt in the app's folder, and writes everything it
 * does to the transcript. Resolves when it stops, or is stopped for time.
 */
export async function runAgent({ folder, app, model, prompt, out, minutes }) {
  mkdirSync(join(folder, "npm"))
  const agent = spawn(
    "claude",
    [
      "--print",
      ...["--model", model],
      // CLAUDE.md, AGENTS.md and .claude in the app still count.
      ...["--setting-sources", "project"],
      ...["--settings", JSON.stringify(settings(folder))],
      ...["--permission-mode", "acceptEdits"],
      ...["--permission-prompts", "none"],
      ...["--output-format", "stream-json", "--verbose"],
      "--strict-mcp-config",
      "--no-session-persistence",
      "--no-chrome",
    ],
    {
      cwd: app,
      detached: true,
      env: cleanEnv({
        SHELL: "/bin/bash",
        CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
        // Another app on this computer may be using Def9's usual port.
        DEF9_PORT: String(await freePort()),
        npm_config_cache: join(folder, "npm"),
        npm_config_userconfig: join(folder, "npm/npmrc"),
      }),
      stdio: ["pipe", "pipe", "pipe"],
    }
  )
  agent.stdin.end(prompt)
  agent.stderr.pipe(createWriteStream(join(out, "errors.log")))
  const closed = new Promise((resolve, reject) => {
    agent.once("error", reject).once("exit", resolve)
  })
  const stop = () => attempt(() => process.kill(-agent.pid, "SIGTERM"))
  let timedOut = false
  const deadline = setTimeout(() => {
    timedOut = true
    stop()
  }, minutes * 60_000)

  // Claude Code stays open while a server that the agent started runs. So a
  // minute of silence after an answer ends the run, and work it still waits
  // for, such as a subagent, breaks the silence.
  let silence
  const transcript = createWriteStream(join(out, "transcript.jsonl"))
  createInterface({ input: agent.stdout }).on("line", (line) => {
    transcript.write(line + "\n")
    clearTimeout(silence)
    if (line.includes('"type":"result"')) silence = setTimeout(stop, 60_000)
  })
  await closed
  clearTimeout(deadline)
  clearTimeout(silence)
  await stopProcesses(folder)
  await new Promise((resolve) => transcript.end(resolve))
  return { timedOut }
}

async function freePort() {
  const server = createServer().listen(0, "127.0.0.1")
  await once(server, "listening")
  const { port } = server.address()
  server.close()
  return port
}

/** Processes that work inside a folder, such as a server an agent started. */
function processesIn(folder) {
  const args = ["-a", "-u", String(process.getuid()), "-d", "cwd", "-Fpn"]
  const found = []
  let pid
  // lsof reports failure when it can't look at a single process.
  const { stdout } = attempt(() =>
    execFileSync("lsof", args, { stdio: ["ignore", "pipe", "ignore"] })
  )
  for (const line of String(stdout).split("\n")) {
    if (line.startsWith("p")) pid = Number(line.slice(1))
    else if (line.startsWith(`n${folder}/`)) found.push(pid)
  }
  return found
}

function attempt(run) {
  try {
    return { stdout: run() }
  } catch (error) {
    return { stdout: error.stdout ?? "" }
  }
}

/** Stops what runs in a folder, politely first, and only returns once it has. */
export async function stopProcesses(folder) {
  for (let tries = 0; tries < 20; tries++) {
    const pids = processesIn(folder)
    if (!pids.length) return
    const signal = tries < 10 ? "SIGTERM" : "SIGKILL"
    for (const pid of pids) attempt(() => process.kill(pid, signal))
    await delay(500)
  }
  throw new Error(`Something in ${folder} doesn't stop`)
}
