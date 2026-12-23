import type { AuthUser, Tenant } from "@def9/core"
import { defineHandlers, type Actor } from "@def9/core/server"
import { z } from "zod"

import billing from "../index.ts"
import { checkoutService } from "./account/checkout.ts"
import { payerOf } from "./account/payer.ts"
import { portalService } from "./account/portal.ts"
import { accountService } from "./account/service.ts"
import { customersService } from "./customers/service.ts"
import { catchUpJob } from "./events/catch-up.ts"
import { inboxService } from "./events/inbox.ts"
import { processJob } from "./events/jobs.ts"
import { overviewService } from "./overview/service.ts"
import { setupService } from "./overview/setup.ts"
import { plansService } from "./plans/service.ts"

const success = { success: true } as const

/** The organization or person the operation is about. */
async function payer(context: {
  tenant: Tenant | undefined
  authUser: AuthUser
  actor: Actor
  grantedPermissions: () => Promise<string[]>
  error: (code: "SIGN_IN_REQUIRED") => Error
}) {
  const found = await payerOf(context)
  if (!found) throw context.error("SIGN_IN_REQUIRED")
  return found
}

const handlers: ReturnType<typeof defineHandlers<typeof billing>> =
  defineHandlers(
    billing,
    {
      listPlans: ({ use }) => use(plansService).list(),
      getAccount: async (context) =>
        context.use(accountService).get(await payer(context)),
      refreshAccount: async (context) =>
        context.use(accountService).refresh(await payer(context)),
      startCheckout: async (context) => {
        const { use, input } = context
        const who = await payer(context)
        const back = use(accountService).goingTo(who, input.returnTo)
        return use(checkoutService).start(who, { ...input, back })
      },
      changePlan: async (context) => {
        const { use, input } = context
        const who = await payer(context)
        const back = use(accountService).goingTo(who, input.returnTo)
        return use(portalService).change(who, { ...input, back })
      },
      cancelSubscription: async (context) =>
        context.use(accountService).cancel(await payer(context)),
      resumeSubscription: async (context) =>
        context.use(accountService).resume(await payer(context)),
      openPortal: async (context) => {
        const { use, input } = context
        const who = await payer(context)
        const back = use(accountService).goingTo(who, input.returnTo)
        return use(portalService).open(who, input.page, back)
      },
      listInvoices: async (context) =>
        context
          .use(accountService)
          .listInvoices(await payer(context), context.input.pagination),
      getInvoice: async (context) =>
        context
          .use(accountService)
          .getInvoice(await payer(context), context.input.id),

      getOverview: ({ use }) => use(overviewService).get(),
      listCustomers: ({ use, input: { pagination, ...filter } }) =>
        use(customersService).list(filter, pagination),
      getCustomer: ({ use, input }) => use(customersService).get(input.id),
      refreshCustomer: ({ use, input }) =>
        use(customersService).refresh(input.id),
      cancelCustomer: ({ use, input }) =>
        use(customersService).cancel(input.id, input.when),
      resumeCustomer: ({ use, input }) =>
        use(customersService).resume(input.id),
      listCustomerInvoices: ({ use, input: { pagination, ...filter } }) =>
        use(customersService).listInvoices(filter, pagination),
      getCustomerInvoice: ({ use, input }) =>
        use(customersService).getInvoice(input.id),

      getMode: ({ use }) => use(setupService).mode(),
      getSetup: ({ use }) => use(setupService).get(),
      refreshPlans: async ({ use }) => {
        await use(plansService).refresh()
        return success
      },
      listEvents: ({ use, input: { pagination, ...filter } }) =>
        use(setupService).listEvents(filter, pagination),
      retryEvent: async ({ use, input, error }) => {
        if (await use(inboxService).retry(input.id)) return success
        throw error("EVENT_NOT_FOUND")
      },
      receiveStripeEvent: async ({ use, input }) => {
        await use(inboxService).receive(
          input.body,
          input.headers["stripe-signature"]
        )
        return success
      },
    },
    {
      jobs: { process: processJob, catchUp: catchUpJob },
      extensions: {
        async resolveCustomer({ type, user }) {
          const { data: email = null } = z.email().safeParse(user.email)
          // An organization isn't called after the person who happened to pay.
          return { name: type === "user" ? user.name : null, email }
        },
      },
    }
  )

export default handlers
