import { defineEntity } from "def9"
import { z } from "zod"

/** A user stored by the auth module. */
export const User = defineEntity({
  schema: {
    email: z.email(),
    name: z.string().min(1).max(100).nullable().default(null),
  },
  idPrefix: "usr",
})

export const Session = z.object({
  user: User,
  roles: z.array(z.string().min(1)),
})

export const email = z
  .email()
  .max(254)
  .transform((value) => value.toLowerCase())
  .describe("Email address. Def9 compares it case-insensitively.")
export const password = z.string().min(1).max(128).describe("Account password.")

export const recordId = z.string().min(1)
