import { defineService, UniqueConflictError } from "@def9/core/server"

import auth from "../../index.ts"
import { invitedAccountsModel } from "../models.ts"
import { hashToken } from "../secrets.ts"

/** What a newcomer brought, and how to ask whether it still works. */
export type Invitation = {
  invite?: string | undefined
  isInvited: (invite: string) => Promise<boolean>
}

/** Decides whether someone new may have an account. */
export const admissionService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, options, appError }) => {
    const invited = model(invitedAccountsModel)
    const refused = (message: string) => appError("SIGN_UP_DISABLED", message)

    return {
      /**
       * Refuses someone who may not sign up. Otherwise returns what to call in
       * the transaction that creates their account. An invite stays open until
       * it's accepted, so without that one link could make any number of them.
       * `open` says whether anyone may, for a service with a rule of its own.
       */
      async admit(
        { invite, isInvited }: Invitation,
        closed: string,
        open = options.signUp
      ) {
        if (open) return async () => {}
        if (!invite) throw refused(closed)
        if (!(await isInvited(invite))) {
          throw refused("Sign-up is turned off, and this invite doesn't work.")
        }
        return async () => {
          try {
            await invited.create({ inviteHash: hashToken(invite) })
          } catch (error) {
            if (!(error instanceof UniqueConflictError)) throw error
            throw refused(
              "Someone already created an account with this invite. Sign in instead."
            )
          }
        }
      },
    }
  },
})
