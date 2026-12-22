import { defineEntity } from "@def9/core"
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
  .email("Enter a valid email address")
  .max(254)
  .transform((value) => value.toLowerCase())
  .describe("Email address. Def9 compares it case-insensitively.")
export const password = z
  .string()
  .min(1, "Enter a password")
  .max(128, "Use at most 128 characters")
  .describe("Account password.")

export const recordId = z.string().min(1)
