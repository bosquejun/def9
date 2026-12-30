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

/** What a provider's own page does for a sign-in. */
export type ProviderPageClient = {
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

/** Someone a token belongs to. */
export type TokenAccount = {
  /** The provider's own ID for the account, which never changes. */
  id: string
  /** Asks who they are. Only needed for someone Def9 hasn't seen before. */
  readProfile(): Promise<ProviderProfile>
}

/** Checks the tokens a provider gives to people who signed in there. */
export type ProviderTokensClient = {
  /**
   * Whose token it is, or null when it isn't a valid one of the provider.
   * Throws a SignInProviderError when the provider can't be asked.
   */
  verify(token: string): Promise<TokenAccount | null>
}

const ready = z
  .boolean()
  .describe("Whether it has the keys it needs, so people can use it.")
const variables = z
  .array(z.string())
  .describe("The environment variables to name when one is missing.")

const pageSchema = z
  .strictObject({
    ready,
    variables,
    connect: z.custom<() => Promise<ProviderPageClient>>(
      (value) => typeof value === "function"
    ),
  })
  .describe(
    "Sends people to the provider and starts a session here when they are back. It gives them a button."
  )

const tokensSchema = z
  .strictObject({
    ready,
    variables,
    cookie: z
      .string()
      .optional()
      .describe("A cookie that also carries the token, on the app's own site."),
    connect: z.custom<() => Promise<ProviderTokensClient>>(
      (value) => typeof value === "function"
    ),
  })
  .describe(
    "Accepts the provider's own token with each request, from a frontend where people already signed in."
  )

/**
 * Where people can have an account to sign in with. The value is light, since
 * the config carries it. `connect` loads the rest the first time it's needed.
 */
export const signInProviderSchema = z
  .strictObject({
    id: z
      .string()
      .regex(/^[a-z][a-z0-9-]*$/, "Expected an ID in lowercase, such as google")
      .max(30)
      .describe(
        "Stored with each account, so changing it later disconnects everyone."
      ),
    name: z.string().min(1).describe("What people see, such as Google."),
    signUp: z
      .boolean()
      .optional()
      .describe(
        "Whether someone new gets an account here. Defaults to the module's signUp."
      ),
    page: pageSchema.optional(),
    tokens: tokensSchema.optional(),
  })
  .describe("Lets people sign in with an account they have elsewhere.")
export type SignInProvider = z.output<typeof signInProviderSchema>

/** The signUp of a provider that decides for itself who may sign up. */
export const ownSignUp = z
  .boolean()
  .default(true)
  .describe(
    "Whether someone new gets an account here the first time they arrive. The module's own signUp doesn't apply to them. Defaults to true, since the provider decides who may sign up."
  )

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
