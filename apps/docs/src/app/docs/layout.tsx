import type { Folder, Node } from "fumadocs-core/page-tree"
import { DocsLayout } from "fumadocs-ui/layouts/spacious"
import type { ReactNode } from "react"

import { GroupLabel, SidebarGroups } from "@/components/sidebar-groups"
import { baseOptions } from "@/lib/layout.shared"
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

export default function Layout({ children }: { children: ReactNode }) {
  const tree = source.getPageTree()
  return (
    <SidebarGroups>
      <DocsLayout
        tree={{ ...tree, children: tree.children.map(accordion) }}
        sidebar={{ defaultOpenLevel: 0 }}
        {...baseOptions()}
      >
        {children}
      </DocsLayout>
    </SidebarGroups>
  )
}
