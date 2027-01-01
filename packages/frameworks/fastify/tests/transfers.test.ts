import { fastify } from "@def9/fastify"
import { testTransfers } from "../../../http/tests/support/transfers.ts"
testTransfers("Fastify", () => fastify({ port: 0, requestTimeoutSeconds: 120 }))
