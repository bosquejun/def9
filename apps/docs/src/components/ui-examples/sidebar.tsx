"use client"

import {
  SidebarProvider,
  Sidebar,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from "@def9/ui/components/sidebar"
import { Icon } from "@def9/ui/components/icon"
import {
  Layout01Icon,
  CheckListIcon,
  Settings02Icon,
} from "@hugeicons/core-free-icons"

const items = [
  { name: "UI overview", path: "/docs/ui", icon: Layout01Icon },
  { name: "Task editor", path: "/docs/ui/task-editor", icon: CheckListIcon },
  { name: "Sidebar", path: "/docs/ui/sidebar", icon: Settings02Icon },
]

export default function Example() {
  return (
    <SidebarProvider className="min-h-0 justify-center">
      <Sidebar
        collapsible="none"
        className="max-w-full rounded-md border p-space-small"
      >
        <SidebarContent>
          <SidebarMenu>
            {items.map(({ name, path, icon }) => (
              <SidebarMenuItem key={path}>
                <SidebarMenuButton
                  isActive={name === "Sidebar"}
                  render={
                    <a
                      href={path}
                      target="_top"
                      aria-current={name === "Sidebar" ? "page" : undefined}
                    />
                  }
                >
                  <Icon icon={icon} />
                  {name}
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarContent>
      </Sidebar>
    </SidebarProvider>
  )
}
