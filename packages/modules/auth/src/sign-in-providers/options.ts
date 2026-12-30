import { z } from "zod"

import { authEnv } from "../env.ts"
import { standInAddressSchema } from "../web-address.ts"

type ClientVariable = Extract<
  keyof (typeof authEnv)["schema"]["shape"],
  `${string}_CLIENT_${"ID" | "SECRET"}`
>
type ProviderVariable =
  | ClientVariable
  | "DEF9_AUTH_CLERK_PUBLISHABLE_KEY"
  | "DEF9_AUTH_CLERK_SECRET_KEY"
export type ClientVariables = readonly [
  id: ClientVariable,
  secret: ClientVariable,
]

/** A setting from the config, else from the environment. */
export const fromEnv = (variable: ProviderVariable) =>
  z
    .string()
    .trim()
    .min(1)
    .optional()
    .transform((value) => value ?? authEnv.values()[variable])

/** What every provider takes: the app's registration there. */
export function clientOptions(name: string, variables: ClientVariables) {
  const [idVariable, secretVariable] = variables
  return z
    .strictObject({
      clientId: fromEnv(idVariable).describe(`Defaults to ${idVariable}.`),
      clientSecret: fromEnv(secretVariable).describe(
        `Defaults to ${secretVariable}. Keep it out of the code.`
      ),
      url: standInAddressSchema
        .optional()
        .describe(
          `The address of a stand-in for ${name}, for tests. It has to be on this machine.`
        ),
    })
    .superRefine(({ clientId, clientSecret }, context) => {
      if (Boolean(clientId) === Boolean(clientSecret)) return
      const [missing, variable] = clientId
        ? ["clientSecret", secretVariable]
        : ["clientId", idVariable]
      context.addIssue({
        code: "custom",
        path: [missing],
        message: `Sign-in with ${name} needs a client ID and a client secret. Set ${variable} too.`,
      })
    })
    .describe(`The app's registration at ${name}.`)
}

/** What a provider connects with, once it has a client ID and a secret. */
export type ClientSettings = {
  clientId: string
  clientSecret: string
  url: string | undefined
}

/** Null while the app isn't registered with the provider. */
export function clientSettings({
  clientId,
  clientSecret,
  url,
}: Partial<ClientSettings>): ClientSettings | null {
  return clientId && clientSecret ? { clientId, clientSecret, url } : null
}
