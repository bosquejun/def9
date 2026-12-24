import { defineService } from "@def9/core/server"

import planLimits from "../index.ts"

/** Reads the member limit from a plan, under the name the app chose. */
export const memberLimitService = defineService(planLimits, {
  setup: ({ options }) => ({
    /** How many members these limits allow, or null for any number. */
    in(limits: Readonly<Record<string, number | null>>) {
      const limit = limits[options.limit]
      // Guessing would either let everyone in or show people a limit of 0.
      if (limit === undefined) {
        throw new Error(
          `No billing plan has a limit named ${options.limit}. Add it to every plan's limits, or name another one with planLimits({ limit }).`
        )
      }
      return limit
    },
    message: (limit: number) => options.message({ limit }),
  }),
})
