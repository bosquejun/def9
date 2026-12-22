import {
  defineContract,
  defineEntity,
  definePermissions,
  query,
  resource,
} from "@def9/core"
import { z } from "zod"

export const permissions = definePermissions({
  bookmarks: {
    readAll: { label: "Read all", description: "See everyone's bookmarks" },
  },
})

export const Bookmark = defineEntity({
  idPrefix: "bmk",
  schema: {
    url: z.url({
      protocol: /^https?$/,
      error: "Enter a full http or https address",
    }),
    title: z
      .string()
      .min(1, "Enter a title")
      .max(200, "Keep the title to 200 characters or fewer"),
    ownerId: z.string(),
  },
})

export const contract = defineContract({
  entity: Bookmark,
  permissions,
  operations: {
    items: resource(Bookmark, {
      path: "/",
      ownedBy: "ownerId",
      operations: ["list", "get", "create", "remove"],
    }),
    listAll: query({
      path: "/all",
      description: "Everyone's bookmarks, newest first.",
      auth: permissions.bookmarks.readAll,
      paginate: true,
    }),
  },
})
