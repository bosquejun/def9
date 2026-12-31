import type { NextConfig } from "next"

export { nextjs, nextjsEnv } from "./options.ts"

type ConfigFunction = (
  phase: string,
  context: { defaultConfig: NextConfig }
) => NextConfig | Promise<NextConfig>

/**
 * Wraps the app's Next.js config with what Def9 needs. Your own settings stay.
 * It returns a function, which Next.js calls with what it's about to do, so
 * keep this one outermost when you use other wrappers.
 */
export function withDef9(config: NextConfig | ConfigFunction = {}) {
  return async (...args: Parameters<ConfigFunction>): Promise<NextConfig> => {
    // def9.config.ts imports this file too, for nextjs(), and that ends up in
    // the server's bundle. What only a build needs stays out of it.
    const { extendConfig } = await import(
      /* turbopackIgnore: true */ "./with-def9.ts"
    )
    const own = typeof config === "function" ? await config(...args) : config
    return extendConfig(own, args[0])
  }
}
