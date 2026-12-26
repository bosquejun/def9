/** The request headers the REST adapter reads. Hosts pass these on. */
export const restRequestHeaders = [
  "authorization",
  "cookie",
  "origin",
  "sec-fetch-site",
  "user-agent",
  "def9-tenant",
  "idempotency-key",
] as const
