import { AppError, defineService, UniqueConflictError } from "@def9/core/server"

import { email as emailSchema } from "../../contract/schemas.ts"
import auth from "../../index.ts"
import type { ProviderProfile } from "../../sign-in-providers/provider.ts"
import { identitiesModel } from "../models.ts"
import { admissionService, type Invitation } from "../sessions/admission.ts"
import {
  sessionsService,
  type Caller,
  type Client,
} from "../sessions/service.ts"
import { usersService } from "../users/service.ts"
import { signInProvidersService } from "./providers.ts"
import { stateMinutes } from "./state.ts"

const maxNameLength = 100

/** How someone arrives who signed in elsewhere. */
type Arrival = {
  invitation: Invitation
  /** Where to start a session. Left out for someone who brings a token each time. */
  client?: Client
  /** Whether anyone new may have an account. Defaults to the module's signUp. */
  open?: boolean
}

/** Connects users to the accounts elsewhere that they sign in with. */
export const identitiesService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, appError, use, transaction }) => {
    const identities = model(identitiesModel)
    const users = use(usersService)
    const sessions = use(sessionsService)
    const providers = use(signInProvidersService)
    const { admit } = use(admissionService)

    async function find(provider: string, { id }: Pick<ProviderProfile, "id">) {
      const [identity] = await identities.findMany({
        select: ["id", "userId", "email"],
        where: [
          ["provider", provider],
          ["providerUserId", id],
        ],
        limit: 1,
      })
      return identity
    }

    const start = async (userId: string, client: Client | undefined) =>
      client && sessions.start(userId, client)

    /** Signs in the user a provider's account belongs to, if it has one. */
    function signInKnown(
      provider: string,
      profile: ProviderProfile,
      client: Client | undefined
    ) {
      return transaction(async () => {
        const identity = await find(provider, profile)
        const authUser = identity && (await users.findAuthUser(identity.userId))
        if (!authUser) return null
        if (identity.email !== profile.email) {
          await identities.update(identity.id, { email: profile.email })
        }
        return { authUser, session: await start(authUser.id, client) }
      })
    }

    /** Creates an account for someone Def9 hasn't seen before, and signs them in. */
    async function signUp(
      provider: string,
      profile: ProviderProfile,
      { invitation, client, open }: Arrival
    ) {
      const { name } = providers.describe(provider)
      const address = emailSchema.safeParse(profile.email)
      const email =
        profile.emailVerified && address.success ? address.data : null
      // An address is no proof of whose account it is, since Def9 never checked
      // the one on the account. Its owner has to sign in and connect the two.
      if (email && (await users.findByEmail(email))) {
        throw appError(
          "EMAIL_TAKEN",
          `An account with the email ${email} already exists. Sign in to it, then connect ${name} in your settings.`
        )
      }
      const claim = await admit(
        invitation,
        `No account here is connected to your ${name} account, and sign-up is turned off.`,
        open
      )
      if (!email) throw providers.emailNotVerified(name)
      return transaction(async () => {
        await claim()
        const user = await users.create({
          email,
          name: profile.name?.trim().slice(0, maxNameLength).trim() || null,
          passwordHash: null,
        })
        await identities.create({
          userId: user.id,
          provider,
          providerUserId: profile.id,
          email: profile.email,
        })
        return {
          authUser: await users.toAuthUser(user),
          session: await start(user.id, client),
        }
      })
    }

    return {
      /** The user an account elsewhere belongs to, or null. */
      async findUser(provider: string, id: string) {
        const identity = await find(provider, { id })
        return identity ? users.findAuthUser(identity.userId) : null
      },

      /** Signs in the person a provider described, and creates their account the first time. */
      async signIn(
        provider: string,
        profile: ProviderProfile,
        arrival: Arrival
      ) {
        const { client } = arrival
        const known = await signInKnown(provider, profile, client)
        if (known) return known
        try {
          return await signUp(provider, profile, arrival)
        } catch (error) {
          const isTaken =
            error instanceof UniqueConflictError ||
            (error instanceof AppError &&
              ["EMAIL_TAKEN", "SIGN_UP_DISABLED"].includes(error.code))
          // The same person may have finished in another tab meanwhile.
          const created =
            isTaken && (await signInKnown(provider, profile, client))
          if (created) return created
          throw error
        }
      },

      /**
       * Lets the caller sign in with one more account, whose address may differ
       * from theirs. They stay signed in on the session they have.
       */
      async connect(
        provider: string,
        profile: ProviderProfile,
        caller: Caller
      ) {
        const { name } = providers.describe(provider)
        const add = () =>
          transaction(async () => {
            // The session may have ended while the provider answered, as with a
            // password reset, which has to leave no other way in.
            const { authUser } = await sessions.requireRecent(
              caller,
              stateMinutes
            )
            const existing = await find(provider, profile)
            if (existing && existing.userId !== authUser.id) {
              throw appError(
                "IDENTITY_TAKEN",
                `Another account here already uses this ${name} account.`
              )
            }
            if (!existing) {
              await identities.create({
                userId: authUser.id,
                provider,
                providerUserId: profile.id,
                email: profile.email,
              })
            }
            return { authUser, session: undefined }
          })
        try {
          return await add()
        } catch (error) {
          // Someone connected it at the same moment, so it's there to find now.
          if (error instanceof UniqueConflictError) return add()
          throw error
        }
      },

      /** How a user can sign in, oldest connection first. */
      async methods(userId: string) {
        const { passwordHash } = await users.getWithHash(userId)
        const connected = await identities.findMany({
          select: ["id", "provider", "email", "createdAt"],
          where: ["userId", userId],
          orderBy: [["createdAt", "asc"]],
        })
        return {
          hasPassword: passwordHash !== null,
          identities: connected.map(({ provider, ...identity }) => ({
            ...identity,
            provider: providers.describe(provider),
          })),
        }
      },

      /** Disconnects an account, unless the user couldn't sign in any more. */
      remove(userId: string, id: string) {
        // In one transaction, so two at once can't each count on the other.
        return transaction(async () => {
          const connected = await identities.findMany({
            select: ["id", "provider"],
            where: ["userId", userId],
          })
          const identity = connected.find((identity) => identity.id === id)
          // Another user's connection looks the same as a missing one.
          if (!identity) {
            throw appError(
              "IDENTITY_NOT_FOUND",
              "You have no connected account with this ID."
            )
          }
          const remains = connected.some(
            (other) => other !== identity && providers.isReady(other.provider)
          )
          if (!remains && (await users.findPasswordHash(userId)) === null) {
            throw appError(
              "LAST_SIGN_IN_METHOD",
              "This is your only way to sign in. Set a password or connect another account first."
            )
          }
          await identities.delete(identity.id)
          return { id: identity.id }
        })
      },

      /** Disconnects every account, so none of them opens this one any more. */
      async removeAll(userId: string) {
        const connected = await identities.findMany({
          select: ["id"],
          where: ["userId", userId],
        })
        for (const { id } of connected) await identities.delete(id)
      },
    }
  },
})
