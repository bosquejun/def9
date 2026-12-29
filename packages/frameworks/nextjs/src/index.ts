import type { Module } from "@def9/core"
import { bindOperations, listOperations } from "@def9/core/adapters"
import type {
  ActorApi,
  AppConfig,
  InstalledModule,
  ModuleApi,
  PublicApi,
} from "@def9/core/server"
import { errorResponse } from "@def9/http"
import { io } from "next/cache"
import { unstable_rethrow } from "next/navigation"

import { ownError } from "./errors.ts"
import { isRendering, remember } from "./request-memory.ts"
import {
  logFailedStart,
  offerConfig,
  withRunning,
  type Running,
} from "./running.ts"
import { checkOrigin, currentCaller } from "./visitor.ts"

/** A module's operations, called as whoever sent the current request, or as someone the code names. */
export type VisitorApi<Definition extends Module> = ModuleApi<Definition> &
  ActorApi<Definition>

type Answer = { data: unknown; meta: never }
type Call = (input: unknown) => Promise<Answer>

/** Finds `items.list` in a module's operations. */
function pick(api: object, name: string) {
  return name
    .split(".")
    .reduce<unknown>(
      (level, key) => (level as Record<string, unknown>)[key],
      api
    ) as Call
}

/**
 * Keeps an uncached read out of what Next.js prerenders, whichever database it
 * uses, so its services may also read the clock. It does nothing in a cached
 * function.
 */
async function beforeRead() {
  try {
    await io()
  } catch (error) {
    unstable_rethrow(error)
    // Next.js refuses it in an after() that a page started, where nothing is
    // prerendered any more.
    if (isRendering()) throw error
  }
}

function rememberKey(who: string, operation: string, input: unknown) {
  try {
    return JSON.stringify([who, operation, input])
  } catch {
    return undefined
  }
}

/**
 * Creates the object an app's pages, actions and Route Handlers use. Def9
 * starts when one of them first needs it.
 */
export function createDef9<const Config extends AppConfig>(config: Config) {
  offerConfig(config)

  function bind<Definition extends Module>(
    module: Definition,
    who: string,
    select: (running: Running, operation: string) => Promise<object> | object
  ) {
    const listing = listOperations(module.id, module.contract)
    return bindOperations(module, async (name, input) => {
      const operation = `${module.id}.${name}`
      const run = async () => {
        try {
          return await withRunning(async (running) =>
            pick(await select(running, operation), name)(input)
          )
        } catch (error) {
          throw ownError(error)
        }
      }
      if (listing.operationMethod(name) === "GET") {
        await beforeRead()
        const key = rememberKey(who, operation, input)
        return key === undefined ? run() : remember(key, run)
      }
      if (isRendering()) {
        throw new Error(
          `${operation} changes data, so a page can't call it while it renders. Call it in a Server Action or a Route Handler.`
        )
      }
      return run()
    })
  }

  function api<Definition extends InstalledModule<Config>>(
    module: Definition
  ): VisitorApi<Definition> {
    const allowedOrigins = config.security?.allowedOrigins ?? []
    const { id, contract }: Module = module
    const listing = listOperations(id, contract)
    const asVisitor = bind(module, "visitor", async (running, operation) => {
      const name = operation.slice(id.length + 1)
      if (listing.operationMethod(name) !== "GET") {
        await checkOrigin(running, operation, allowedOrigins)
      }
      return (await currentCaller(running, operation)).api(module)
    })
    const actors: ActorApi<Definition> = {
      asPublic: () =>
        bind(module, "public", ({ app }) =>
          app.api(module as never).asPublic()
        ) as unknown as PublicApi<Definition>,
      as: (user) =>
        bind(module, JSON.stringify(["user", user]), ({ app }) =>
          app.api(module as never).as(user)
        ),
      asSystem: (reason) =>
        bind(module, JSON.stringify(["system", reason]), ({ app }) =>
          app.api(module as never).asSystem(reason)
        ),
    }
    return Object.freeze({ ...asVisitor, ...actors })
  }

  async function handle(request: Request) {
    let started = false
    try {
      return await withRunning(({ host, connection }) => {
        started = true
        return host(request, connection(request.headers))
      })
    } catch (error) {
      if (started) throw error
      unstable_rethrow(error)
      logFailedStart(error)
      return errorResponse(
        503,
        "UNAVAILABLE",
        "The app can't serve requests right now."
      )
    }
  }

  return Object.freeze({
    /**
     * An installed module's operations. They run as whoever sent the current
     * request. `.asPublic()` runs the ones open to everyone as nobody, so that
     * their results can be cached. `.as(user)` and `.asSystem(reason)` are for
     * code outside a request.
     */
    api,
    /** What `src/app/api/[...path]/route.ts` exports to serve the API. */
    handlers: Object.freeze({
      GET: handle,
      POST: handle,
      PUT: handle,
      PATCH: handle,
      DELETE: handle,
      OPTIONS: handle,
    }),
  })
}
