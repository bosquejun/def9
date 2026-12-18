import { spawn } from "node:child_process"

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
  const child = spawn(command, args, {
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
      if (grouped) process.kill(-child.pid, signal)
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
