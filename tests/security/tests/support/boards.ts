import {
  defineContract,
  defineEntity,
  defineModule,
  resource,
} from "@def9/core"
import {
  addEntityColumns,
  addTenantColumn,
  type Migration,
} from "@def9/core/migrations"
import { z } from "zod"

const Board = defineEntity({
  schema: { title: z.string() },
  idPrefix: "brd",
})

/** An app's own module that keeps records for each organization. */
export const boards = defineModule({
  id: "boards",
  contract: defineContract({
    entity: Board,
    operations: {
      items: resource(Board, {
        path: "/",
        tenant: "required",
      }),
    },
  }),
  migrations: async () => ({
    default: {
      "0001_init": {
        async up(db) {
          await db.schema
            .createTable("boards")
            .$call(addEntityColumns)
            .$call(addTenantColumn)
            .addColumn("title", "text", (column) => column.notNull())
            .execute()
          await db.schema
            .createIndex("boards_tenantId_index")
            .on("boards")
            .column("tenantId")
            .execute()
        },
      } satisfies Migration,
    },
  }),
  server: () => import("./board-handlers.ts"),
})
