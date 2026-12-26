import { spawn } from "node:child_process"

/**
 * Whether someone sits in front of this terminal, so a new browser window
 * reaches them. It doesn't in CI, from a script, or over SSH.
 */
export function canOpenBrowser(
  env: NodeJS.ProcessEnv = process.env,
  isTTY = process.stdout.isTTY,
  platform: NodeJS.Platform = process.platform
) {
  if (!isTTY || env.CI || env.SSH_CONNECTION || env.SSH_TTY) return false
  const hasScreen = env.DISPLAY || env.WAYLAND_DISPLAY
  return platform === "win32" || platform === "darwin" || Boolean(hasScreen)
}

/** The system's own command for opening an address in the default browser. */
export function browserCommand(
  url: string,
  platform: NodeJS.Platform = process.platform
): [command: string, args: string[]] {
  // cmd's start would read an & in the address as another command.
  if (platform === "win32")
    return ["rundll32", ["url.dll,FileProtocolHandler", url]]
  return [platform === "darwin" ? "open" : "xdg-open", [url]]
}

/** Opens an address in the browser, or does nothing where that can't work. */
export function openBrowser(url: string) {
  if (!canOpenBrowser()) return
  const child = spawn(...browserCommand(url), {
    detached: true,
    stdio: "ignore",
  })
  // The address is in the terminal too, so a missing command is no problem.
  child.on("error", () => {})
  child.unref()
}
