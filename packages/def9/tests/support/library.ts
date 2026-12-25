import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  mutation,
  query,
  successOutput,
} from "@def9/core"
import type { CacheProvider, CacheStore, LogRecord } from "@def9/core/adapters"
import {
  createApp,
  defineCache,
  defineHandlers,
  defineService,
  type CacheDefinition,
  type CacheKey,
  type ServiceCache,
} from "@def9/core/server"
import { z } from "zod"

export const library = defineModule({
  id: "library",
  contract: defineContract({
    operations: {
      count: query({
        auth: "public",
        input: z.object({ shelf: z.string() }),
        output: z.object({ books: z.number() }),
      }),
      changed: mutation({
        auth: "public",
        input: z.object({ shelf: z.string() }),
        output: successOutput,
      }),
    },
  }),
})

export const counts = defineCache(library, {
  name: "counts",
  value: z.object({ books: z.number() }),
  ttl: "1m",
})

/** A store that tests can look into, and break. */
export function spyStore(overrides: Partial<CacheStore> = {}) {
  const values = new Map<string, string>()
  const ttls: number[] = []
  const store: CacheStore = {
    get: (key) => values.get(key),
    set(key, value, ttlMs) {
      values.set(key, value)
      ttls.push(ttlMs)
    },
    delete: (key) => void values.delete(key),
    ...overrides,
  }
  const provider: CacheProvider = { open: () => store }
  return { values, ttls, provider }
}

type LibraryCache = ServiceCache<typeof library>

/** Starts the library, with its cache in reach of the test. */
export async function startLibrary(
  options: { store?: CacheProvider; prefix?: string } = {}
) {
  const logs: LogRecord[] = []
  const state = { books: 1, loads: 0 }
  let cache!: LibraryCache
  const service = defineService(library, {
    setup(context) {
      cache = context.cache
      return {
        count: (shelf: string) =>
          context.cache.remember(counts, shelf, () => {
            state.loads++
            return { books: state.books }
          }),
        changed: (shelf: string) => context.cache.delete(counts, shelf),
      }
    },
  })
  const app = createApp(
    defineConfig({
      logger: defineLogger({ write: (record) => void logs.push(record) }),
      cache: { store: options.store, prefix: options.prefix },
      modules: [library],
    }),
    defineHandlers(library, {
      count: ({ input, use }) => use(service).count(input.shelf),
      changed: async ({ input, use }) => {
        await use(service).changed(input.shelf)
        return { success: true }
      },
    })
  )
  await app.start()
  const api = app.api(library).asSystem("test")
  const count = async (shelf = "a") => (await api.count({ shelf })).data.books
  await count("warm-up")
  state.loads = 0
  return {
    app,
    logs,
    state,
    count,
    changed: (shelf = "a") => api.changed({ shelf }),
    cache,
    remember: <Value extends z.ZodType>(
      definition: CacheDefinition<typeof library, Value>,
      key: CacheKey,
      load: () => z.output<Value> | Promise<z.output<Value>>
    ) => cache.remember(definition, key, load),
  }
}
