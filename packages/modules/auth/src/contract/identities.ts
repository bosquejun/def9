import { defineContract, error, mutation, query } from "@def9/core"
import { z } from "zod"

import { webAddressSchema } from "../web-address.ts"
import { sharedErrors } from "./errors.ts"
import { Session, invite, recordId } from "./schemas.ts"

/** Where people can have an account to sign in with, such as Google. */
export const SignInProvider = z.object({
  id: z.string().min(1).describe("What startProviderSignIn takes."),
  name: z.string().min(1).describe("What people see, such as Google."),
})

/** An account at a sign-in provider that the user signs in with. */
export const Identity = z.object({
  id: z.string().min(1),
  provider: SignInProvider,
  email: z
    .string()
    .nullable()
    .describe(
      "The account's address at the provider when it was last used. It may differ from the user's own."
    ),
  createdAt: z.iso.datetime(),
})

export const SignInMethods = z.object({
  hasPassword: z
    .boolean()
    .describe("Whether the user can sign in with their email and a password."),
  identities: z.array(Identity),
})

/** The page people come back to, which has to be registered at the provider. */
const returnTo = webAddressSchema
  .max(500)
  .describe(
    "Full address of the page that calls finishProviderSignIn. Register the same address at the provider, which refuses any other."
  )

const providerId = z
  .string()
  .min(1)
  .max(30)
  .describe("ID of the provider, such as google.")

/** The provider's page to send the person to. */
const ProviderPage = z.object({
  url: z
    .url()
    .describe("Send the person here within 10 minutes, in the same browser."),
})

export const identities = defineContract({
  errors: {
    PROVIDER_NOT_FOUND: error({
      kind: "not_found",
      message: "People can't sign in with this provider here.",
    }),
    PROVIDER_UNAVAILABLE: error({
      kind: "unavailable",
      message: "The sign-in service didn't answer as expected. Try again soon.",
    }),
    SIGN_IN_EXPIRED: error({
      kind: "bad_request",
      message:
        "This sign-in took too long, was finished already or began in another browser. Start again.",
    }),
    EMAIL_NOT_VERIFIED: error({
      kind: "forbidden",
      message: "Your account there has no email address that was checked.",
    }),
    EMAIL_TAKEN: sharedErrors.EMAIL_TAKEN,
    IDENTITY_TAKEN: error({
      kind: "conflict",
      message: "Someone else here signs in with this account.",
    }),
    IDENTITY_NOT_FOUND: error({
      kind: "not_found",
      message: "You have no connected account with this ID.",
    }),
    LAST_SIGN_IN_METHOD: error({
      kind: "conflict",
      message:
        "This is your only way to sign in. Set a password or connect another account first.",
    }),
    SIGN_UP_DISABLED: sharedErrors.SIGN_UP_DISABLED,
    SETUP_REQUIRED: sharedErrors.SETUP_REQUIRED,
    SESSIONS_DISABLED: sharedErrors.SESSIONS_DISABLED,
    RECENT_SIGN_IN_REQUIRED: sharedErrors.RECENT_SIGN_IN_REQUIRED,
    SIGN_IN_REQUIRED: sharedErrors.SIGN_IN_REQUIRED,
    USER_NOT_FOUND: sharedErrors.USER_NOT_FOUND,
  },
  operations: {
    listSignInProviders: query({
      path: "/sign-in-providers",
      auth: "public",
      label: "List Sign-In Providers",
      description:
        "Where people can have an account to sign in with, such as Google. Empty when the app has none set up.",
      input: z.object({}),
      output: z.array(SignInProvider),
    }),
    startProviderSignIn: mutation({
      path: "/provider-sign-in",
      auth: "public",
      label: "Start Provider Sign-In",
      description:
        "Gives the address of the provider's page to send someone to. They come back to returnTo, which calls finishProviderSignIn.",
      input: z.object({ provider: providerId, returnTo }),
      output: ProviderPage,
      errors: ["PROVIDER_NOT_FOUND", "SESSIONS_DISABLED", "SETUP_REQUIRED"],
    }),
    finishProviderSignIn: mutation({
      path: "/provider-sign-in/finish",
      auth: "public",
      label: "Finish Provider Sign-In",
      description:
        "Signs in the person who came back from a provider, and creates their account the first time. After connectIdentity it connects the account instead.",
      input: z.object({
        state: z
          .string()
          .min(1)
          .max(2000)
          .describe("The state in the address they came back to."),
        code: z
          .string()
          .min(1)
          .max(2000)
          .describe("The code in the address they came back to."),
        invite,
      }),
      output: Session,
      errors: [
        "SIGN_IN_EXPIRED",
        "PROVIDER_NOT_FOUND",
        "PROVIDER_UNAVAILABLE",
        "EMAIL_NOT_VERIFIED",
        "EMAIL_TAKEN",
        "IDENTITY_TAKEN",
        "SIGN_UP_DISABLED",
        "SETUP_REQUIRED",
        "SESSIONS_DISABLED",
        "RECENT_SIGN_IN_REQUIRED",
        "RATE_LIMITED",
      ],
    }),
    getSignInMethods: query({
      path: "/sign-in-methods",
      label: "Get Sign-In Methods",
      description:
        "Whether the signed-in user has a password, and which accounts elsewhere they sign in with.",
      input: z.object({}),
      output: SignInMethods,
      errors: ["USER_NOT_FOUND", "SIGN_IN_REQUIRED"],
    }),
    connectIdentity: mutation({
      path: "/identities/connect",
      label: "Connect Identity",
      description:
        "Lets the signed-in user also sign in with an account at a provider. It works like startProviderSignIn. They must have signed in within the last 15 minutes.",
      input: z.object({ provider: providerId, returnTo }),
      output: ProviderPage,
      errors: [
        "PROVIDER_NOT_FOUND",
        "SESSIONS_DISABLED",
        "RECENT_SIGN_IN_REQUIRED",
        "SIGN_IN_REQUIRED",
      ],
    }),
    removeIdentity: mutation({
      path: "/identities/{id}",
      method: "DELETE",
      label: "Remove Identity",
      description:
        "Stops the signed-in user from signing in with a connected account. Their only way to sign in can't be removed.",
      input: z.object({ id: recordId }),
      output: z.object({ id: z.string() }),
      errors: ["IDENTITY_NOT_FOUND", "LAST_SIGN_IN_METHOD", "SIGN_IN_REQUIRED"],
    }),
  },
})
