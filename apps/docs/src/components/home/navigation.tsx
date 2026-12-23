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
import { useEffect, useReducer, type ReactNode } from "react"

import type { HomeSection } from "@/lib/home-navigation"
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

function Panel({
  section,
  drawing,
}: {
  section: HomeSection
  drawing?: ReactNode
}) {
  const Item = drawing ? NavbarMenuLink : Link
  const { overview, description, groups } = section
  return (
    <div className={styles.panel}>
      <Item href={overview.url} className={styles.overview} prefetch={false}>
        {drawing}
        <span className="flex items-center gap-space-xsmall font-semibold">
          {overview.title}
          <Icon
            icon={ArrowRight01Icon}
            className="size-4 text-blueprint-hover"
          />
        </span>
        {drawing && (
          <span className="text-sm text-muted-foreground">{description}</span>
        )}
      </Item>
      {groups.map(({ name, links }) => (
        <div key={name} className={styles.group}>
          <p className="px-space-small text-xs font-semibold">{name}</p>
          <ul aria-label={name}>
            {links.map(({ url, title, command, module }) => (
              <li key={url}>
                <Item href={url} prefetch={false} className={styles.link}>
                  {module && (
                    <Icon icon={moduleIcons[module]} className="size-4" />
                  )}
                  {command ? <code>{title}</code> : title}
                </Item>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

export function DesktopMenu({
  section,
  children,
}: {
  section: HomeSection
  children: ReactNode
}) {
  return (
    <NavbarMenu value={section.overview.url} className={styles.menu}>
      <NavbarMenuTrigger className={styles.trigger}>
        {section.title}
        <Icon icon={ArrowDown01Icon} />
      </NavbarMenuTrigger>
      <NavbarMenuContent keepMounted className={styles.content}>
        <Panel section={section} drawing={children} />
      </NavbarMenuContent>
    </NavbarMenu>
  )
}

export function MobileMenus({ sections }: { sections: HomeSection[] }) {
  return (
    <Accordion
      className={styles.mobile}
      onTransitionEnd={(event) => {
        // Closing a long section above the next one can move the new heading
        // out of view. Keep it visible without moving keyboard focus.
        if (event.propertyName !== "height") return
        expandedToggle(event.currentTarget)?.scrollIntoView({
          block: "nearest",
        })
      }}
    >
      {sections.map((section) => (
        <AccordionItem key={section.overview.url} value={section.overview.url}>
          <AccordionHeader>
            <AccordionTrigger className={styles.toggle}>
              {section.icon}
              {section.title}
            </AccordionTrigger>
          </AccordionHeader>
          <AccordionContent>
            <Panel section={section} />
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
