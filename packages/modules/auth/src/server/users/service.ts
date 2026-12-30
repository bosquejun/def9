import type { AuthUser } from "@def9/core"
import { defineService, UniqueConflictError } from "@def9/core/server"
import type { z } from "zod"

import type { User } from "../../contract.ts"
import auth from "../../index.ts"
import { isService } from "../caller.ts"
import { usersModel } from "../models.ts"
import { rolesService } from "../roles/service.ts"

const { userRemoved } = auth.contract.events

const userFields = ["id", "email", "name", "createdAt", "updatedAt"] as const
const credentialFields = [...userFields, "passwordHash"] as const

type UserRow = z.output<typeof User>

export type NewUser = { email: string; password: string; name?: string }

/** Reads and writes stored users. The other services share it. */
export const usersService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, appError, use, events }) => {
    const users = model(usersModel)
    const roles = use(rolesService)

    /** The caller Def9 sees for a stored user, with the names of their roles. */
    async function toAuthUser(user: UserRow): Promise<AuthUser> {
      const held = await roles.rolesOf(user.id)
      return { ...user, roles: held.map(({ name }) => name) }
    }

    const emailTaken = () =>
      appError("EMAIL_TAKEN", "An account with this email already exists.")

    /** The caller's own account, or null for a program or someone stored elsewhere. */
    async function findOwn(caller: AuthUser) {
      if (isService(caller)) return null
      const key = usersModel.schema.shape.id.safeParse(caller.id)
      return key.success
        ? users.findById(key.data, { select: userFields })
        : null
    }

    return {
      toAuthUser,
      findOwn,

      /** Tells the app that someone's account is gone. */
      async announceRemoval(id: string) {
        await events.emit(userRemoved, { id })
      },

      /** Changes the caller's own name. */
      async rename(caller: AuthUser, name: string | null) {
        const user = await findOwn(caller)
        if (!user) return null
        await users.update(user.id, { name })
        return findOwn(caller)
      },

      emailTaken,

      /** Finds the caller for a user ID, or null when the user is gone. */
      async findAuthUser(id: string) {
        const key = usersModel.schema.shape.id.safeParse(id)
        const user = key.success
          ? await users.findById(key.data, { select: userFields })
          : null
        return user ? toAuthUser(user) : null
      },

      /** Finds a user with their password hash, or throws USER_NOT_FOUND. */
      async getWithHash(id: string) {
        const key = usersModel.schema.shape.id.safeParse(id)
        const user = key.success
          ? await users.findById(key.data, { select: credentialFields })
          : null
        if (!user) throw appError("USER_NOT_FOUND", `No user with ID ${id}`)
        return user
      },

      /** The stored password hash, or null when the user is gone. */
      async findPasswordHash(id: string) {
        const user = await users.findById(id as UserRow["id"], {
          select: ["passwordHash"],
        })
        return user?.passwordHash ?? null
      },

      async findByEmail(email: string) {
        const [user] = await users.findMany({
          select: credentialFields,
          where: ["email", email.toLowerCase()],
          limit: 1,
        })
        return user
      },

      /** Stores a new user. Without a password hash, they sign in some other way. */
      async create(input: {
        email: string
        name?: string | null
        passwordHash: string | null
      }) {
        try {
          const { passwordHash: _, ...user } = await users.create({
            email: input.email.toLowerCase(),
            name: input.name ?? null,
            passwordHash: input.passwordHash,
          })
          return user
        } catch (error) {
          // Another sign-up took the email after the caller checked it.
          if (error instanceof UniqueConflictError) throw emailTaken()
          throw error
        }
      },

      /**
       * Stores a new password hash. With `replaces`, only while that hash is
       * still the stored one, so a concurrent change is never overwritten.
       */
      setPasswordHash(
        id: UserRow["id"],
        passwordHash: string,
        replaces?: string
      ) {
        return users.update(
          id,
          { passwordHash },
          replaces === undefined
            ? undefined
            : { where: ["passwordHash", replaces] }
        )
      },
    }
  },
})
