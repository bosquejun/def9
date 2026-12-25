import { z } from "zod"

/** What a provider says about the person who signed in there. */
export const providerProfileSchema = z.object({
  /** The provider's own ID for the account. An email address can move to someone else. */
  id: z.string().min(1).max(255),
  email: z.string().nullable(),
  /** Whether the provider checked that the address belongs to the person. */
  emailVerified: z.boolean(),
  name: z.string().nullable(),
})
export type ProviderProfile = z.output<typeof providerProfileSchema>

/** What a provider does for a sign-in. */
export type SignInProviderClient = {
  /** The provider's page where the person agrees to sign in. */
  authorizationUrl(request: {
    returnTo: string
    state: string
    codeChallenge: string
    nonce: string
  }): string

  /** Exchanges the code the person came back with for who they are. */
  readProfile(request: {
    returnTo: string
    code: string
    codeVerifier: string
    nonce: string
  }): Promise<ProviderProfile>
}

/**
 * Where people can have an account to sign in with. The value is light, since
 * the config carries it. `connect` loads the rest the first time it's needed.
 */
export const signInProviderSchema = z
  .strictObject({
    id: z
      .string()
      .regex(/^[a-z][a-z0-9-]*$/, "Expected an ID in lowercase, such as google")
      .max(30),
    name: z.string().min(1).describe("What people see, such as Google."),
    ready: z
      .boolean()
      .describe("Whether it has a client ID and secret, so people can use it."),
    variables: z
      .array(z.string())
      .describe("The environment variables to name when one is missing."),
    connect: z.custom<() => Promise<SignInProviderClient>>(
      (value) => typeof value === "function"
    ),
  })
  .describe("Lets people sign in with an account they have elsewhere.")
export type SignInProvider = z.output<typeof signInProviderSchema>

/** Why a provider didn't say who someone is. */
export class SignInProviderError extends Error {
  override name = "SignInProviderError"
  /**
   * `code_refused` when starting again helps, because the code is used up or
   * too old. `email_not_verified` when the provider wants that first.
   */
  readonly reason: "code_refused" | "email_not_verified" | "unavailable"
  /** What an operator needs to know about it, without anyone's data. */
  readonly facts: Record<string, unknown>

  constructor(
    reason: SignInProviderError["reason"],
    message: string,
    {
      facts = {},
      cause,
    }: { facts?: Record<string, unknown>; cause?: unknown } = {}
  ) {
    super(message, { cause })
    this.reason = reason
    this.facts = facts
  }
}
