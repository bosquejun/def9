import { defineContract, defineEntity, mutation, query } from "@def9/core"
import { z } from "zod"

export const Entry = defineEntity({ schema: { title: z.string() } })

export const contract = defineContract({
  entity: Entry,
  operations: {
    listEntries: query({
      path: "/",
      auth: "public",
      input: z.object({}),
      output: z.array(Entry),
    }),
    readClock: query({
      auth: "public",
      input: z.object({}),
      output: z.object({ now: z.string() }),
    }),
    countReads: query({
      auth: "public",
      input: z.object({ label: z.string() }),
      output: z.object({ reads: z.number() }),
    }),
    addEntry: mutation({
      path: "/",
      input: z.object({ title: z.string().min(1) }),
      output: Entry,
    }),
  },
})
