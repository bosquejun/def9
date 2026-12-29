import {
  defineContract,
  defineEntity,
  definePermissions,
  mutation,
  query,
} from "@def9/core"
import { z } from "zod"

export const permissions = definePermissions({
  publish: { description: "Publish a release" },
})

export const Release = defineEntity({
  schema: { title: z.string(), notes: z.string() },
  idPrefix: "rel",
})

export const contract = defineContract({
  naming: { singular: "release", plural: "releases" },
  entity: Release,
  permissions,
  operations: {
    listReleases: query({
      path: "/",
      auth: "public",
      description: "Every release, newest first.",
      input: z.object({}),
      output: z.array(Release),
    }),
    publishRelease: mutation({
      path: "/",
      auth: permissions.publish,
      description: "Add a release to the public changelog.",
      input: z.object({
        title: z
          .string()
          .trim()
          .min(1, "Enter a title")
          .max(100, "Use at most 100 characters"),
        notes: z
          .string()
          .trim()
          .min(1, "Say what changed")
          .max(2000, "Use at most 2,000 characters"),
      }),
      output: Release,
    }),
  },
})
