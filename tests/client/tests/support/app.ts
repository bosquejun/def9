import type { TestContext } from "node:test"

import auth, { bearer, session, type AuthOptions } from "@def9/auth"
import { contract as authContract } from "@def9/auth/contract"
import { createClient } from "@def9/client"
import {
  Def9Error,
  defineConfig,
  defineContract,
  defineEntity,
  defineLogger,
  defineModule,
  error,
  mutation,
  query,
  resource,
  webhook,
} from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineService,
} from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { testDatabase } from "@def9/test-support"
import { z } from "zod"

const Book = defineEntity({
  schema: { title: z.string(), pages: z.number().int().default(1) },
  idPrefix: "bok",
})

const reviewSchema = { text: z.string() }
const Review = defineEntity({ schema: reviewSchema, idPrefix: "rev" })
const SignedReview = defineEntity({
  schema: { ...reviewSchema, authorId: z.string() },
  idPrefix: "rev",
})

/** Every kind of value a URL can carry. */
const filters = z.object({
  text: z.string().optional(),
  count: z.number().optional(),
  exact: z.boolean().optional(),
  tags: z.array(z.string()).optional(),
  sizes: z.array(z.number()).optional(),
  level: z.union([z.literal("all"), z.literal(5)]).optional(),
  after: z.coerce.date().optional(),
})

export const contract = defineContract({
  naming: { plural: "libraries" },
  entity: Book,
  errors: {
    ON_LOAN: error({
      kind: "conflict",
      message: "The book is on loan",
      details: z.object({ until: z.date() }),
    }),
  },
  operations: {
    books: resource(Book, { auth: "public" }),
    // The same rows, without and with who wrote them.
    reviews: resource(Review, { ownedBy: "authorId" }),
    signedReviews: resource(SignedReview, { ownedBy: "authorId" }),
    echo: query({
      auth: "public",
      input: filters,
      output: z.object({ received: z.string(), at: z.date() }),
    }),
    lend: mutation({
      path: "/loans/{id}",
      auth: "public",
      input: z.object({ id: z.string(), days: z.int().optional() }),
      output: z.object({ id: z.string(), days: z.int().nullable() }),
      errors: ["ON_LOAN"],
    }),
    fail: query({
      auth: "public",
      input: z.object({}),
      output: z.object({}),
    }),
    order: mutation({
      idempotent: true,
      input: z.object({ title: z.string() }),
      output: Book,
      errors: ["ON_LOAN"],
    }),
    returned: webhook({ headers: ["post-signature"] }),
    limited: mutation({
      auth: "public",
      rateLimit: { max: 1, window: "1m", by: "ip" },
      input: z.object({}),
      output: z.object({}),
    }),
  },
})

const library = defineModule({
  id: "library",
  contract,
  migrations: async () => ({
    default: {
      "0001_init": {
        async up(db) {
          await db.schema
            .createTable("libraries")
            .$call(addEntityColumns)
            .addColumn("title", "text", (column) => column.notNull())
            .addColumn("pages", "integer", (column) => column.notNull())
            .execute()
          await db.schema
            .createTable("library__reviews")
            .$call(addEntityColumns)
            .addColumn("text", "text", (column) => column.notNull())
            .addColumn("authorId", "text", (column) => column.notNull())
            .execute()
        },
      } satisfies Migration,
    },
  }),
})
const model = defineModel(library)
const reviews = defineModel(library, {
  name: "reviews",
  primaryKey: { column: "id", prefix: "rev" },
  schema: SignedReview,
})
const shelf = defineService(library, {
  setup: ({ model: access }) => access(model),
})
const loanEnd = new Date("2030-01-02T03:04:05.000Z")

const handlers = defineHandlers(library, {
  books: { model },
  reviews: { model: reviews },
  signedReviews: { model: reviews },
  echo: ({ input }) => ({ received: JSON.stringify(input), at: loanEnd }),
  lend({ input, error }) {
    if (input.id === "taken") throw error("ON_LOAN", { until: loanEnd })
    return { id: input.id, days: input.days ?? null }
  },
  fail() {
    throw new Error("internal detail")
  },
  order({ use, input, error }) {
    if (input.title === "taken") throw error("ON_LOAN", { until: loanEnd })
    return use(shelf).create({ title: input.title })
  },
  returned: () => ({ success: true }),
  limited: () => ({}),
})

const password = "a long enough password"
const setupToken = "setup-token-for-the-client-tests-only"

/**
 * Serves a real app on its own port, with a client for it. `through` gives the
 * client another address, such as that of a proxy in between.
 */
export async function startLibrary(
  t: TestContext,
  {
    through = async (address) => address,
    signInWith,
  }: {
    through?: (address: string) => Promise<string>
    signInWith?: AuthOptions["signInWith"]
  } = {}
) {
  const app = createApp(
    defineConfig({
      framework: fastify({ port: 0 }),
      database: testDatabase(),
      logger: defineLogger({ write() {} }),
      modules: [
        auth({ strategies: [session(), bearer()], signInWith, setupToken }),
        library(),
      ],
    }),
    handlers
  )
  t.after(() => app.close())
  const listening = await app.start()
  if (!listening) throw new Error("Expected the app to listen")
  const address = await through(listening)

  const requests: string[] = []
  let cookie = ""
  const modules = { library: contract, auth: authContract }
  const api = createClient({
    modules,
    baseUrl: address,
    // Node's fetch keeps no cookies, so this stands in for the browser.
    async fetch(url, init) {
      const headers = new Headers(init?.headers)
      if (cookie) headers.set("cookie", cookie)
      requests.push(`${init?.method} ${String(url).slice(address.length)}`)
      const response = await fetch(url, { ...init, headers })
      cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie
      return response
    },
  })
  return {
    address,
    api,
    modules,
    /** The library's operations, called in process. */
    local: app.api(library).asSystem("compare"),
    /** The method and path of each request, in order. */
    requests,
    setUpAdmin: () =>
      api.auth.completeSetup({
        token: setupToken,
        email: "admin@example.test",
        password,
      }),
  }
}

/** The `Def9Error` that a call fails with. */
export async function failure(call: Promise<unknown>) {
  try {
    await call
  } catch (error) {
    if (error instanceof Def9Error) return error
    throw error
  }
  throw new Error("Expected the call to fail")
}
