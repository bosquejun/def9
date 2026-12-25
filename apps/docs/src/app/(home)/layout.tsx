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
  {
    title: "Learn",
    links: [
      { text: "Docs", url: docsRoute },
      { text: "Install", url: "/docs/install" },
      { text: "Build a waitlist module", url: "/docs/waitlist" },
      { text: "Build a multi-tenant API", url: "/docs/multi-tenant-api" },
      { text: "Build an admin panel", url: "/docs/admin-panel" },
    ],
  },
  {
    title: "Compare",
    links: [
      {
        text: "Def9 or a SaaS boilerplate?",
        url: "/docs/compare-saas-boilerplates",
      },
      { text: "Def9 or Better Auth?", url: "/docs/compare-better-auth" },
      { text: "Def9 or Wasp?", url: "/docs/compare-wasp" },
    ],
  },
  {
    title: "Project",
    links: [
      { text: "Roadmap", url: "/docs/roadmap" },
      { text: "GitHub", url: githubUrl },
      { text: "npm", url: npmUrl },
      { text: "llms.txt", url: "/llms.txt" },
    ],
  },
]

export default function Layout({ children }: { children: ReactNode }) {
  const { menus, links } = homeNavigation()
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
              {links.map((link) => (
                <DesktopLink key={link.url} link={link} />
              ))}
            </>
          ),
        },
        {
          type: "custom",
          on: "menu",
          children: <MobileMenus menus={menus} links={links} />,
        },
      ]}
    >
      {children}
      <footer className="border-t">
        <div className="landing-width flex flex-col gap-space-xxlarge overflow-hidden pt-space-xxlarge text-sm text-muted-foreground">
          <div className="flex flex-wrap justify-between gap-space-xxlarge">
            <p className="max-w-[36ch] text-pretty">
              Open source under the MIT license. Cloudflare counts visits to
              this site, without cookies.
            </p>
            <nav
              aria-label="Footer"
              className="flex flex-wrap gap-x-space-xxlarge gap-y-space-xlarge"
            >
              {footerLinks.map(({ title, links }) => (
                <div key={title} className="flex flex-col gap-space-small">
                  <p className="font-medium text-foreground">{title}</p>
                  <ul aria-label={title}>
                    {links.map(({ text, url }) => (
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
              ))}
            </nav>
          </div>
          <img
            src="/def9-animated.svg"
            alt=""
            width={2816}
            height={1024}
            loading="lazy"
            className="footer-wordmark h-auto w-full select-none dark:brightness-0 dark:invert"
          />
        </div>
      </footer>
    </HomeLayout>
  )
}
