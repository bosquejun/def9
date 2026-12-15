import { defineService } from "def9/server"

import auth from "../../index.ts"
import { passwordsService } from "../passwords/service.ts"
import { setupService } from "../setup/service.ts"
import { usersService, type NewUser } from "../users/service.ts"
import { sessionsService } from "./service.ts"

/** Signs users up and in. */
export const signInService = defineService(auth, {
  lifetime: "module",
  setup: ({ options, appError, use }) => {
    const users = use(usersService)
    const passwords = use(passwordsService)
    const sessions = use(sessionsService)
    const setup = use(setupService)

    async function requireSetup() {
      if (await setup.isDone()) return
      throw appError(
        "SETUP_REQUIRED",
        "Create the first system admin before using accounts."
      )
    }

    return {
      async signUp({ password, ...input }: NewUser) {
        if (!options.signUp) {
          throw appError(
            "SIGN_UP_DISABLED",
            "Sign-up is turned off for this app."
          )
        }
        await requireSetup()
        passwords.requireStrong(password)
        if (await users.findByEmail(input.email)) {
          throw appError(
            "EMAIL_TAKEN",
            "An account with this email already exists."
          )
        }
        const user = await users.create({
          ...input,
          passwordHash: await passwords.hash(password),
        })
        return {
          authUser: await users.toAuthUser(user),
          session: await sessions.start(user.id),
        }
      },

      async signIn(email: string, password: string, ip: string | undefined) {
        // Checked first so the response never reveals whether the password was right.
        if (!sessions.enabled) {
          throw appError(
            "SESSIONS_DISABLED",
            "Cookie sessions are turned off for this app. Use an API key or Basic credentials."
          )
        }
        await requireSetup()
        const authUser = await passwords.check(email, password, ip)
        if (!authUser) {
          throw appError(
            "INVALID_CREDENTIALS",
            "The email or password is incorrect."
          )
        }
        return { authUser, session: await sessions.start(authUser.id) }
      },
    }
  },
})
