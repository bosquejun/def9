import { z } from "zod"

import { webAddressSchema } from "../web-address.ts"
import {
  ownSignUp,
  providerProfileSchema,
  SignInProviderError,
  signInProviderSchema,
} from "./provider.ts"

const readUserSchema = providerProfileSchema.omit({ id: true })
type Claims = Record<string, unknown>
type Person = z.input<typeof readUserSchema>

const optionsSchema = z
  .strictObject({
    id: signInProviderSchema.shape.id,
    name: signInProviderSchema.shape.name,
    issuer: webAddressSchema.describe(
      "Who issues the tokens, exactly as their iss claim says it, with or without a slash at the end."
    ),
    audience: z
      .union([z.string().min(1), z.array(z.string().min(1)).min(1)])
      .describe(
        "What the tokens are for, as their aud claim says it. Tokens for anything else are refused, such as those for another app that uses the same service."
      ),
    jwksUrl: webAddressSchema
      .optional()
      .describe(
        "Where the service publishes its keys. Defaults to /.well-known/jwks.json under the issuer."
      ),
    readUser: z
      .custom<
        (
          claims: Claims,
          token: string
        ) => Person | null | Promise<Person | null>
      >((value) => typeof value === "function")
      .optional()
      .describe(
        "Says who someone new is, from the claims of their token. Return null to refuse them. Set emailVerified only when the service checked the address. Defaults to the email, email_verified and name claims."
      ),
    signUp: ownSignUp,
  })
  .describe("A service that signs people in and issues JWTs.")

const text = z.string().nullable().catch(null)

/** The claims OpenID Connect names, for a service that keeps to it. */
function readStandardClaims({ email, email_verified, name }: Claims): Person {
  return {
    email: text.parse(email),
    emailVerified: email_verified === true,
    name: text.parse(name),
  }
}

/**
 * Accepts people who signed in with a service that issues JWTs, such as Auth0
 * or Supabase. It gives the admin no button, since a token alone doesn't say
 * where to send people. For Clerk, use clerk().
 */
export function jwt(options: z.input<typeof optionsSchema>) {
  const {
    id,
    name,
    issuer,
    audience,
    signUp,
    readUser = readStandardClaims,
    jwksUrl = `${issuer.replace(/\/$/, "")}/.well-known/jwks.json`,
  } = optionsSchema.parse(options)
  return signInProviderSchema.parse({
    id,
    name,
    signUp,
    tokens: {
      ready: true,
      variables: [],
      async connect() {
        const { createTokenReader } = await import("./token-reader.ts")
        const read = createTokenReader(name, { jwksUrl, issuer, audience })
        return {
          async verify(token) {
            const valid = await read(token)
            if (!valid) return null
            return {
              id: valid.id,
              async readProfile() {
                const person = await readUser(valid.claims, token)
                if (!person) {
                  throw new SignInProviderError(
                    "code_refused",
                    "readUser() refused the token"
                  )
                }
                return { ...readUserSchema.parse(person), id: valid.id }
              },
            }
          },
        }
      },
    },
  } satisfies z.input<typeof signInProviderSchema>)
}
