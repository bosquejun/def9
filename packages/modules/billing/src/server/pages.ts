import { readFileSync, readdirSync } from "node:fs"
import { appearanceSchema, pagesSchema, returnPaths } from "../pages.ts"
import { z } from "zod"

const assets = {
  js: "text/javascript",
  css: "text/css",
  woff2: "font/woff2",
  svg: "image/svg+xml",
} as const

export async function publicFiles(options: unknown, identity?: unknown) {
  const { returnPages } = z.object({ returnPages: pagesSchema }).parse(options)
  if (!returnPages) return []
  const appearance = appearanceSchema.parse(identity)
  const colors = appearance.branding?.colors
  const css = colors
    ? `:root,:root.dark{--primary:${colors.primary};--primary-foreground:${colors.foreground};--primary-hover:color-mix(in srgb,var(--primary),var(--foreground) 8%);--primary-pressed:color-mix(in srgb,var(--primary),var(--foreground) 14%)}`
    : ""
  const root = new URL("../../dist/pages/", import.meta.url)
  const html = readFileSync(new URL("index.html", root), "utf8").replace(
    "CONFIG_PLACEHOLDER",
    encodeURIComponent(JSON.stringify({ ...returnPages, appearance }))
  )
  const body = Buffer.from(html)
  return [
    ...returnPaths.map((name) => ({
      path: "/billing/" + name,
      type: "text/html" as const,
      body,
    })),
    ...readdirSync(new URL("assets/", root)).map((name) => {
      const extension = name.split(".").at(-1) as keyof typeof assets
      const type = assets[extension]
      if (!type) throw new Error("Unsupported billing asset: " + name)
      return {
        path: "/billing/assets/" + name,
        type,
        body: Buffer.concat([
          readFileSync(new URL("assets/" + name, root)),
          Buffer.from(type === "text/css" ? css : ""),
        ]),
      }
    }),
  ]
}
