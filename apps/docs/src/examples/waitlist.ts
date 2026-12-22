import {
  defineContract,
  defineEntity,
  definePermissions,
  mutation,
  query,
  successOutput,
} from "@def9/core"
import { z } from "zod"

const email = z.email("Enter a valid email address")

const permissions = definePermissions({
  read: { description: "View waitlist addresses" },
})

export const waitlist = defineContract({
  permissions,
  entity: defineEntity({ schema: { email } }),
  operations: {
    join: mutation({
      path: "/join",
      auth: "public",
      rateLimit: { max: 10, window: "1m", by: "ip" },
      input: z.object({ email }),
      output: successOutput,
    }),
    list: query({
      path: "/",
      auth: permissions.read,
      paginate: true,
    }),
  },
})
