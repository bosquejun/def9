import type { NextConfig } from "next"

export { nextjs, nextjsEnv } from "./options.ts"

/** Wraps the app's Next.js config with what Def9 needs. Your own settings stay. */
export async function withDef9(config: NextConfig = {}): Promise<NextConfig> {
  // def9.config.ts imports this file too, for nextjs(), and that ends up in the
  // server's bundle. What only a build needs stays out of it.
  const { extendConfig } = await import(
    /* turbopackIgnore: true */ "./with-def9.ts"
  )
  return extendConfig(config)
}
