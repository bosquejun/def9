import { existsSync } from "node:fs"
import { relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * Finds the file a module's loader imports, without running it. `loader` is the
 * module's field, and `found` says in messages what its files hold.
 */
export async function findImportedFile(
  moduleId: string,
  load: () => Promise<unknown>,
  { loader, found }: { loader: string; found: string }
) {
  const { registerHooks } = await import("node:module")
  if (typeof registerHooks !== "function") {
    throw new Error(
      `Building the ${loader} needs Node 24 or newer. Run the def9 command with Node.`
    )
  }
  let url: string | undefined
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      url ??= next(specifier, context).url
      return {
        url: "data:text/javascript,",
        format: "module",
        shortCircuit: true,
      }
    },
  })
  try {
    await load()
  } catch (error) {
    throw new Error(`Could not find the ${found} of module ${moduleId}`, {
      cause: error,
    })
  } finally {
    hooks.deregister()
  }
  if (!url?.startsWith("file:")) {
    throw new Error(
      `The ${loader} loader of module ${moduleId} must import a file, as () => import("./${loader}/index.ts")`
    )
  }
  return fileURLToPath(url)
}

/**
 * The app's own files are read from `src/`, so an edit shows up without
 * compiling. Installed packages only ship compiled files.
 */
export function sourceOf(appRoot: string, file: string) {
  const path = relative(resolve(appRoot, "dist"), file)
  if (path.startsWith("..") || resolve(path) === path) return file
  const base = resolve(appRoot, "src", path.replace(/\.js$/, ""))
  return (
    [`${base}.ts`, `${base}.tsx`].find((source) => existsSync(source)) ?? file
  )
}
