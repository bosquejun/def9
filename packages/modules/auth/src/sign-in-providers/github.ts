import type { z } from "zod"

import {
  clientOptions,
  clientSettings,
  type ClientVariables,
} from "./options.ts"
import { signInProviderSchema } from "./provider.ts"

const variables: ClientVariables = [
  "DEF9_AUTH_GITHUB_CLIENT_ID",
  "DEF9_AUTH_GITHUB_CLIENT_SECRET",
]
const optionsSchema = clientOptions("GitHub", variables)

/**
 * Lets people sign in with their GitHub account. With no options, the client ID
 * and secret come from the environment.
 */
export function github(options: z.input<typeof optionsSchema> = {}) {
  const settings = clientSettings(optionsSchema.parse(options))
  return signInProviderSchema.parse({
    id: "github",
    name: "GitHub",
    page: {
      ready: settings !== null,
      variables: [...variables],
      async connect() {
        if (!settings) throw new Error("GitHub has no client ID and secret")
        const { connectGithub } = await import("./github-client.ts")
        return connectGithub(settings)
      },
    },
  } satisfies z.input<typeof signInProviderSchema>)
}
