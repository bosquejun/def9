import { HomeLayout } from "fumadocs-ui/layouts/home"
import type { ReactNode } from "react"

import { baseOptions } from "@/lib/layout.shared"
import { docsRoute, githubUrl, npmUrl } from "@/lib/shared"

const footerLinks = [
  { text: "Docs", url: docsRoute },
  { text: "Install", url: "/docs/install" },
  { text: "Tutorial", url: "/docs/waitlist" },
  { text: "Roadmap", url: "/docs/roadmap" },
  { text: "llms.txt", url: "/llms.txt" },
  { text: "GitHub", url: githubUrl },
  { text: "npm", url: npmUrl },
]

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <HomeLayout {...baseOptions()} links={[{ text: "Docs", url: docsRoute }]}>
      {children}
      <footer className="border-t">
        <div className="landing-width flex flex-col gap-space-xxlarge overflow-hidden pt-space-xxlarge text-sm text-muted-foreground">
          <div className="flex flex-wrap items-center justify-between gap-x-space-xxlarge gap-y-space-small">
            <p>Open source under the MIT license.</p>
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
          <img
            src="/def9-animated.svg"
            alt=""
            width={2816}
            height={1024}
            loading="lazy"
            className="footer-wordmark h-auto w-full invert select-none dark:invert-0"
          />
        </div>
      </footer>
    </HomeLayout>
  )
}
