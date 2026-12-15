import { defineContract, error, mutation, successOutput } from "def9"
import { z } from "zod"

export const ApiKey = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
})

export const apiKeys = defineContract({
  errors: {
    API_KEYS_DISABLED: error({
      kind: "forbidden",
      message: "API keys are turned off for this app.",
    }),
    API_KEY_TTL_TOO_LONG: error({
      kind: "bad_request",
      message: "The key lifetime is longer than this app allows.",
      details: z.object({ maxDays: z.int() }),
    }),
    API_KEY_NOT_FOUND: error({
      kind: "not_found",
      message: "No API key with this ID.",
    }),
  },
  operations: {
    createApiKey: mutation({
      path: "/api-keys",
      label: "Create API Key",
      description:
        "Creates an API key for the signed-in user, sent as Authorization: Bearer. The key is shown once and expires. Needs bearer().",
      input: z.object({
        name: z.string().trim().min(1).max(100),
        expiresInDays: z
          .int()
          .min(1)
          .optional()
          .describe(
            "Days until the key expires, up to the app's limit. Defaults to that limit."
          ),
      }),
      output: ApiKey.extend({ key: z.string().min(1) }),
      errors: ["API_KEYS_DISABLED", "API_KEY_TTL_TOO_LONG"],
    }),
    revokeApiKey: mutation({
      path: "/api-keys/revoke",
      label: "Revoke API Key",
      description: "Deletes one of the signed-in user's API keys.",
      input: z.object({ id: z.string().min(1) }),
      output: successOutput,
      errors: ["API_KEY_NOT_FOUND"],
    }),
  },
})
