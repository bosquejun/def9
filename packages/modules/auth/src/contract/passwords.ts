import { defineContract, error, mutation, successOutput } from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { permissions } from "./permissions.ts"
import { Session, password, recordId } from "./schemas.ts"

export const passwords = defineContract({
  permissions,
  errors: {
    WRONG_PASSWORD: error({
      kind: "bad_request",
      message: "The current password is incorrect.",
    }),
    WEAK_PASSWORD: sharedErrors.WEAK_PASSWORD,
    USER_NOT_FOUND: sharedErrors.USER_NOT_FOUND,
    RESET_NOT_ALLOWED: error({
      kind: "forbidden",
      message: "This user has permissions you don't have.",
    }),
    INVALID_TOKEN: sharedErrors.INVALID_TOKEN,
    SIGN_IN_REQUIRED: sharedErrors.SIGN_IN_REQUIRED,
  },
  operations: {
    changePassword: mutation({
      path: "/change-password",
      label: "Change Password",
      description:
        "Replaces the signed-in user's password and ends their other sessions.",
      input: z.object({ currentPassword: password, newPassword: password }),
      output: successOutput,
      errors: [
        "WRONG_PASSWORD",
        "WEAK_PASSWORD",
        "USER_NOT_FOUND",
        "RATE_LIMITED",
        "SIGN_IN_REQUIRED",
      ],
    }),
    createResetToken: mutation({
      path: "/password-resets",
      auth: permissions.users.update,
      label: "Create Password Reset Token",
      description:
        "Issues a single-use token, valid for an hour, to pass on to the user. It is shown once and replaces the user's earlier one. The caller needs every permission the user has.",
      input: z.object({ userId: recordId }),
      output: z.object({
        token: z.string().min(1),
        expiresAt: z.iso.datetime(),
      }),
      errors: ["USER_NOT_FOUND", "RESET_NOT_ALLOWED", "SIGN_IN_REQUIRED"],
    }),
    resetPassword: mutation({
      path: "/reset-password",
      auth: "public",
      rateLimit: { max: 10, window: "15m", by: "ip" },
      label: "Reset Password",
      description:
        "Sets a new password with a token from createResetToken and ends all of the user's sessions. With session() installed it also starts a new one.",
      input: z.object({ token: z.string().min(1).max(512), password }),
      output: Session,
      errors: ["INVALID_TOKEN", "WEAK_PASSWORD"],
    }),
  },
})
