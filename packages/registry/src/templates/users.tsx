"use client"
import { useState } from "react"
import { Button } from "@def9/ui/components/button"
import { StatsCards } from "../blocks/stats-cards.tsx"
import { PermissionGate } from "../blocks/permission-gate.tsx"
import { DetailPanel } from "../blocks/detail-panel.tsx"
import { PageHeader } from "../blocks/page-header.tsx"
export default function Users() {
  const [editor, setEditor] = useState(false)
  const [allowed, setAllowed] = useState(true)
  return (
    <div className="grid gap-space-medium">
      <PageHeader
        title="Team"
        actions={
          <Button
            variant="outline"
            aria-pressed={allowed}
            onClick={() => setAllowed(!allowed)}
          >
            Manage roles {allowed ? "on" : "off"}
          </Button>
        }
      />
      <StatsCards values={{ Members: 1, Editors: Number(editor) }} />
      <DetailPanel
        values={{ Name: "Jo Cruz", Role: editor ? "Editor" : "Viewer" }}
      />
      <PermissionGate
        allowed={allowed}
        fallback="Only managers can edit roles."
      >
        <Button onClick={() => setEditor(!editor)}>
          {editor ? "Remove editor role" : "Make editor"}
        </Button>
      </PermissionGate>
    </div>
  )
}
