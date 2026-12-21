import { HomeLayout } from "fumadocs-ui/layouts/home"
import type { ReactNode } from "react"

import { baseOptions } from "@/lib/layout.shared"
import { docsRoute } from "@/lib/shared"

const footerLinks = [
  { text: "Docs", url: docsRoute },
  { text: "Roadmap", url: "/docs/roadmap" },
  { text: "llms.txt", url: "/llms.txt" },
]

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <HomeLayout {...baseOptions()} links={[{ text: "Docs", url: docsRoute }]}>
      {children}
      <footer className="border-t">
        <div className="landing-width flex flex-wrap items-center justify-between gap-x-space-xlarge gap-y-space-small py-space-xlarge text-sm text-muted-foreground">
          <p>Def9 is open source under the MIT license.</p>
          <ul className="flex flex-wrap gap-x-space-xlarge">
            {footerLinks.map(({ text, url }) => (
              <li key={url}>
                <a
                  href={url}
                  className="inline-flex min-h-6 items-center hover:text-foreground"
                >
                  {text}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </footer>
    </HomeLayout>
  )
}
