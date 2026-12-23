import { spawn } from "node:child_process"

/**
 * What to spawn for a command. A shell gets one line, because Node warns about
 * separate arguments, so an argument can't contain what a shell would read.
 */
export function commandLine(
  command: string,
  args: string[],
  shell: boolean
): [command: string, args: string[]] {
  if (!shell) return [command, args]
  const unsafe = args.find((arg) => !/^[\w@./:+~-]+$/.test(arg))
  if (unsafe !== undefined)
    throw new Error(`Def9 can't pass ${JSON.stringify(unsafe)} to ${command}.`)
  return [[command, ...args].join(" "), []]
}

const stopMessage = "def9:stop"
/**
 * Loaded into a Node process on Windows, where one process can't ask another to
 * stop, only end it at once. This turns a message into the SIGTERM that other
 * systems send, so the app closes the same way everywhere.
 */
const stopOnMessage = `data:text/javascript,${encodeURIComponent(`
process.on("message", (message) => {
  if (message === ${JSON.stringify(stopMessage)} && !process.emit("SIGTERM")) process.exit()
})
process.channel?.unref()
`)}`

type ChildOptions = {
  processGroup?: boolean
  shell?: boolean
  env?: NodeJS.ProcessEnv
  onOutput?: (channel: "stdout" | "stderr", chunk: Buffer) => void
  /** Receives what the child sends with process.send(). */
  onMessage?: (message: unknown) => void
}

export function startChild(
  command: string,
  args: string[],
  {
    processGroup = false,
    shell = false,
    env = process.env,
    onOutput,
    onMessage,
  }: ChildOptions = {}
) {
  const grouped = processGroup && process.platform !== "win32"
  // Only Node processes send messages, so only they can load this and get one.
  const messaged = process.platform === "win32" && !!onMessage
  if (messaged) args = ["--import", stopOnMessage, ...args]
  const child = spawn(...commandLine(command, args, shell), {
    detached: grouped,
    shell,
    env,
    stdio: [
      "inherit",
      onOutput ? "pipe" : "inherit",
      onOutput ? "pipe" : "inherit",
      ...(onMessage ? (["ipc"] as const) : []),
    ],
  })
  if (onMessage) child.on("message", onMessage)
  if (onOutput) {
    child.stdout?.on("data", (chunk: Buffer) => onOutput("stdout", chunk))
    child.stderr?.on("data", (chunk: Buffer) => onOutput("stderr", chunk))
  }
  const exited = new Promise<{
    code: number | null
    signal: NodeJS.Signals | null
  }>((resolve, reject) => {
    child.once("error", reject)
    child.once("close", (code, signal) => resolve({ code, signal }))
  })

  function send(signal: NodeJS.Signals) {
    if (!child.pid) return
    try {
      if (messaged && signal === "SIGTERM" && child.connected)
        child.send(stopMessage, () => {})
      else if (grouped) process.kill(-child.pid, signal)
      else child.kill(signal)
    } catch (error) {
      if (!(
        error instanceof Error &&
        "code" in error &&
        error.code === "ESRCH"
      ))
        throw error
    }
  }

  return {
    exited,
    async stop() {
      if (child.exitCode !== null || child.signalCode !== null) return
      send("SIGTERM")
      const force = setTimeout(() => send("SIGKILL"), 5_000).unref()
      try {
        await exited.catch(() => undefined)
      } finally {
        clearTimeout(force)
      }
    },
  }
}
