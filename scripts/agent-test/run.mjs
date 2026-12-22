// Asks a coding agent to write a module, several times, and checks each result
// on a running app. See README.md.
import { execFileSync } from "node:child_process"
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"

import { runAgent } from "./agent.mjs"
import { cleanEnv, copyApp } from "./app.mjs"
import { checkNames, runChecks } from "./checks.mjs"
import { prove } from "./prove.mjs"
import { readTranscript } from "./transcript.mjs"

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    app: { type: "string" },
    out: { type: "string" },
    runs: { type: "string", default: "1" },
    model: { type: "string", default: "claude-sonnet-5-6" },
    minutes: { type: "string", default: "30" },
  },
})
const [command] = positionals
const count = (text) => {
  const number = Number(text)
  if (!Number.isInteger(number) || number < 1)
    throw new Error(`${text} isn't a number of runs or minutes`)
  return number
}

const read = (file) => JSON.parse(readFileSync(file, "utf8"))
const write = (file, value) =>
  writeFileSync(file, JSON.stringify(value, null, 2) + "\n")

/** An empty folder outside the repository, with nothing above it to read. */
const newFolder = () => realpathSync(mkdtempSync(join(tmpdir(), "app-")))

/** The app every run starts from: the one given, or a new one from npm. */
function startingApp(folder) {
  if (values.app) return realpathSync(resolve(values.app))
  execFileSync("npx", ["--yes", "@def9/cli@latest", "create", "my-app"], {
    cwd: folder,
    env: cleanEnv({ DEF9_CLI_NO_BANNER: "1" }),
    stdio: ["ignore", "ignore", "inherit"],
  })
  return join(folder, "my-app")
}

/** What sets one starting app apart from another. */
function describeApp(app) {
  const { version } = read(join(app, "node_modules/@def9/core/package.json"))
  const files = readdirSync(app).filter((name) => /^(AGENTS|CLAUDE)/.test(name))
  return { def9: version, agentFiles: files }
}

/** Takes the next free number, also when several commands run at once. */
function claimRun(out) {
  mkdirSync(out, { recursive: true })
  for (let number = 1; ; number++) {
    const name = `run-${number}`
    if (existsSync(join(out, name))) continue
    mkdirSync(join(out, name))
    return name
  }
}

async function runOnce(start, out) {
  const folder = newFolder()
  const app = join(folder, "my-app")
  try {
    copyApp(start, app)
    const started = Date.now()
    const { timedOut } = await runAgent({
      folder,
      app,
      out,
      model: values.model,
      minutes: count(values.minutes),
      prompt: readFileSync(new URL("./prompt.md", import.meta.url), "utf8"),
    })
    const seconds = Math.round((Date.now() - started) / 1000)
    const agent = readTranscript(join(out, "transcript.jsonl"))
    // Kept to read later, without what an install or a build brings back.
    cpSync(app, join(out, "app"), {
      recursive: true,
      filter: (path) => !/\/my-app\/(node_modules|dist|\.data)$/.test(path),
    })
    // A run that a limit or an outage cut short says nothing about Def9.
    if (!agent.finished && !timedOut) {
      write(join(out, "result.json"), { counts: false, seconds, agent })
      return
    }
    const checks = await runChecks(app)
    const passed = checkNames.every((name) => checks[name].passed)
    const result = {
      counts: true,
      passed,
      timedOut,
      seconds,
      start: describeApp(start),
      checks,
      agent,
    }
    write(join(out, "result.json"), result)
    return result
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

function print(name, { passed, checks, agent, seconds, timedOut }) {
  const cost = agent.usage.costUsd?.toFixed(2)
  console.log(
    `${name}: ${passed ? "PASS" : "FAIL"}${timedOut ? " (out of time)" : ""}, ` +
      `${agent.usage.turns} turns, ${seconds}s, $${cost} at API prices`
  )
  console.log(`  opened ${JSON.stringify(agent.opened)}`)
  console.log(`  pages ${agent.pages.join(" ") || "none"}`)
  console.log(`  ran ${JSON.stringify(agent.ran)}`)
  // A refusal is this test getting in the way, so look into each one.
  for (const refusal of agent.refused)
    console.log(`  refused ${refusal.slice(0, 200)}`)
  for (const check of checkNames)
    if (!checks[check].passed)
      console.log(`  ${check}: ${checks[check].reason ?? "not reached"}`)
}

const folder = newFolder()
try {
  if (command === "prove") {
    if (!(await prove(startingApp(folder), folder))) process.exitCode = 1
  } else if (command === "run" && values.out) {
    const out = resolve(values.out)
    const start = startingApp(folder)
    for (let left = count(values.runs); left; left--) {
      const name = claimRun(out)
      const result = await runOnce(start, join(out, name))
      if (!result) {
        console.error(`${name} was cut short, so it doesn't count. Stopped.`)
        process.exitCode = 1
        break
      }
      print(name, result)
    }
  } else {
    console.error("Usage: run.mjs prove, or run.mjs run --out <folder>")
    process.exitCode = 1
  }
} finally {
  rmSync(folder, { recursive: true, force: true })
}
