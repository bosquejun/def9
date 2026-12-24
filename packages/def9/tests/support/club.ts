import {
  before,
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  definePermissions,
  mutation,
  query,
  type AppConfig,
} from "@def9/core"
import type { LogRecord } from "@def9/core/adapters"
import {
  createApp,
  defineHandlers,
  defineServerModule,
  type AdditionHandlers,
} from "@def9/core/server"
import { z } from "zod"

const permissions = definePermissions({ join: { description: "Join" } })
const Member = z.object({ name: z.string() })

/** A module that extensions add to. */
export const club = defineModule({
  id: "club",
  contract: defineContract({
    permissions,
    operations: {
      join: mutation({
        auth: permissions.join,
        input: z.object({ name: z.string().trim().min(1) }),
        output: Member,
      }),
      members: query({
        auth: "public",
        input: z.object({}),
        output: z.array(Member),
      }),
    },
  }),
})

/** A module that reaches the club through its own operation. */
export const desk = defineModule({
  id: "desk",
  contract: defineContract({
    operations: {
      signUp: mutation({ input: z.object({}), output: Member }),
    },
  }),
})

/** An extension with code before the club's `join`. */
export const limits = defineModule({
  id: "limits",
  contract: defineContract({ operations: {} }),
  adds: { size: before(club, "join") },
})

export type SizeStep = AdditionHandlers<typeof limits>["size"]

export const ada = { id: "ada" }

/** The club's config, where everyone but `eve` may join. */
export function clubConfig(
  extensions: AppConfig["modules"],
  logs: LogRecord[] = []
) {
  return defineConfig({
    logger: defineLogger({ write: (record) => void logs.push(record) }),
    modules: [
      defineServerModule(club, {
        auth: {
          resolve: ({ authorization }) =>
            authorization ? { id: authorization } : null,
          hasPermission: ({ id }) => id !== "eve",
        },
      }),
      desk(),
      ...extensions,
    ],
  })
}

/** Handlers of the club and the desk, on a list of members in memory. */
export function clubHandlers(members: string[] = []) {
  return [
    defineHandlers(club, {
      join({ input }) {
        members.push(input.name)
        return { name: input.name }
      },
      members: () => members.map((name) => ({ name })),
    }),
    defineHandlers(desk, {
      signUp: async ({ api, authUser }) =>
        (await api(club).join({ name: authUser.id })).data,
    }),
  ]
}

/** Starts the club with one extension, whose code before `join` is `size`. */
export async function startClub(size: SizeStep) {
  const members: string[] = []
  const logs: LogRecord[] = []
  const app = createApp(
    clubConfig([limits()], logs),
    ...clubHandlers(members),
    defineHandlers(limits, {}, { adds: { size } })
  )
  await app.start()
  return { app, members, logs, join: app.api(club).as(ada).join }
}
