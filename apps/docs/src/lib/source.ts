import { llms, loader } from "fumadocs-core/source"
import { metaSchema, pageSchema } from "fumadocs-core/source/schema"
import { defineDocs } from "fumadocs-mdx/macro"

import { docsRoute } from "./shared.ts"

const docs = defineDocs({
  dir: "content/docs",
  docs: { schema: pageSchema },
  meta: { schema: metaSchema },
})

export const source = loader(docs.toFumadocsSource(), { baseUrl: docsRoute })

/** Where a page's Markdown is served, for its copy button and for agents. */
export const markdownUrl = (url: string) => `/llms.mdx${url}.md`

export const docsLlms = llms(source, {
  renderPage: async (page) =>
    `# ${page.data.title} (${page.url})\n\n${await page.data.getText("processed")}`,
  renderUrl: (item) =>
    /^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url,
})
