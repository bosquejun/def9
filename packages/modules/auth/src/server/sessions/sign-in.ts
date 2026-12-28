import { defineService } from "@def9/core/server"

import auth from "../../index.ts"
import { passwordsService } from "../passwords/service.ts"
import { setupService } from "../setup/service.ts"
import { usersService, type NewUser } from "../users/service.ts"
import { admissionService, type Invitation } from "./admission.ts"
import { sessionsService, type Client } from "./service.ts"

/** Signs users up and in. */
export const signInService = defineService(auth, {
  lifetime: "module",
  setup: ({ options, appError, use, transaction }) => {
    const users = use(usersService)
    const passwords = use(passwordsService)
    const sessions = use(sessionsService)
    const setup = use(setupService)
    const { admit } = use(admissionService)

    return {
      /** Whether signUp() accepts people without an invite now. */
      async signUpOpen() {
        return options.signUp && (await setup.isDone())
      },

      async signUp(
        { password, ...input }: NewUser,
        invitation: Invitation,
        client: Client = {}
      ) {
        const claim = await admit(
          invitation,
          "Sign-up is turned off for this app."
        )
        await setup.requireDone()
        passwords.requireStrong(password)
        if (await users.findByEmail(input.email)) {
          throw users.emailTaken()
        }
        const passwordHash = await passwords.hash(password)
        return transaction(async () => {
          await claim()
          const user = await users.create({ ...input, passwordHash })
          return {
            authUser: await users.toAuthUser(user),
            session: await sessions.start(user.id, client),
          }
        })
      },

      async signIn(email: string, password: string, client: Client = {}) {
        // Checked first so the response never reveals whether the password was right.
        sessions.requireEnabled()
        await setup.requireDone()
        const signedIn = await passwords.signIn(email, password, client)
        if (!signedIn) {
          throw appError(
            "INVALID_CREDENTIALS",
            "The email or password is incorrect."
          )
        }
        return signedIn
      },
    }
  },
})
