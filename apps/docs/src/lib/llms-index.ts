import type { Folder } from "fumadocs-core/page-tree"

import { appName, description, siteUrl } from "./shared.ts"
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
  const sections = source.getPageTree().children.flatMap((node) => {
    if (node.type !== "folder") return []
    const links = pagesIn(node).map((url) => {
      const { title, seo } = byUrl.get(url)!.data
      return `- [${title}](${address(markdownUrl(url))}): ${seo.description}`
    })
    return [`## ${String(node.name)}`, links.join("\n")]
  })
  return `${[
    `# ${appName}`,
    `> ${description}`,
    `${appName} is in preview and its packages aren't on npm yet. Apps need Node 24 or newer, and run on Fastify with SQLite. Its modules so far: auth, organizations and admin. Every page below is Markdown. For all of them in one file, read ${address("/llms-full.txt")}.`,
    ...sections,
  ].join("\n\n")}\n`
}
