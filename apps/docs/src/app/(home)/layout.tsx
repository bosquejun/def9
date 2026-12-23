import { HomeLayout } from "fumadocs-ui/layouts/home"
import type { ReactNode } from "react"

import { HeaderDrawing } from "@/components/header-drawing"
import {
  DesktopLink,
  DesktopMenu,
  HomeHeader,
  MobileMenus,
} from "@/components/home/navigation"
import { homeNavigation } from "@/lib/home-navigation"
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
  const { menus, reference } = homeNavigation()
  return (
    <HomeLayout
      {...baseOptions()}
      slots={{ header: HomeHeader }}
      links={[
        {
          type: "custom",
          on: "nav",
          children: (
            <>
              {menus.map((menu) => (
                <DesktopMenu
                  key={menu.title}
                  menu={menu}
                  drawings={menu.sections.map(({ slugs }) => (
                    <HeaderDrawing key={slugs.join("/")} slugs={slugs} />
                  ))}
                />
              ))}
              <DesktopLink section={reference} />
            </>
          ),
        },
        {
          type: "custom",
          on: "menu",
          children: <MobileMenus menus={menus} reference={reference} />,
        },
      ]}
    >
      {children}
      <footer className="border-t">
        <div className="landing-width flex flex-col gap-space-xxlarge overflow-hidden pt-space-xxlarge text-sm text-muted-foreground">
          <div className="flex flex-wrap items-center justify-between gap-x-space-xxlarge gap-y-space-small">
            <p>
              Open source under the MIT license. Cloudflare counts visits to
              this site, without cookies.
            </p>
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
