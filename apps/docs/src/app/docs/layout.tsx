import { findPath, type Folder, type Node } from "fumadocs-core/page-tree"
import { getLayoutTabs } from "fumadocs-ui/layouts/shared"
import { DocsLayout } from "fumadocs-ui/layouts/spacious"
import type { ReactNode } from "react"

import { GroupLabel, SidebarGroups } from "@/components/sidebar-groups"
import { baseOptions } from "@/lib/layout.shared"
import { directoryRoute } from "@/lib/shared"
import { source } from "@/lib/source"

// Group separators only in the sidebar, leaving route and search metadata intact.
function accordion(section: Node): Node {
  if (section.type !== "folder") return section
  const children: Node[] = []
  let group: Folder | undefined
  for (const node of section.children) {
    if (node.type === "separator") {
      group = {
        type: "folder",
        name: node.name,
        children: [],
        defaultOpen: false,
      }
      children.push(group)
    } else if (group) group.children.push(node)
    else children.push(node)
  }
  return {
    ...section,
    children: children.map((node) => {
      if (node.type !== "folder") return node
      const urls = node.children.flatMap((item) =>
        item.type === "page" && item.$ref ? [item.url] : []
      )
      if (node.index) urls.push(node.index.url)
      return {
        ...node,
        defaultOpen: false,
        name: <GroupLabel urls={urls}>{node.name}</GroupLabel>,
      }
    }),
  }
}

/** Where the switcher opens a section: its first page that's in the docs. */
function firstPage(section: Folder) {
  const page = findPath(
    section.children,
    (node) => node.type === "page" && node.url !== directoryRoute
  )?.at(-1)
  return page?.type === "page" ? page.url : undefined
}

export default function Layout({ children }: { children: ReactNode }) {
  const pages = source.getPageTree()
  const tree = { ...pages, children: pages.children.map(accordion) }
  return (
    <SidebarGroups>
      <DocsLayout
        tree={tree}
        tabs={getLayoutTabs(tree, {
          transform: (tab, section) => ({
            ...tab,
            url: section.index?.url ?? firstPage(section) ?? tab.url,
          }),
        })}
        sidebar={{ defaultOpenLevel: 0 }}
        {...baseOptions()}
      >
        {children}
      </DocsLayout>
    </SidebarGroups>
  )
}
