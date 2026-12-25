"use client"

import { Icon } from "@def9/ui/components/icon"
import { ArrowDown01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"
import Link from "fumadocs-core/link"
import {
  Accordion,
  AccordionContent,
  AccordionHeader,
  AccordionItem,
  AccordionTrigger,
} from "fumadocs-ui/components/ui/accordion"
import {
  NavbarMenu,
  NavbarMenuContent,
  NavbarMenuLink,
  NavbarMenuTrigger,
} from "fumadocs-ui/layouts/home/navbar"
import { Header } from "fumadocs-ui/layouts/home/slots/header"
import { usePathname } from "next/navigation"
import { useEffect, useReducer, type ReactNode } from "react"

import type { HomeLink, HomeMenu, HomeSection } from "@/lib/home-navigation"
import { moduleIcons } from "@/lib/modules"

import styles from "./navigation.module.css"

// The header's collapsible comes before the section accordions. Match its
// state rather than the translated label of the mobile menu button.
function expandedToggle(container: HTMLElement) {
  return container.querySelector<HTMLButtonElement>("button[data-panel-open]")
}

export function HomeHeader() {
  // Fumadocs owns both open states. Reset them when the triggers swap so a
  // desktop popup can't stay in its portal over the compact header.
  const [layout, resetHeader] = useReducer((key: number) => key + 1, 0)
  useEffect(() => {
    const desktop = window.matchMedia("(width >= 64rem)")
    desktop.addEventListener("change", resetHeader)
    return () => desktop.removeEventListener("change", resetHeader)
  }, [])

  return (
    <Header
      key={layout}
      className={styles.header}
      onClick={(event) => {
        // Pages that share this header would open behind the menu that led to
        // them. A click for a new tab isn't prevented, and keeps the menu.
        if (
          event.defaultPrevented &&
          event.target instanceof Element &&
          event.target.closest("a") &&
          event.currentTarget.querySelector('[aria-expanded="true"]')
        ) {
          resetHeader()
        }
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return
        const toggle = expandedToggle(event.currentTarget)
        if (!toggle) return
        event.preventDefault()
        toggle.click()
        toggle.focus()
      }}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          expandedToggle(event.currentTarget)?.click()
        }
      }}
    />
  )
}

function Overview({
  section: { overview, description },
  drawing,
}: {
  section: HomeSection
  drawing?: ReactNode
}) {
  const Item = drawing ? NavbarMenuLink : Link
  return (
    <Item href={overview.url} className={styles.overview} prefetch={false}>
      {drawing && (
        <span className={`${styles.stage} blueprint-sheet`}>{drawing}</span>
      )}
      <span className="flex items-center gap-space-xsmall font-semibold">
        {overview.title}
        <Icon icon={ArrowRight01Icon} className="size-4 text-blueprint-hover" />
      </span>
      {drawing && (
        <span className="text-sm text-muted-foreground">{description}</span>
      )}
    </Item>
  )
}

function Shortcuts({
  name,
  links,
  desktop,
}: HomeSection["groups"][number] & { desktop: boolean }) {
  const Item = desktop ? NavbarMenuLink : Link
  return (
    <ul aria-label={name}>
      {links.map(({ url, title, command, module }) => (
        <li key={url}>
          <Item href={url} prefetch={false} className={styles.link}>
            {module && <Icon icon={moduleIcons[module]} className="size-4" />}
            {command ? <code>{title}</code> : title}
          </Item>
        </li>
      ))}
    </ul>
  )
}

/** Desktop panels show a drawing for each section. The accordion has none. */
function Panel({
  sections,
  drawings,
}: {
  sections: HomeSection[]
  drawings?: ReactNode[]
}) {
  const desktop = Boolean(drawings)
  if (sections.length > 1) {
    return (
      <div className={`${styles.panel} ${styles.columns}`}>
        {sections.map((section, index) => (
          <div key={section.overview.url} className={styles.column}>
            <Overview section={section} drawing={drawings?.[index]} />
            {section.groups.map((group) => (
              <Shortcuts key={group.name} {...group} desktop={desktop} />
            ))}
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className={styles.panel}>
      <Overview section={sections[0]} drawing={drawings?.[0]} />
      {sections[0].groups.map((group) => (
        <div key={group.name} className={styles.group}>
          <p className="px-space-small text-xs font-semibold">{group.name}</p>
          <Shortcuts {...group} desktop={desktop} />
        </div>
      ))}
    </div>
  )
}

export function DesktopMenu({
  menu: { title, sections },
  drawings,
}: {
  menu: HomeMenu
  drawings: ReactNode[]
}) {
  return (
    <NavbarMenu value={title} className={styles.menu}>
      <NavbarMenuTrigger className={styles.trigger}>
        {title}
        <Icon icon={ArrowDown01Icon} />
      </NavbarMenuTrigger>
      <NavbarMenuContent keepMounted className={styles.content}>
        <Panel sections={sections} drawings={drawings} />
      </NavbarMenuContent>
    </NavbarMenu>
  )
}

function DirectLink(props: {
  href: string
  className: string
  children: ReactNode
}) {
  const current = usePathname() === props.href
  return (
    <Link
      {...props}
      prefetch={false}
      aria-current={current ? "page" : undefined}
    />
  )
}

export function DesktopLink({ link }: { link: HomeLink }) {
  return (
    <NavbarMenu className={styles.menu}>
      <DirectLink
        href={link.url}
        className={`${styles.trigger} inline-flex items-center text-sm`}
      >
        {link.title}
      </DirectLink>
    </NavbarMenu>
  )
}

export function MobileMenus({
  menus,
  links,
}: {
  menus: HomeMenu[]
  links: HomeLink[]
}) {
  return (
    <div className={styles.mobile}>
      <Accordion
        className={styles.accordion}
        onTransitionEnd={(event) => {
          // Closing a long section above the next one can move the new heading
          // out of view. Keep it visible without moving keyboard focus.
          if (event.propertyName !== "height") return
          expandedToggle(event.currentTarget)?.scrollIntoView({
            block: "nearest",
          })
        }}
      >
        {menus.map(({ title, icon, sections }) => (
          <AccordionItem key={title} value={title}>
            <AccordionHeader>
              <AccordionTrigger className={styles.toggle}>
                {icon}
                {title}
              </AccordionTrigger>
            </AccordionHeader>
            <AccordionContent>
              <Panel sections={sections} />
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      {links.map((link) => (
        <DirectLink
          key={link.url}
          href={link.url}
          className={`${styles.toggle} ${styles.direct}`}
        >
          {link.icon}
          {link.title}
        </DirectLink>
      ))}
    </div>
  )
}
