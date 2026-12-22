"use client"

import { Loader } from "@def9/ui/components/loader"
import { Skeleton } from "@def9/ui/components/skeleton"
import { EmptyState } from "@def9/ui/components/empty-state"
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@def9/ui/components/tabs"
export default function Example() {
  return (
    <Tabs defaultValue="loading">
      <TabsList aria-label="Example state">
        <TabsTrigger value="loading">Loading</TabsTrigger>
        <TabsTrigger value="empty">Empty</TabsTrigger>
      </TabsList>
      <TabsContent value="loading">
        <Loader label="Loading tasks" />
        <Skeleton className="h-8 w-full" />
      </TabsContent>
      <TabsContent value="empty">
        <EmptyState>No tasks match this filter.</EmptyState>
      </TabsContent>
    </Tabs>
  )
}
