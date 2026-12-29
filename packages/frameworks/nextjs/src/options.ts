import { BlockList, isIP } from "node:net"

import { defineEnv } from "@def9/core"
import type { OuterFramework } from "@def9/core/adapters"
import { restEnv, type RestErrorReporter } from "@def9/http"
import { z } from "zod"

function isAddress(value: string) {
  const [address, bits, ...rest] = value.split("/")
  const version = isIP(address)
  if (!version || rest.length) return false
  if (bits === undefined) return true
  return /^\d{1,3}$/.test(bits) && Number(bits) <= (version === 4 ? 32 : 128)
}

const proxiesSchema = z.array(
  z
    .string()
    .refine(
      isAddress,
      "Expected the IP address or CIDR range of a proxy, such as 10.0.0.0/8"
    )
)

/** Environment variables a Next.js app reads for Def9, including the REST adapter's. */
export const nextjsEnv = defineEnv({
  ...restEnv.schema.shape,
  DEF9_TRUST_PROXY: z
    .string()
    .transform((value) =>
      value
        .split(",")
        .map((address) => address.trim())
        .filter(Boolean)
    )
    .pipe(proxiesSchema)
    .optional()
    .describe(
      "Addresses or CIDR ranges of the proxies in front of the app, separated by commas, so rate limits see the caller's IP. Not needed on Vercel."
    ),
})

const settingsSchema = z
  .strictObject({
    secureCookies: z
      .boolean()
      .optional()
      .describe(
        "Always sets the __Host- session cookie with Secure. On by default, or set by DEF9_SECURE_COOKIES. Turn off only for plain-HTTP development in browsers that refuse secure cookies on localhost."
      ),
    trustProxy: z
      .union([
        z.string().transform((address) => [address]),
        z.array(z.string()),
      ])
      .pipe(proxiesSchema)
      .default(() => nextjsEnv.values().DEF9_TRUST_PROXY ?? [])
      .describe(
        "Addresses or CIDR ranges of the proxies in front of the app, whose X-Forwarded-* headers to believe, so rate limits see the caller's IP. The app must be reachable only through them. Defaults to DEF9_TRUST_PROXY, else none. Not needed on Vercel."
      ),
    onError: z
      .custom<RestErrorReporter>((value) => typeof value === "function")
      .optional()
      .describe(
        "Receives unexpected errors behind 500 INTERNAL responses, with their request ID. Defaults to the module logger."
      ),
  })
  .describe("How a Next.js app serves Def9.")

export type NextjsSettings = z.output<typeof settingsSchema>

/**
 * Names Next.js as the app's framework in `def9.config.ts`. Next.js starts the
 * app, so this imports nothing from it: the `def9` command reads the same config.
 */
export function nextjs(
  options: z.input<typeof settingsSchema> = {}
): OuterFramework {
  return {
    startsDef9: true,
    name: "Next.js",
    commands: "next dev, or next build and next start",
    settings: settingsSchema.parse(options),
    env: nextjsEnv,
  }
}

/** The settings of a config that names Next.js, or an error that says what to change. */
export function readSettings(framework: unknown): NextjsSettings {
  const parsed = z
    .looseObject({ name: z.literal("Next.js"), settings: settingsSchema })
    .safeParse(framework)
  if (!parsed.success) {
    throw new Error(
      "createDef9() needs a config for Next.js. Set framework: nextjs() from @def9/nextjs/config in def9.config.ts."
    )
  }
  return parsed.data.settings
}

/** Matches the addresses of the trusted proxies. */
export function proxyList(proxies: readonly string[]) {
  const list = new BlockList()
  for (const proxy of proxies) {
    const [address, bits] = proxy.split("/")
    const family = isIP(address) === 4 ? "ipv4" : "ipv6"
    if (bits === undefined) list.addAddress(address, family)
    else list.addSubnet(address, Number(bits), family)
  }
  return (address: string) =>
    list.check(address, isIP(address) === 4 ? "ipv4" : "ipv6")
}
