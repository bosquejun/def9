import { wantsBannerStyle, wantsMotion } from "./banner.ts"

const frames = ["|", "/", "-", "\\"]
const eraseLine = "\r\u001b[2K"

function format(text: string, style: number, stream: NodeJS.WriteStream) {
  return wantsBannerStyle(stream) ? `\u001b[${style}m${text}\u001b[0m` : text
}

export function commandHeading(title: string, description: string) {
  if (!process.stdout.isTTY || process.env.CI) return
  const { stdout } = process
  stdout.write(`  ${format(title, 1, stdout)}\n  ${description}\n\n`)
}

const statusStyles = { active: 36, done: 32, warning: 33, error: 31 }

export function status(
  message: string,
  kind: keyof typeof statusStyles = "active",
  stream: NodeJS.WriteStream = process.stdout
) {
  const interactive = stream.isTTY && !process.env.CI
  const marker = interactive
    ? `  ${format("•", statusStyles[kind], stream)} `
    : ""
  stream.write(`${marker}${message}\n`)
}

export function startProgress(message: string, animate = true) {
  const { stdout, stderr } = process
  const canAnimate =
    animate &&
    wantsBannerStyle(stdout) &&
    stderr.isTTY &&
    wantsMotion() &&
    (stdout.columns ?? 80) > message.length + 4

  if (!canAnimate) {
    if (stdout.isTTY && !process.env.CI) status(message)
    return { onOutput: undefined, stop() {} }
  }

  let frame = 0
  let visible = false
  const lineEnded = { stdout: true, stderr: true }

  function clear() {
    if (!visible) return
    stdout.write(eraseLine)
    visible = false
  }

  // Only redraw on a fresh line. Leave partial lines to the child process.
  const timer = setInterval(() => {
    if (!lineEnded.stdout || !lineEnded.stderr) return
    if ((stdout.columns ?? 80) <= message.length + 4) {
      clear()
      return
    }
    stdout.write(`\r  ${format(frames[frame], 36, stdout)} ${message}`)
    visible = true
    frame = (frame + 1) % frames.length
  }, 120).unref()

  return {
    onOutput(channel: "stdout" | "stderr", chunk: Buffer) {
      clear()
      process[channel].write(chunk)
      lineEnded[channel] = chunk.at(-1) === 10
    },
    stop() {
      clearInterval(timer)
      clear()
    },
  }
}
