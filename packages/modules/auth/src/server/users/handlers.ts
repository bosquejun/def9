import { usersModel } from "../models.ts"
import type { AuthHandlers } from "../types.ts"
import { usersPolicy } from "./policy.ts"
import { usersService } from "./service.ts"

export const userHandlers: AuthHandlers = {
  async getMe({ authUser, use, error }) {
    const user = await use(usersService).findOwn(authUser)
    if (!user) throw error("SIGN_IN_REQUIRED")
    return user
  },
  async updateMe({ authUser, input, use, error }) {
    const user = await use(usersService).rename(authUser, input.name)
    if (!user) throw error("SIGN_IN_REQUIRED")
    return user
  },
  users: {
    model: usersModel,
    policy: usersPolicy,
    afterRemove: ({ row, use }) => use(usersService).announceRemoval(row.id),
  },
}
