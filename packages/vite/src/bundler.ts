import { existsSync } from "node:fs"
import { join } from "node:path"

import type { SiteBuildContext, SiteDevelopContext } from "@def9/core/adapters"
import { build, createServer, type InlineConfig, type Plugin } from "vite"

type Context = Pick<SiteBuildContext, "path" | "root" | "workDir">

/**
 * Vite's base ends in a slash, and it answers 404 to the same address without
 * one, which is the address people type. This runs before that check.
 */
function redirectToBase(path: string): Plugin {
  return {
    name: "def9:redirect-to-base",
    configureServer({ middlewares }) {
      if (path === "/") return
      middlewares.use((request, response, next) => {
        const url = request.url ?? ""
        const query = url.slice(path.length)
        if (!url.startsWith(path) || (query && !query.startsWith("?"))) {
          return next()
        }
        response.writeHead(302, { location: `${path}/${query}` }).end()
      })
    },
  }
}

/** What Def9 decides. Everything else comes from the site's own vite.config. */
function viteConfig({ path, root, workDir }: Context): InlineConfig {
  if (!existsSync(join(root, "index.html"))) {
    throw new Error(
      `There is no index.html in ${root}. Put the Vite app there, or set root in viteSite().`
    )
  }
  return {
    root,
    base: path === "/" ? "/" : `${path}/`,
    // Two sites would overwrite each other's files in Vite's usual folder.
    cacheDir: join(workDir, "cache"),
    logLevel: "warn",
    plugins: [redirectToBase(path)],
  }
}

export async function buildSite(context: SiteBuildContext) {
  await build({
    ...viteConfig(context),
    build: {
      outDir: context.outDir,
      emptyOutDir: true,
      // The host caches this folder for good. Vite's own name for it could
      // also hold files from public/, whose names have no hash.
      assetsDir: "_assets",
      // The site's security policy only allows files from the app itself.
      assetsInlineLimit: 0,
    },
  })
}

export async function developSite(context: SiteDevelopContext) {
  const vite = await createServer({
    ...viteConfig(context),
    appType: "spa",
    server: { middlewareMode: true, hmr: { server: context.server } },
  })
  return {
    // Vite replaces its middlewares when its config changes.
    handle: (...[request, response]: Parameters<typeof vite.middlewares>) =>
      vite.middlewares(request, response),
    close: () => vite.close(),
  }
}
