import type { z } from "zod"

import {
  clientOptions,
  clientSettings,
  type ClientVariables,
} from "./options.ts"
import { signInProviderSchema } from "./provider.ts"

const variables: ClientVariables = [
  "DEF9_AUTH_GOOGLE_CLIENT_ID",
  "DEF9_AUTH_GOOGLE_CLIENT_SECRET",
]
const optionsSchema = clientOptions("Google", variables)

/**
 * Lets people sign in with their Google account. With no options, the client ID
 * and secret come from the environment.
 */
export function google(options: z.input<typeof optionsSchema> = {}) {
  const settings = clientSettings(optionsSchema.parse(options))
  return signInProviderSchema.parse({
    id: "google",
    name: "Google",
    page: {
      ready: settings !== null,
      variables: [...variables],
      async connect() {
        if (!settings) throw new Error("Google has no client ID and secret")
        const { connectGoogle } = await import("./google-client.ts")
        return connectGoogle(settings)
      },
    },
  } satisfies z.input<typeof signInProviderSchema>)
}
