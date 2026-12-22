import {
  defineContract,
  defineModule,
  extension,
  mutation,
  query,
} from "@def9/core"
import { defineHandlers, defineService } from "@def9/core/server"
import { z } from "zod"

import { feedback } from "./feedback.ts"

/** Asks the app to deliver a note. The binding returns the delivery's ID. */
export const notify = extension({
  description: "Delivers a note to someone.",
  input: z.object({ to: z.string().min(1) }),
  output: z.object({ id: z.string().min(1) }),
})

export const notes = defineModule({
  id: "notes",
  contract: defineContract({
    extensionPoints: { notify },
    operations: {
      send: mutation({
        auth: "public",
        input: z.object({ to: z.string() }),
        output: z.object({ id: z.string() }),
      }),
      ping: query({
        auth: "public",
        input: z.object({}),
        output: z.object({ ok: z.boolean() }),
      }),
    },
  }),
})

export const delivery = defineService(notes, {
  setup: ({ use }) => {
    const deliver = use(notes.contract.extensionPoints.notify)
    return {
      send: (to: string): Promise<{ id: string }> => deliver({ to }),
    }
  },
})

/** Handlers whose `send` calls the extension point through a service. */
export function notesHandlers(
  options: Parameters<typeof defineHandlers<typeof notes>>[2] = {}
) {
  return defineHandlers(
    notes,
    {
      send: ({ input, use }) => use(delivery).send(input.to),
      ping: () => ({ ok: true }),
    },
    options
  )
}

export { feedback }
