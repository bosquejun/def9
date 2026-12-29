import {
  crud,
  defineContract,
  defineEntity,
  defineModule,
  definePermissions,
  mutation,
  query,
  resource,
  successOutput,
} from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"
import {
  defineHandlers,
  defineModel,
  defineResourcePolicy,
} from "@def9/core/server"
import { z } from "zod"

/** Text an unexpected error carries, which only the log may show. */
export const internalDetail = "connect to db-7.internal failed"
/** A column the entity doesn't declare, so no response may show it. */
export const hiddenValue = "hidden-column-value"

const Note = defineEntity({
  schema: {
    body: z.string(),
    stars: z.number().int().default(0),
    ownerId: z.string(),
  },
  idPrefix: "nte",
})

const permissions = definePermissions({
  moderate: { description: "Read and remove anyone's notes" },
  archive: crud("archived notes"),
  board: { description: "Read the notice board", visitors: true },
})

/** A module with every kind of route: public, signed-in, permission, and owned. */
export const notes = defineModule({
  id: "notes",
  contract: defineContract({
    entity: Note,
    permissions,
    operations: {
      items: resource(Note, {
        path: "/",
        readOnly: ["stars"],
        ownedBy: "ownerId",
      }),
      archive: resource(Note, {
        path: "/archive",
        auth: permissions.archive,
        readOnly: ["ownerId"],
        operations: ["list", "get", "update", "remove"],
      }),
      about: query({
        path: "/about",
        auth: "public",
        input: z.object({}),
        output: z.object({ version: z.string() }),
      }),
      board: query({
        path: "/board",
        auth: permissions.board,
        input: z.object({}),
        output: z.object({ reader: z.string().nullable() }),
      }),
      purge: mutation({
        path: "/purge",
        auth: permissions.moderate,
        input: z.object({ confirm: z.literal("purge") }),
        output: successOutput,
      }),
      fail: query({
        path: "/fail",
        auth: "public",
        input: z.object({}),
        output: successOutput,
      }),
    },
  }),
  migrations: async () => ({
    default: {
      "0001_init": {
        async up(db) {
          await db.schema
            .createTable("notes")
            .$call(addEntityColumns)
            .addColumn("body", "text", (column) => column.notNull())
            .addColumn("stars", "integer", (column) => column.notNull())
            .addColumn("ownerId", "text", (column) => column.notNull())
            .addColumn("hidden", "text", (column) => column.notNull())
            .execute()
        },
      } satisfies Migration,
    },
  }),
})

const model = defineModel(notes, {
  columns: { hidden: z.string().default(hiddenValue) },
})

const policy = defineResourcePolicy(notes, "items", {
  scope: async ({ authUser, can }) =>
    (await can(permissions.moderate)) ? true : { ownerId: authUser.id },
  can: { update: ({ row, authUser }) => row.ownerId === authUser.id },
})

export const noteHandlers = defineHandlers(notes, {
  items: { model, policy },
  archive: { model },
  // The extra field stands in for a handler that returns too much.
  about: () => ({ version: "1", hidden: hiddenValue }),
  board: ({ authUser }) => ({ reader: authUser?.id ?? null }),
  purge: () => ({ success: true }),
  fail: () => {
    throw new Error(internalDetail)
  },
})
