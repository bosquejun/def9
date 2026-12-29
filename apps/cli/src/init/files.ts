import { existsSync } from "node:fs"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname } from "node:path"

export const configPath = "src/def9.config.ts"

const config = `import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  modules: [auth()],
})
`

function tsconfig(include: string[]) {
  const options = {
    compilerOptions: {
      target: "ES2022",
      module: "NodeNext",
      lib: ["ES2022"],
      types: ["node"],
      strict: true,
      skipLibCheck: true,
      rewriteRelativeImportExtensions: true,
      rootDir: "src",
      outDir: "dist",
      noEmitOnError: true,
    },
    include,
    // Vite compiles a module's site, for a browser instead of Node.
    exclude: ["src/modules/*/web"],
  }
  return `${JSON.stringify(options, null, 2)}\n`
}

/** Writes a file only when nothing is there, so a repeated run keeps edits. */
async function createFile(path: string, text: string) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, text, { flag: "wx" })
}

export async function createConfig() {
  await createFile(configPath, config)
}

/**
 * Gives Def9 its own TypeScript config when the project already has one, so
 * neither has to compile the other's files. Returns the path to build with.
 */
export async function createTsconfig() {
  if (!existsSync("tsconfig.json")) {
    await createFile("tsconfig.json", tsconfig(["src"]))
    return { path: "tsconfig.json", created: true }
  }
  const path = "tsconfig.def9.json"
  if (existsSync(path)) return { path, created: false }
  await createFile(
    path,
    tsconfig([configPath, "src/server.ts", "src/modules/**/*.ts"])
  )
  return { path, created: true }
}

/** Keeps the database, which holds password hashes, and secrets out of git. */
export async function ignoreFiles() {
  const text = existsSync(".gitignore")
    ? await readFile(".gitignore", "utf8")
    : ""
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^\//, "").replace(/\/$/, ""))
  const missing = ["node_modules", "dist", ".data", ".env"].filter(
    (name) =>
      !lines.includes(name) && !(name === ".env" && lines.includes(".env*"))
  )
  if (!missing.length) return missing
  const separator = text && !text.endsWith("\n") ? "\n" : ""
  await writeFile(".gitignore", `${text}${separator}${missing.join("\n")}\n`)
  return missing
}
