import { defineService } from "@def9/core/server"
import { appAgreed, disabledBy, isReporting } from "@def9/telemetry"

import admin from "../../index.ts"
import { usageModel, usageRowId } from "./model.ts"

/** What the app's admin decided about Def9's usage data. */
export const usageService = defineService(admin, {
  lifetime: "module",
  setup: ({ model, transaction }) => {
    const rows = model(usageModel)
    const read = () =>
      rows.findById(usageRowId, { select: ["shares", "reporterId"] })

    return {
      /** The ID the app reports under, or undefined unless someone agreed. */
      async reporter() {
        const row = await read()
        return row?.shares ? row.reporterId : undefined
      },

      /** Whether to count screens, and whether the choice is still to be made. */
      async state() {
        if (!isReporting()) return { collects: false, undecided: false }
        const row = await read()
        return { collects: Boolean(row?.shares), undecided: !row }
      },

      async describe() {
        const row = await read()
        return {
          shares: row?.shares ?? null,
          disabledBy: disabledBy() ?? null,
        }
      },

      async choose(shares: boolean) {
        const before = await transaction(async () => {
          const row = await read()
          if (row) await rows.update(usageRowId, { shares })
          else
            await rows.create({
              id: usageRowId,
              shares,
              reporterId: usageModel.createId(),
            })
          return row
        })
        if (shares && !before?.shares) appAgreed()
        return { success: true as const }
      },
    }
  },
})
