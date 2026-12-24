import { defineJob } from "@def9/core/server"
import { z } from "zod"

import billing from "../../index.ts"
import { processingService } from "./processing.ts"

/** Copies a customer, or the prices, after the provider said something changed. */
export const processJob = defineJob(billing, {
  input: z.object({ providerCustomerId: z.string().nullable() }),
  attempts: 5,
  backoffMs: 2_000,
  timeoutMs: 120_000,
  run: ({ input, use }) =>
    use(processingService).process(input.providerCustomerId),
})
