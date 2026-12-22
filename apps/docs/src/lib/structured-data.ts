import { appName, description, siteUrl } from "./shared.ts"

const address = (path: string) => new URL(path, siteUrl).href
const ids = {
  site: address("/#website"),
  software: address("/#software"),
}

const graph = (...nodes: object[]) => ({
  "@context": "https://schema.org",
  "@graph": nodes,
})

/** The site, which every page is part of. */
const site = {
  "@type": "WebSite",
  "@id": ids.site,
  name: appName,
  url: address("/"),
  description,
  inLanguage: "en",
}

/** What Def9 is, which every page is about. */
const software = {
  "@type": "SoftwareSourceCode",
  "@id": ids.software,
  name: appName,
  url: address("/"),
  description,
  programmingLanguage: "TypeScript",
  runtimePlatform: "Node.js",
  license: "https://opensource.org/license/mit",
}

export const homeData = () => graph(site, software)

export type Question = { question: string; answer: string }

/** A docs page: the article, the way to it, and any questions it answers. */
export function articleData(page: {
  path: string
  title: string
  description: string
  /** The pages above this one and then itself, from the home page down. */
  trail: { name: string; path: string }[]
  questions: Question[]
  /** When it last changed, as an ISO date, if that's known. */
  modified?: string
}) {
  const url = address(page.path)
  return graph(
    site,
    software,
    {
      "@type": "TechArticle",
      "@id": `${url}#article`,
      headline: page.title,
      description: page.description,
      url,
      mainEntityOfPage: url,
      image: address("/social.png"),
      dateModified: page.modified,
      inLanguage: "en",
      isPartOf: { "@id": ids.site },
      about: { "@id": ids.software },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: page.trail.map(({ name, path }, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name,
        item: address(path),
      })),
    },
    ...(page.questions.length
      ? [
          {
            "@type": "FAQPage",
            "@id": `${url}#questions`,
            mainEntity: page.questions.map(({ question, answer }) => ({
              "@type": "Question",
              name: question,
              acceptedAnswer: { "@type": "Answer", text: answer },
            })),
          },
        ]
      : [])
  )
}

/** The questions under a page's "Common questions" heading, as plain text. */
export function commonQuestions(markdown: string): Question[] {
  const section =
    /^## Common questions.*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(
      markdown
    )?.[1]
  if (!section) return []
  return section
    .split(/^### /m)
    .slice(1)
    .map((part) => {
      const [heading = "", ...body] = part.split("\n")
      return {
        question: heading.replace(/\s*\[#[^\]]+\]\s*$/, ""),
        answer: body
          .join(" ")
          .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
          .replace(/[`*]/g, "")
          .replace(/\s+/g, " ")
          .trim(),
      }
    })
}
