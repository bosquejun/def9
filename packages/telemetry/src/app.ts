import {
  builtInModules,
  type BuiltInModule,
  type ScreenOwner,
  type UsageEvent,
} from "./events.ts"
import { markReported, projectId } from "./project.ts"
import { isReporting, report, showNotice } from "./report.ts"

const dayMs = 24 * 60 * 60 * 1000

/** Screens opened since the last report. Only totals, so no visit can be told apart. */
const screens = new Map<ScreenOwner, number>()

/** Adds one to how often a module's admin screens were opened. */
export function countScreen(owner: ScreenOwner) {
  if (isReporting()) screens.set(owner, (screens.get(owner) ?? 0) + 1)
}

const isBuiltIn = (id: string): id is BuiltInModule =>
  (builtInModules as readonly string[]).includes(id)

/** The running apps that wait for, or have, an admin's choice. */
const waiting = new Set<() => void>()

/**
 * Reports the app at once, after its admin agreed to share usage data. What was
 * counted under an earlier choice is dropped.
 */
export function appAgreed() {
  screens.clear()
  for (const start of waiting) start()
}

/**
 * Reports a started app now, and once a day while it runs. Nothing waits for
 * the reports, except `close()`, for a second at most.
 *
 * With `readReporter`, the app's admin decides, so there's no notice. It's
 * asked before every report, because the choice can change on another server,
 * and nothing is sent while it resolves with undefined. Without it, the app
 * reports under the ID of the project in `root`.
 */
export function reportApp(app: {
  root: string
  moduleIds: readonly string[]
  write: (text: string) => void
  readReporter?: (() => Promise<string | undefined>) | undefined
}): { close(): Promise<void> } {
  if (!isReporting()) return { close: async () => {} }
  const { root, readReporter } = app
  if (!readReporter) showNotice(app.write)
  const environment =
    process.env.NODE_ENV === "production" ? "production" : "development"
  const modules = app.moduleIds.filter(isBuiltIn)

  /** Whether a report is due is only asked once the app may send it. */
  async function send(event: UsageEvent, isDue = () => true) {
    const from = readReporter
      ? // An unreadable choice isn't a yes.
        await readReporter().catch(() => undefined)
      : projectId(root)
    if (from && isDue()) await report(event, { from })
  }
  const sendApp = (
    name: "app started" | "app running",
    isDue?: () => boolean
  ) =>
    send(
      {
        name,
        properties: {
          environment,
          modules,
          customModules: app.moduleIds.length - modules.length,
        },
      },
      isDue
    )
  async function sendScreens() {
    if (!screens.size) return
    const counts = Object.fromEntries(screens)
    screens.clear()
    await send({
      name: "admin used",
      properties: { environment, screens: counts },
    })
  }

  /** In development every change restarts the app, so one report a day is enough. */
  const sendStart = ({ agreed = false } = {}) =>
    sendApp("app started", () => {
      if (environment === "production") return true
      const reported = markReported(root)
      return agreed || !reported
    })
  void sendStart()
  const timer = setInterval(() => {
    void sendApp("app running")
    void sendScreens()
  }, dayMs)
  timer.unref()
  const start = () => void sendStart({ agreed: true })
  waiting.add(start)
  return {
    async close() {
      clearInterval(timer)
      waiting.delete(start)
      await sendScreens()
    },
  }
}
