import { ipGroup } from "@def9/core"

import type { AuthOptions } from "../../index.ts"

/**
 * The counters a wrong password adds to, strictest first. The limiter stops at
 * the first one that's full, so someone blocked by their own IP address can't
 * go on to use up the email's limit and lock its owner out.
 */
export function signInRules(
  limits: AuthOptions["signInLimits"],
  email: string,
  ip: string | undefined
) {
  const account = email.trim().toLowerCase()
  const byEmail = { ...limits.email, name: "sign-in-email", key: account }
  if (ip === undefined) return [byEmail]
  const network = ipGroup(ip)
  return [
    {
      ...limits.emailAndIp,
      name: "sign-in-email-ip",
      key: [account, network],
      clearOnSuccess: true,
    },
    { ...limits.ip, name: "sign-in-ip", key: network },
    byEmail,
  ]
}
