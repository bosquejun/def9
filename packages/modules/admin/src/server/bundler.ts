import { fileURLToPath } from "node:url"

import type { AdminAppContext } from "@def9/core/server"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import {
  build,
  createServer,
  searchForWorkspaceRoot,
  type InlineConfig,
  type Plugin,
} from "vite"

import type admin from "../index.ts"
import { appDir, writeSource } from "./source.ts"

type Context = AdminAppContext<typeof admin>

/**
 * Libraries that only work as one copy: a second React breaks hooks, and a
 * second kit or query client has its own empty context. Every module gets the
 * admin's copy, whatever it has installed itself.
 */
const shared =
  /^(?:react|react-dom|@tanstack\/react-(?:form|query|router)|@def9\/(?:admin-kit|client|core|ui)|@hugeicons\/(?:core-free-icons|react)|zod)(?:\/|$)/

function shareLibraries(): Plugin {
  const importer = fileURLToPath(import.meta.url)
  return {
    name: "def9:shared-libraries",
    enforce: "pre",
    resolveId(source, _importer, options) {
      if (!shared.test(source)) return null
      return this.resolve(source, importer, { ...options, skipSelf: true })
    },
  }
}

/**
 * The npm packages that modules with screens are installed from. The generated
 * entry loads their files directly, so Vite must not also bundle a copy of one
 * for another module's `import { contract } from "@def9/auth/contract"`. The
 * admin finds a module by its contract object, and a copy matches none.
 */
function installedPackages(entries: Context["entries"]) {
  const names = entries.flatMap(({ file }) => {
    const [, name] = /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(file) ?? []
    return name ? [name] : []
  })
  return [...new Set(names)]
}

/**
 * Vite's React plugin prepares react-dom by name from the app's folder, and
 * warns when only the admin has it. Vite finds it on its own anyway.
 */
function quietReactDom(): Plugin {
  return {
    name: "def9:quiet-react-dom",
    enforce: "post",
    config(config) {
      const deps = config.optimizeDeps
      if (deps?.include) {
        deps.include = deps.include.filter((name) => name !== "react-dom")
      }
    },
  }
}

/**
 * Vite's base ends in a slash, and it answers 404 to the same address without
 * one, which is the address people type. This runs before that check.
 */
function redirectToBase(path: string): Plugin {
  return {
    name: "def9:redirect-to-base",
    configureServer({ middlewares }) {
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

/**
 * Next.js turns `?raw` into `?raw=` when it passes a request on, and Vite only
 * knows the first. An icon imported as text would show its address instead.
 */
function restoreQueries(): Plugin {
  return {
    name: "def9:restore-queries",
    configureServer({ middlewares }) {
      middlewares.use((request, _response, next) => {
        request.url = request.url?.replace(/([?&][^=&]+)=(?=&|$)/g, "$1")
        next()
      })
    },
  }
}

function viteConfig({ options, workDir }: Context): InlineConfig {
  return {
    configFile: false,
    root: workDir,
    base: `${options.path}/`,
    // Modules are installed code, so nothing here should expose the app's .env.
    envDir: false,
    cacheDir: `${workDir}/cache`,
    plugins: [
      restoreQueries(),
      redirectToBase(options.path),
      shareLibraries(),
      react(),
      tailwindcss(),
      quietReactDom(),
    ],
  }
}

export async function buildApp(context: Context & { outDir: string }) {
  await writeSource(context)
  await build({
    ...viteConfig(context),
    logLevel: "warn",
    build: {
      outDir: context.outDir,
      emptyOutDir: true,
      // The admin's security policy only allows files from the app itself.
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 1500,
    },
  })
}

export async function developApp(
  context: Context & { port?: number; apiUrl?: string }
) {
  await writeSource(context)
  // Without an API to forward to, another server passes requests on to this
  // one. "localhost" can be the IPv6 address here and the IPv4 one there.
  const host = context.apiUrl ? "localhost" : "127.0.0.1"
  const server = await createServer({
    ...viteConfig(context),
    logLevel: "warn",
    optimizeDeps: { exclude: installedPackages(context.entries) },
    server: {
      host,
      // Not Vite's own first choice, which the app's other projects may expect.
      port: context.port ?? 39491,
      strictPort: context.port !== undefined,
      // The admin and the API share an origin, as they do once built, so the
      // session cookie and the origin check need no setup.
      proxy: context.apiUrl ? { "/api": context.apiUrl } : undefined,
      // Next.js removes the slash that the admin's address ends in, and then
      // no longer passes on a live connection to that address.
      ws: { path: "live" },
      // The app's workspace, which holds the modules, and nothing else.
      fs: { allow: [searchForWorkspaceRoot(context.appRoot), appDir] },
    },
  })
  await server.listen()
  const address = server.httpServer?.address()
  const port = typeof address === "object" ? address?.port : undefined
  return {
    url: `http://${host}:${port ?? context.port}${context.options.path}/`,
    close: () => server.close(),
  }
}
