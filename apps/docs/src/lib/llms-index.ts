import type { Folder } from "fumadocs-core/page-tree"

import {
  appName,
  description,
  githubUrl,
  moduleDescription,
  siteUrl,
} from "./shared.ts"
import { markdownUrl, source } from "./source.ts"

const address = (path: string) => new URL(path, siteUrl).href

/** Every page in a folder, in the sidebar's order. */
const pagesIn = (folder: Folder): string[] => [
  ...(folder.index ? [folder.index.url] : []),
  ...folder.children.flatMap((node) =>
    node.type === "folder"
      ? pagesIn(node)
      : node.type === "page"
        ? [node.url]
        : []
  ),
]

/** What an AI agent reads first, in the format of llmstxt.org. */
export function llmsIndex() {
  const byUrl = new Map(source.getPages().map((page) => [page.url, page]))
  // Resource links repeat in every sidebar. Only index actual docs once.
  const listed = new Set<string>()
  const sections = source.getPageTree().children.flatMap((node) => {
    if (node.type !== "folder") return []
    const links = pagesIn(node).flatMap((url) => {
      const page = byUrl.get(url)
      if (!page || listed.has(url)) return []
      listed.add(url)
      const { title, seo } = page.data
      return `- [${title}](${address(markdownUrl(url))}): ${seo.description}`
    })
    return [`## ${String(node.name)}`, links.join("\n")]
  })
  return `${[
    `# ${appName}`,
    `> ${description}`,
    moduleDescription,
    `${appName} is in preview, so its APIs can still change. Its packages are on npm under @def9, and the code is at ${githubUrl}. Start an app with npx @def9/cli create my-app. Apps need Node 24 or newer, and run on Fastify with SQLite or Postgres. Its modules so far: auth, organizations, billing and admin. Every page below is Markdown. For all of them in one file, read ${address("/llms-full.txt")}.`,
    ...sections,
  ].join("\n\n")}\n`
}
