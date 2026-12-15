import { defineContract, error, mutation, successOutput } from "def9"
import { z } from "zod"

export const ApiToken = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
})

export const tokens = defineContract({
  errors: {
    TOKENS_DISABLED: error({
      kind: "forbidden",
      message: "API tokens are turned off for this app.",
    }),
    TOKEN_TTL_TOO_LONG: error({
      kind: "bad_request",
      message: "The token lifetime is longer than this app allows.",
      details: z.object({ maxDays: z.int() }),
    }),
    TOKEN_NOT_FOUND: error({
      kind: "not_found",
      message: "No API token with this ID.",
    }),
  },
  operations: {
    createToken: mutation({
      path: "/tokens",
      label: "Create API Token",
      description:
        "Creates an API token for the signed-in user, sent as Authorization: Bearer. The token is shown once and expires. Needs bearer().",
      input: z.object({
        name: z.string().trim().min(1).max(100),
        expiresInDays: z
          .int()
          .min(1)
          .optional()
          .describe(
            "Days until the token expires, up to the app's limit. Defaults to that limit."
          ),
      }),
      output: ApiToken.extend({ token: z.string().min(1) }),
      errors: ["TOKENS_DISABLED", "TOKEN_TTL_TOO_LONG"],
    }),
    revokeToken: mutation({
      path: "/tokens/revoke",
      label: "Revoke API Token",
      description: "Deletes one of the signed-in user's bearer tokens.",
      input: z.object({ id: z.string().min(1) }),
      output: successOutput,
      errors: ["TOKEN_NOT_FOUND"],
    }),
  },
})
