import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"

import { destination, type Destination } from "./destination.ts"
import { eventSchema, type UsageEvent } from "./events.ts"
import {
  disabledBy,
  installationId,
  isAutomated,
  isDebugging,
  readSettings,
  saveSettings,
} from "./settings.ts"

/** Longest a report may hold up a command or an app that is closing. */
const timeoutMs = 1_000

export const notice =
  "Def9 collects anonymous usage data, such as which commands and modules are used. See what it sends and how to turn it off at https://def9.dev/docs/telemetry"

/** Whether reports are sent, or printed while debugging. */
export function isReporting(to: Destination = destination) {
  if (disabledBy()) return false
  return isDebugging() || (to.key !== "" && !isAutomated())
}

/** Shows the notice once per computer, before anything is reported. */
export function showNotice(write: (text: string) => void) {
  if (!isReporting() || readSettings().noticed) return
  write(notice)
  saveSettings({ noticed: true })
}

/** Def9's version. Its packages are released together, so this one's will do. */
function def9Version() {
  try {
    const file = new URL("../package.json", import.meta.url)
    const { version } = JSON.parse(readFileSync(file, "utf8")) as {
      version: string
    }
    return version
  } catch {
    // A bundled app doesn't have the file.
    return "unknown"
  }
}

/** What every report says about the computer. */
function system() {
  const { bun, node } = process.versions
  return {
    def9Version: def9Version(),
    runtime: bun ? "bun" : "node",
    runtimeVersion: bun ?? node,
    os: process.platform,
    arch: process.arch,
  }
}

/**
 * Turns an event into what PostHog's batch endpoint takes. It's from this
 * computer, or from a project with a random ID of its own.
 */
export function envelope(
  event: UsageEvent,
  key: string,
  from = installationId()
) {
  const { name, properties } = eventSchema.parse(event)
  return {
    api_key: key,
    batch: [
      {
        event: name,
        uuid: randomUUID(),
        distinct_id: from,
        timestamp: new Date().toISOString(),
        properties: {
          ...system(),
          ...properties,
          // No profile of anyone, and no location from the address.
          $process_person_profile: false,
          $geoip_disable: true,
        },
      },
    ],
  }
}

/** Sends one event. It never throws, and gives up after a second. */
export async function report(
  event: UsageEvent,
  { to = destination, from }: { to?: Destination; from?: string } = {}
): Promise<void> {
  try {
    if (!isReporting(to)) return
    const body = envelope(event, to.key, from)
    if (isDebugging()) {
      const [{ event: name, distinct_id: id, properties }] = body.batch
      process.stderr.write(
        `Def9 usage data (not sent): ${JSON.stringify({ event: name, id, properties })}\n`
      )
      return
    }
    const response = await fetch(to.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    await response.body?.cancel()
  } catch {
    // Usage data is never worth an error.
  }
}
