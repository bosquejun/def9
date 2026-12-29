import { defineService, type AdminLinks } from "@def9/core/server"

import { authEnv } from "../../env.ts"
import auth from "../../index.ts"
import { systemAdminRole } from "../../roles.ts"
import { usersService, type NewUser } from "../users/service.ts"
import { hoursFromNow, isExpired } from "../expiry.ts"
import { setupModel } from "../models.ts"
import { passwordsService } from "../passwords/service.ts"
import { rolesService } from "../roles/service.ts"
import { createSessionToken, hashToken } from "../secrets.ts"
import { sessionsService, type Client } from "../sessions/service.ts"

const setupId = "setup"
/** The admin's page that creates the first system admin. */
const setupPage = `/${auth.id}/setup`

/** Creates the first system admin, and tells whether one exists yet. */
export const setupService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, options, use, logger, appError, transaction }) => {
    const pending = model(setupModel)
    const users = use(usersService)
    const passwords = use(passwordsService)
    const roles = use(rolesService)
    const sessions = use(sessionsService)
    // An app that answers permission checks itself has no system admin to set up.
    const usesRoles = !options.provider && !options.hasPermission
    let done = !usesRoles

    async function isDone() {
      // Once seen, setup stays done, so later calls skip the lookup.
      return (done ||= await roles.hasSystemAdmin())
    }

    async function isValid(token: string) {
      const row = await pending.findById(setupId, {
        select: ["tokenHash", "expiresAt"],
      })
      return (
        row?.tokenHash === hashToken(token) &&
        (row.expiresAt === null || !isExpired(row.expiresAt))
      )
    }

    /** Uses the token up. Only one of several concurrent callers succeeds. */
    function consume(token: string) {
      return pending.delete(setupId, {
        where: ["tokenHash", hashToken(token)],
      })
    }

    return {
      isDone,

      /** Refuses until the app has a system admin. Nobody else can use accounts before. */
      async requireDone() {
        if (await isDone()) return
        throw appError(
          "SETUP_REQUIRED",
          "Create the first system admin before using accounts."
        )
      },

      /** Issues the setup token on a start without a system admin. Only its digest is stored. */
      async start(admin?: AdminLinks, developToken?: string) {
        if (!usesRoles) return
        await pending.delete(setupId)
        if (await isDone()) return
        const configured =
          options.setupToken ?? authEnv.values().DEF9_AUTH_SETUP_TOKEN
        const token = configured ?? developToken ?? createSessionToken().token
        await pending.create({
          id: setupId,
          tokenHash: hashToken(token),
          expiresAt: configured ? null : hoursFromNow(1),
        })
        const offUntilThen = "Sign-up and sign-in are off until then."
        if (!admin) {
          logger.warn(
            configured
              ? `Create your system admin account: POST /api/v1/auth/setup with your email, password, and the configured setup token. ${offUntilThen}`
              : `Create your system admin account: POST /api/v1/auth/setup with your email, password, and this token within an hour. ${offUntilThen} Setup token: ${token}`
          )
          return
        }
        // Browsers keep what follows the # to themselves, so a token there
        // stays out of the access logs of the app and anything in front of it.
        const page = admin.link(setupPage)
        const link = configured ? page : `${page}#token=${token}`
        const where = page.startsWith("/")
          ? "Add this to your app's address"
          : "Open this link"
        logger.warn(
          configured
            ? `Create your system admin account with the configured setup token. ${offUntilThen} ${where}: ${link}`
            : `Create your system admin account within an hour. ${offUntilThen} ${where}: ${link}`
        )
        admin.develop?.open(link)
      },

      /** Creates the first system admin, or promotes the account whose password matches. */
      async complete(
        { token, password, ...input }: NewUser & { token: string },
        client: Client = {}
      ) {
        if (await isDone()) {
          throw appError("SETUP_DONE", "This app already has a system admin.")
        }
        const invalidToken = () =>
          appError("INVALID_TOKEN", "The token is unknown, used or expired.")
        // Checked first, so a caller without the token learns nothing else.
        if (!(await isValid(token))) throw invalidToken()
        const existing = await users.findByEmail(input.email)
        if (existing) {
          if (!(await passwords.check(input.email, password, client.ip))) {
            throw appError(
              "EMAIL_TAKEN",
              "An account with this email exists. Use its password to promote it."
            )
          }
        } else passwords.requireStrong(password)
        // Hashing is slow, so it comes before the transaction.
        const passwordHash = existing ? null : await passwords.hash(password)
        // The token is only used up if there is an admin to show for it.
        return transaction(async () => {
          if (!(await consume(token))) throw invalidToken()
          const id =
            passwordHash === null
              ? existing!.id
              : (await users.create({ ...input, passwordHash })).id
          await roles.assign(id, systemAdminRole.id)
          const authUser = await users.findAuthUser(id)
          if (!authUser) throw new Error("The new system admin was removed")
          return { authUser, session: await sessions.start(id, client) }
        })
      },
    }
  },
})
