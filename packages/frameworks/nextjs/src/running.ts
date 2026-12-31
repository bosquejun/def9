import type { FrameworkProvider } from "@def9/core/adapters"
import { createApp, createLogger, type AppConfig } from "@def9/core/server"
import { createFetchHost, type FetchHost } from "@def9/http"

import { createConnectionReader } from "./connection.ts"
import { readDevelopToken } from "./develop-token.ts"
import { readSettings, type NextjsSettings } from "./options.ts"

type App = ReturnType<typeof createApp>

/** A started app, and what serves its API. */
export type Running = {
  app: App
  settings: NextjsSettings
  host: FetchHost
  connection: ReturnType<typeof createConnectionReader>
}

/**
 * A config, and the `start` of the copy that made it. The core only accepts
 * declarations of its own copy, so no other one can start this config.
 */
type Offer = { config: AppConfig; start: typeof start }

type Slot = { config: AppConfig; started: Promise<Running>; calls: number }

/**
 * Next.js loads the app's file several times in one process, for pages, for
 * Route Handlers and after an edit. The copies share this through `globalThis`.
 */
type Shared = { offer?: Offer; slot?: Slot; retired: Set<Slot> }

const key = Symbol.for("def9.nextjs")
const globals = globalThis as { [key]?: Shared }
const shared = (globals[key] ??= { retired: new Set() })

const developing = process.env.NODE_ENV === "development"
const building = process.env.NEXT_PHASE === "phase-production-build"

/**
 * Remembers the config to start with. In development the newest wins, because
 * Next.js runs the file again after an edit. In production every copy is the
 * same code, so the first one stays.
 */
export function offerConfig(config: AppConfig) {
  readSettings(config.framework)
  if (developing || !shared.offer) shared.offer = { config, start }
}

async function start(config: AppConfig): Promise<Running> {
  const settings = readSettings(config.framework)
  const onVercel = Boolean(process.env.VERCEL)
  const connection = createConnectionReader({ ...settings, onVercel })
  let host: FetchHost | undefined
  const framework: FrameworkProvider = {
    onDemand: true,
    developToken: developing ? readDevelopToken() : undefined,
    env: config.framework?.env,
    create(context) {
      if (!context) throw new Error("Expected the app's context")
      return {
        mount(modules) {
          host = createFetchHost(modules, {
            ...context,
            ...settings,
            // `next dev` is for this computer, so a site that points its own
            // name at it gets no answer.
            listenHost:
              developing && !settings.trustProxy.length
                ? "localhost"
                : undefined,
          })
        },
        // Next.js already listens, and its address isn't known here.
        start: () => "",
        close() {},
      }
    },
  }
  const app = createApp({
    ...config,
    url: publicAddress(config),
    framework,
    // A build renders pages, but the work it queues belongs to the running app.
    jobs: building ? { ...config.jobs, worker: false } : config.jobs,
  })
  await app.start()
  if (!host) throw new Error("Def9 started without its API")
  if (
    process.env.NODE_ENV === "production" &&
    !building &&
    !onVercel &&
    !settings.trustProxy.length
  ) {
    app.logger.warn(
      "Def9: rate limits by address count all visitors together, because Next.js passes on whatever address a caller claims. Name the proxy in front of the app with DEF9_TRUST_PROXY."
    )
  }
  return { app, settings, host, connection }
}

/**
 * Where the links that the app logs point to. `next dev` runs on this computer
 * and sets PORT, so nobody has to configure the address there.
 */
function publicAddress(config: AppConfig) {
  const address = config.url ?? process.env.DEF9_APP_URL
  const { PORT: port } = process.env
  if (address || !developing || !port) return config.url
  return `http://localhost:${port}`
}

/** Closes an app that an edit replaced, once the calls it's serving are done. */
function closeWhenIdle(slot: Slot) {
  if (slot.calls || !shared.retired.delete(slot)) return
  slot.started
    .then(({ app }) => app.close())
    .catch((err: unknown) =>
      createLogger(slot.config.logger).warn(
        "Def9: the version of the app before your last edit didn't stop cleanly.",
        { err }
      )
    )
}

function currentSlot() {
  const { offer, slot } = shared
  if (!offer) throw new Error("Call createDef9() before using Def9")
  const { config } = offer
  if (slot?.config === config) return slot
  const next: Slot = { config, started: offer.start(config), calls: 0 }
  shared.slot = next
  if (slot) {
    shared.retired.add(slot)
    closeWhenIdle(slot)
  }
  next.started.catch(() => {
    // The next request tries again.
    if (shared.slot === next) shared.slot = undefined
  })
  return next
}

/** Runs `use` with the started app, starting it first when nothing has yet. */
export async function withRunning<Result>(
  use: (running: Running) => Promise<Result>
) {
  const slot = currentSlot()
  slot.calls++
  try {
    return await use(await slot.started)
  } finally {
    slot.calls--
    closeWhenIdle(slot)
  }
}

/** Reports why the app couldn't start, where there's no app to log it. */
export function logFailedStart(err: unknown) {
  createLogger(shared.offer?.config.logger).error(
    "Def9: the app couldn't start",
    {
      err,
    }
  )
}
