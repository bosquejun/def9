import {
  defineContract,
  error,
  mutation,
  query,
  successOutput,
} from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { permissions } from "./permissions.ts"
import { recordId } from "./schemas.ts"

export const ApiKey = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  roles: z
    .array(z.object({ id: z.string(), name: z.string() }))
    .describe("Roles whose permissions the key has."),
  createdBy: z.string().describe("ID of the user who created the key."),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
})

export const apiKeys = defineContract({
  permissions,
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
    ROLE_NOT_FOUND: sharedErrors.ROLE_NOT_FOUND,
    ROLE_NOT_ALLOWED: sharedErrors.ROLE_NOT_ALLOWED,
    SIGN_IN_REQUIRED: sharedErrors.SIGN_IN_REQUIRED,
  },
  operations: {
    listApiKeys: query({
      path: "/api-keys",
      auth: permissions.apiKeys.manage,
      tenant: "optional",
      label: "List API Keys",
      description:
        "The app's own API keys, newest first, or inside an organization the ones that belong to it. The keys themselves are never shown again.",
      paginate: true,
      output: z.array(ApiKey),
      errors: ["SIGN_IN_REQUIRED"],
    }),
    createApiKey: mutation({
      path: "/api-keys",
      auth: permissions.apiKeys.manage,
      tenant: "optional",
      label: "Create API Key",
      description:
        "Creates a key for another program to call this API with, sent as Authorization: Bearer. It has the permissions of its roles and no others, and you can only give it roles whose permissions you have. A key created inside an organization belongs to it and works only there. The key is shown once and expires. Needs bearer().",
      input: z.object({
        name: z.string().trim().min(1).max(100),
        roleIds: z
          .array(recordId)
          .max(50)
          .default([])
          .describe(
            "Roles to give the key. Without any it has no permissions."
          ),
        expiresInDays: z
          .int()
          .min(1)
          .optional()
          .describe(
            "Days until the key expires, up to the app's limit. Defaults to that limit."
          ),
      }),
      output: ApiKey.extend({ key: z.string().min(1) }),
      errors: [
        "API_KEYS_DISABLED",
        "API_KEY_TTL_TOO_LONG",
        "ROLE_NOT_FOUND",
        "ROLE_NOT_ALLOWED",
        "SIGN_IN_REQUIRED",
      ],
    }),
    revokeApiKey: mutation({
      path: "/api-keys/revoke",
      auth: permissions.apiKeys.manage,
      tenant: "optional",
      label: "Revoke API Key",
      description: "Deletes an API key, which stops working at once.",
      input: z.object({ id: recordId }),
      output: successOutput,
      errors: ["API_KEY_NOT_FOUND", "SIGN_IN_REQUIRED"],
    }),
  },
})
