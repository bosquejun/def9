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

/** What someone calls themselves. */
export const displayName = z
  .string()
  .trim()
  .min(1, "Enter your name")
  .max(100, "Use at most 100 characters")

export const recordId = z.string().min(1)

/** Lets someone new in while the app's sign-up is turned off. */
export const invite = z
  .string()
  .min(1)
  .max(200)
  .optional()
  .describe(
    "An open invite, such as the token of one to an organization. It lets one person create an account while sign-up is turned off, and stays open for them to accept."
  )
