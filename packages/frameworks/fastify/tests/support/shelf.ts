import {
  crud,
  defineConfig,
  defineContract,
  defineEntity,
  defineLogger,
  defineModule,
  definePermissions,
  resource,
} from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineResourcePolicy,
  defineServerModule,
} from "@def9/core/server"
import { sqlite } from "@def9/sqlite"
import { z } from "zod"

const Item = defineEntity({
  schema: {
    title: z.string(),
    votes: z.number().int().default(0),
    ownerId: z.string(),
  },
  idPrefix: "itm",
})

const permissions = definePermissions({
  moderate: { description: "Change anyone's items" },
  tags: crud("tags"),
})

export const shelf = defineModule({
  id: "shelf",
  contract: defineContract({
    entity: Item,
    naming: { plural: "shelves" },
    permissions,
    operations: {
      items: resource(Item, { readOnly: ["votes"], ownedBy: "ownerId" }),
      tags: resource(Item, {
        auth: permissions.tags,
        operations: ["list", "create"],
      }),
    },
  }),
  migrations: async () => ({
    default: {
      "0001_init": {
        async up(db) {
          await db.schema
            .createTable("shelves")
            .$call(addEntityColumns)
            .addColumn("title", "text", (column) => column.notNull())
            .addColumn("votes", "integer", (column) => column.notNull())
            .addColumn("ownerId", "text", (column) => column.notNull())
            .addColumn("secret", "text")
            .execute()
        },
      } satisfies Migration,
    },
  }),
})

const model = defineModel(shelf, {
  columns: { secret: z.string().nullable().default("hidden") },
})

/** Shared items are readable by everyone in the scope, but only owners change theirs. */
const policy = defineResourcePolicy(shelf, "items", {
  async scope({ authUser, actor, can }) {
    if (actor.kind === "system" || (await can(permissions.moderate)))
      return true
    return authUser.id === "nobody"
      ? false
      : { ownerId: [authUser.id, "shared-owner"] }
  },
  can: {
    update: ({ row, authUser }) => row.ownerId === authUser.id,
    remove: async ({ row, authUser, can }) =>
      row.ownerId === authUser.id || (await can(permissions.moderate)),
  },
})

/** Starts the shelf on in-memory SQLite. The authorization header names the caller. */
export async function startShelf(grants: Record<string, string[]> = {}) {
  const app = createApp(
    defineConfig({
      logger: defineLogger({ write() {} }),
      database: sqlite({ filename: ":memory:" }),
      modules: [
        defineServerModule(shelf, {
          auth: {
            resolve: ({ authorization }) =>
              authorization ? { id: authorization } : null,
            hasPermission: ({ id }, name) =>
              grants[id]?.includes(name) ?? false,
          },
        }),
      ],
    }),
    defineHandlers(shelf, { items: { model, policy }, tags: { model } })
  )
  await app.start()
  return app
}
