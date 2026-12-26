import { modulePath, settingsPath } from "@def9/admin-kit/host"
import { useTenant } from "@def9/admin-kit"
import { useContext } from "react"
import { ModulesContext } from "@def9/admin-kit/host"
import { useNavigate } from "@tanstack/react-router"
import {
  Home01Icon,
  Moon02Icon,
  PaintBoardIcon,
  Sun03Icon,
  PackageIcon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons"
import { toast } from "@def9/ui/components/sonner"

import {
  appearance,
  usageData,
  useManagesUsage,
  useVisible,
} from "../navigation/navigation.ts"
import { useShell } from "../shell/context.ts"
import { setTheme } from "../theme/theme.ts"
import { score } from "./match.ts"
import type { Entry, EntryGroup } from "./types.ts"

/** A module's name for a row, from its ID: "billing" reads as "Billing". */
export const moduleName = (id: string) =>
  id.charAt(0).toUpperCase() + id.slice(1).replaceAll("-", " ")

/** The pages and actions the person can reach, which need no server. */
export function useStaticEntries(): { actions: Entry[]; pages: Entry[] } {
  const { modules, access } = useShell()
  const installed = useContext(ModulesContext)
  const visible = useVisible()
  const managesUsage = useManagesUsage()
  const navigate = useNavigate()
  const { id: tenant } = useTenant()
  const go = (to: string) => () => void navigate({ to })

  const pages: Entry[] = [
    {
      id: "page:/",
      title: "Home",
      icon: Home01Icon,
      verb: "Open",
      choose: go("/"),
    },
    {
      id: "page:" + appearance.to,
      title: appearance.label,
      detail: "Settings",
      keywords: ["theme", "dark", "light"],
      icon: PaintBoardIcon,
      verb: "Open",
      choose: go(appearance.to),
    },
  ]
  if (managesUsage)
    pages.push({
      id: "page:" + usageData.to,
      title: usageData.label,
      detail: "Settings",
      keywords: ["telemetry", "tracking", "privacy", "consent"],
      icon: usageData.icon,
      verb: "Open",
      choose: go(usageData.to),
    })
  // What is on screen, which also covers the "system" choice.
  const dark = document.documentElement.classList.contains("dark")
  const actions: Entry[] = [
    {
      id: "theme",
      title: "Toggle theme",
      keywords: ["dark", "light", "appearance", "mode", "color"],
      icon: dark ? Sun03Icon : Moon02Icon,
      verb: "Run",
      choose: () => setTheme(dark ? "light" : "dark"),
    },
  ]

  for (const [id, module] of Object.entries(modules)) {
    const areas = [
      { items: module.nav, path: modulePath, detail: moduleName(id) },
      {
        items: module.settings.nav,
        path: settingsPath,
        detail: "Settings",
      },
    ]
    for (const { items, path, detail } of areas) {
      for (const item of items) {
        if (!visible(id, module, item)) continue
        const to = path(id, item.to)
        pages.push({
          id: "page:" + to,
          title: item.label,
          detail: item.group ?? detail,
          keywords: [detail, ...(item.keywords ?? [])],
          icon: item.icon ?? PackageIcon,
          verb: "Open",
          choose: go(to),
        })
      }
    }
    for (const action of module.search.actions) {
      if (!visible(id, module, action as never)) continue
      const { run } = action
      const to =
        action.to &&
        (action.area === "settings" ? settingsPath : modulePath)(id, action.to)
      actions.push({
        id: `action:${id}:${action.label}`,
        title: action.label,
        detail: moduleName(id),
        keywords: [moduleName(id), ...action.keywords],
        icon: action.icon ?? PlusSignIcon,
        verb: run ? "Run" : "Open",
        async choose() {
          if (to) return void navigate({ to })
          try {
            const { default: perform } = await run!()
            await perform({
              api: installed?.get(module.contract)?.api,
              signedOut: access.refresh,
            })
          } catch (error) {
            toast.error(
              error instanceof Error
                ? `${action.label} failed: ${error.message}`
                : `${action.label} failed. Try again.`
            )
          }
        },
      })
    }
  }
  // Without a tenant open, the same address can't be listed twice.
  return {
    actions,
    pages: [...new Map(pages.map((page) => [page.id + tenant, page])).values()],
  }
}

/** The matching pages and actions, best first. With nothing typed, all of them. */
export function staticGroups(
  term: string,
  { actions, pages }: { actions: Entry[]; pages: Entry[] }
): EntryGroup[] {
  const rank = (entries: Entry[]) =>
    entries
      .map((entry) => ({
        entry,
        score: score(term, entry.title, entry.keywords),
      }))
      .filter((match) => match.score > 0)
      .sort((a, b) => b.score - a.score)
  const groups = [
    { key: "pages", label: "Pages", matches: rank(pages) },
    { key: "actions", label: "Actions", matches: rank(actions) },
  ]
  // With a term, the group holding the best match comes first.
  if (term.trim()) {
    groups.sort(
      (a, b) => (b.matches[0]?.score ?? 0) - (a.matches[0]?.score ?? 0)
    )
  }
  return groups
    .filter(({ matches }) => matches.length)
    .map(({ key, label, matches }) => ({
      key,
      label,
      items: matches.map(({ entry }) => entry),
    }))
}
