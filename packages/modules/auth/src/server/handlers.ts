import { defineHandlers } from "def9/server"

import auth from "../index.ts"
import { accountsService } from "./services.ts"

const handlers: ReturnType<typeof defineHandlers<typeof auth>> = defineHandlers(
  auth,
  {
    getSession: ({ user, use }) => use(accountsService).describe(user),
    async signUp({ input, use, session }) {
      const accounts = use(accountsService)
      const { user, session: started } = await accounts.signUp(input)
      if (started) session.set(started.token, { expiresAt: started.expiresAt })
      return accounts.describe(user)
    },
    async signIn({ input, use, session }) {
      const accounts = use(accountsService)
      const { user, session: started } = await accounts.signIn(
        input.email,
        input.password
      )
      if (started) session.set(started.token, { expiresAt: started.expiresAt })
      return accounts.describe(user)
    },
    async signOut({ use, session }) {
      await use(accountsService).signOut(session.token)
      session.clear()
      return { success: true as const }
    },
    createToken: ({ input, user, use }) =>
      use(accountsService).createToken(user.id, input),
    async revokeToken({ input, user, use }) {
      await use(accountsService).revokeToken(user.id, input.id)
      return { success: true as const }
    },
  }
)

export default handlers
