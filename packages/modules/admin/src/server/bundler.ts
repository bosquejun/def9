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
  /^(?:react|react-dom|@tanstack\/react-(?:form|query|router)|@def9\/(?:admin-kit|client|ui)|@hugeicons\/(?:core-free-icons|react)|def9|zod)(?:\/|$)/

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

function viteConfig({ options, workDir }: Context): InlineConfig {
  return {
    configFile: false,
    root: workDir,
    base: `${options.path}/`,
    // Modules are installed code, so nothing here should expose the app's .env.
    envDir: false,
    cacheDir: `${workDir}/cache`,
    plugins: [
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
  context: Context & { port: number; apiUrl: string }
) {
  await writeSource(context)
  const server = await createServer({
    ...viteConfig(context),
    logLevel: "warn",
    server: {
      port: context.port,
      strictPort: true,
      // The admin and the API share an origin, as they do once built, so the
      // session cookie and the origin check need no setup.
      proxy: { "/api": context.apiUrl },
      // The app's workspace, which holds the modules, and nothing else.
      fs: { allow: [searchForWorkspaceRoot(context.workDir), appDir] },
    },
  })
  await server.listen()
  return {
    url: `http://localhost:${context.port}${context.options.path}/`,
    close: () => server.close(),
  }
}
