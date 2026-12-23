"use client"
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@def9/ui/components/tabs"
export default function Example() {
  return (
    <Tabs defaultValue="open" className="items-center gap-space-medium">
      <TabsList aria-label="Task status">
        <TabsTrigger value="open">Open</TabsTrigger>
        <TabsTrigger value="done">Done</TabsTrigger>
      </TabsList>
      <TabsContent value="open">Review the launch notes</TabsContent>
      <TabsContent value="done">Invite the editors</TabsContent>
    </Tabs>
  )
}
