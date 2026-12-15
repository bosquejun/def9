import { usersModel } from "../models.ts"
import type { AuthHandlers } from "../types.ts"
import { usersPolicy } from "./policy.ts"

export const userHandlers: AuthHandlers = {
  users: { model: usersModel, policy: usersPolicy },
}
