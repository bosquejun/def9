import { z } from "zod"

import { standInAddressSchema } from "../web-address.ts"
import { clientSettings, fromEnv, type ClientVariables } from "./options.ts"
import { ownSignUp, signInProviderSchema } from "./provider.ts"

const publishableVariable = "DEF9_AUTH_CLERK_PUBLISHABLE_KEY"
const secretVariable = "DEF9_AUTH_CLERK_SECRET_KEY"
const [clientIdVariable, clientSecretVariable]: ClientVariables = [
  "DEF9_AUTH_CLERK_CLIENT_ID",
  "DEF9_AUTH_CLERK_CLIENT_SECRET",
]

/** The address of the Clerk instance, which its publishable key contains. */
function instanceOf(publishableKey: string) {
  const [, encoded = ""] = /^pk_(?:test|live)_(.+)$/.exec(publishableKey) ?? []
  const host = Buffer.from(encoded, "base64").toString("utf8")
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+\$$/i.test(host)
    ? `https://${host.slice(0, -1).toLowerCase()}`
    : null
}

const origin = z
  .url({ protocol: /^https?$/ })
  .refine(
    (value) => !URL.canParse(value) || new URL(value).origin === value,
    "Expected an origin without a path, such as https://app.example.com"
  )

const optionsSchema = z
  .strictObject({
    publishableKey: fromEnv(publishableVariable).describe(
      `Defaults to ${publishableVariable}.`
    ),
    secretKey: fromEnv(secretVariable).describe(
      `Defaults to ${secretVariable}. Keep it out of the code.`
    ),
    authorizedParties: z
      .array(origin)
      .min(1)
      .optional()
      .describe(
        "Origins of the frontends whose tokens count, such as https://app.example.com. With them, Def9 also reads Clerk's cookie, so pages rendered on the server know who is signed in. Without them, it reads the Authorization header only and accepts tokens for any frontend of the Clerk app."
      ),
    clientId: fromEnv(clientIdVariable).describe(
      `Client ID of an OAuth application in your Clerk app, which gives the admin a button for Clerk. Defaults to ${clientIdVariable}.`
    ),
    clientSecret: fromEnv(clientSecretVariable).describe(
      `Client secret of that OAuth application. Defaults to ${clientSecretVariable}. Keep it out of the code.`
    ),
    signUp: ownSignUp,
    url: standInAddressSchema
      .optional()
      .describe(
        "The address of a stand-in for Clerk, for tests. It has to be on this machine."
      ),
  })
  .superRefine((options, context) => {
    const { publishableKey, secretKey, clientId, clientSecret } = options
    const issue = (path: string, message: string) =>
      context.addIssue({ code: "custom", path: [path], message })
    if (Boolean(clientId) !== Boolean(clientSecret)) {
      const [path, variable] = clientId
        ? ["clientSecret", clientSecretVariable]
        : ["clientId", clientIdVariable]
      issue(
        path,
        `The button for Clerk needs a client ID and a client secret. Set ${variable} too.`
      )
    }
    if (clientId && !publishableKey && !secretKey) {
      issue(
        "publishableKey",
        `The button for Clerk also needs your app's keys. Set ${publishableVariable} and ${secretVariable} too.`
      )
    }
    if (Boolean(publishableKey) !== Boolean(secretKey)) {
      const [path, variable] = publishableKey
        ? ["secretKey", secretVariable]
        : ["publishableKey", publishableVariable]
      issue(path, `Clerk needs both of its keys. Set ${variable} too.`)
      return
    }
    if (!publishableKey || !secretKey) return
    if (!instanceOf(publishableKey)) {
      issue(
        "publishableKey",
        "Expected Clerk's publishable key, which starts with pk_test_ or pk_live_"
      )
      return
    }
    // One of each would find nobody, with an error that doesn't say why.
    const [, mode = ""] = publishableKey.split("_")
    if (!secretKey.startsWith(`sk_${mode}_`)) {
      issue(
        "secretKey",
        `Expected a secret key that starts with sk_${mode}_, like the publishable key`
      )
    }
  })
  .describe("Your Clerk app.")

/**
 * Lets people sign in with Clerk. A frontend sends Clerk's token with each
 * request. With the client ID and secret of an OAuth application there, the
 * admin gets a button too. With no options, all of them come from the
 * environment.
 */
export function clerk(options: z.input<typeof optionsSchema> = {}) {
  const settings = optionsSchema.parse(options)
  const { publishableKey, secretKey, authorizedParties, signUp, url } = settings
  const issuer = publishableKey ? instanceOf(publishableKey) : null
  const client = clientSettings(settings)
  return signInProviderSchema.parse({
    id: "clerk",
    name: "Clerk",
    signUp,
    // Optional, so an app without one isn't told that it's missing.
    page:
      issuer && client
        ? {
            ready: true,
            variables: [clientIdVariable, clientSecretVariable],
            async connect() {
              const { connectOpenId } = await import("./openid-client.ts")
              const base = url ?? issuer
              return connectOpenId({
                ...client,
                name: "Clerk",
                issuers: [issuer],
                pageUrl: new URL("/oauth/authorize", base).href,
                tokenUrl: new URL("/oauth/token", base).href,
              })
            },
          }
        : undefined,
    tokens: {
      ready: Boolean(issuer && secretKey),
      variables: [publishableVariable, secretVariable],
      cookie: authorizedParties && "__session",
      async connect() {
        if (!issuer || !secretKey) throw new Error("Clerk has no keys")
        const { connectClerkTokens } = await import("./clerk-tokens.ts")
        return connectClerkTokens({ issuer, secretKey, authorizedParties, url })
      },
    },
  } satisfies z.input<typeof signInProviderSchema>)
}
