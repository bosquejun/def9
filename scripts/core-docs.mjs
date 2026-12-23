// Copies the docs site's Markdown into the core, so an installed app has the
// docs of its own version. The site builds from the packages, so this can't be
// part of the core's build. `pack` runs it once both are built.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { dirname, join, posix } from "node:path"
import { fileURLToPath } from "node:url"

const site = fileURLToPath(new URL("../apps/docs/out/", import.meta.url))

export function writeCoreDocs({ cwd, manifest: { version } }) {
  const target = join(cwd, "docs")
  rmSync(target, { recursive: true, force: true })
  if (!existsSync(join(site, "llms.txt")))
    throw new Error("Build the docs site first, with bun run build.")

  // The site's own index says which pages exist and where their Markdown is.
  const index = readFileSync(join(site, "llms.txt"), "utf8")
  const pages = new Map()
  const list = index
    .slice(index.indexOf("\n## "))
    .replace(/\]\((https?:\/\/[^)\s]+\.md)\)/g, (_, address) => {
      const { pathname } = new URL(address)
      const name = pathname.replace(/^.*?\/docs(?=[/.])/, "").slice(1)
      const file = name === "md" ? "index.md" : name
      const route = file === "index.md" ? "/docs" : `/docs/${name.slice(0, -3)}`
      pages.set(route, { file, source: join(site, pathname) })
      return `](${file})`
    })
  if (!pages.size) throw new Error("The docs site's llms.txt lists no pages.")

  const write = (file, text) => {
    const path = join(target, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, `${text.trim()}\n`)
  }
  write(
    "llms.txt",
    `# Def9 ${version} docs\n\n> The documentation for this version of Def9. Every page is a Markdown file in this folder.\n${list}`
  )
  for (const { file, source } of pages.values()) {
    const to = (path) => posix.relative(posix.dirname(file), path)
    const text = readFileSync(source, "utf8")
      .replace(/(\]\(|href=")(\/docs[^)"#\s]*)/g, (_, before, route) => {
        const page = pages.get(route)
        if (!page) throw new Error(`${file} links to ${route}, not a page.`)
        return before + to(page.file)
      })
      // Copy the pinned UI examples with the guide for offline use.
      .replace(
        /\]\(\/(r\/(?:[\w-]+(?:\.[\w-]+)*\/)?[\w-]+\.json)\)/g,
        (_, path) => {
          write(path, readFileSync(join(site, path), "utf8"))
          return `](${to(path)})`
        }
      )
      // The site's index lists the newest version's pages.
      .replace(/\]\(https?:\/\/[^)\s]+\/llms\.txt\)/g, `](${to("llms.txt")})`)
    write(file, text)
  }
}
