// Starts and stops commands as someone at a terminal does, on every system.
import {
  execFile,
  type ChildProcess,
  type SpawnOptionsWithStdioTuple,
  type StdioNull,
  type StdioPipe,
} from "node:child_process"
import { writeFile } from "node:fs/promises"
import { promisify } from "node:util"

const windows = process.platform === "win32"

/**
 * Options for `spawn` that give a command a terminal of its own, so Ctrl+C
 * reaches it and everything it starts, but not the test. On Windows that's a
 * console, which a process only gets when none of its streams are inherited.
 */
export const ownTerminal: SpawnOptionsWithStdioTuple<
  StdioNull,
  StdioPipe,
  StdioPipe
> = {
  detached: !windows,
  windowsHide: true,
  stdio: ["ignore", "pipe", "pipe"],
}

// Only a process attached to a console can press Ctrl+C in it.
const pressInConsole = (pid: number) => `
$kernel = Add-Type -PassThru -Namespace Def9 -Name Kernel -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern bool FreeConsole();
[DllImport("kernel32.dll")] public static extern bool AttachConsole(uint process);
[DllImport("kernel32.dll")] public static extern bool SetConsoleCtrlHandler(IntPtr handler, bool ignore);
[DllImport("kernel32.dll")] public static extern bool GenerateConsoleCtrlEvent(uint key, uint group);
'@
[void]$kernel::FreeConsole()
if (-not $kernel::AttachConsole(${pid})) { exit 1 }
[void]$kernel::SetConsoleCtrlHandler([IntPtr]::Zero, $true)
if (-not $kernel::GenerateConsoleCtrlEvent(0, 0)) { exit 2 }
`

/** Presses Ctrl+C in the terminal of a command spawned with `ownTerminal`. */
export async function pressCtrlC({ pid }: ChildProcess) {
  if (pid === undefined) throw new Error("The command didn't start.")
  if (!windows) {
    process.kill(-pid, "SIGINT")
    return
  }
  const script = Buffer.from(pressInConsole(pid), "utf16le").toString("base64")
  await promisify(execFile)("powershell.exe", [
    "-NoProfile",
    "-NonInteractive",
    "-EncodedCommand",
    script,
  ])
}

/** Ends a command spawned with `ownTerminal`, and all it started, if it's left. */
export async function endTree({ pid }: ChildProcess) {
  if (pid === undefined) return
  try {
    if (windows)
      await promisify(execFile)("taskkill", ["/pid", String(pid), "/t", "/f"])
    else process.kill(-pid, "SIGKILL")
  } catch {
    // Nothing is left.
  }
}

/**
 * Stops a command as a hosting platform does, with SIGTERM. Windows has no
 * signals, and ends a process at once instead, so it gets Ctrl+C there.
 */
export async function askToStop(child: ChildProcess) {
  if (windows) await pressCtrlC(child)
  else child.kill("SIGTERM")
}

/**
 * Lets Windows run a script by its name. It ignores the script's first line,
 * and needs a batch file next to it, as npm's own commands have.
 */
export async function addBatchFile(script: string) {
  if (windows)
    await writeFile(`${script}.cmd`, `@"${process.execPath}" "%~dpn0" %*\r\n`)
}
