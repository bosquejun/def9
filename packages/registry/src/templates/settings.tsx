"use client"
import { useState } from "react"
import { Button } from "@def9/ui/components/button"
import { Label } from "@def9/ui/components/label"
import { Switch } from "@def9/ui/components/switch"
import { LabelledInput } from "@def9/ui/components/labelled-input"
import { SettingsSection } from "../blocks/settings-section.tsx"
export default function Settings() {
  const [saved, save] = useState({ name: "Studio", weekly: true })
  const [draft, set] = useState(saved)
  const changed = draft.name !== saved.name || draft.weekly !== saved.weekly
  return (
    <div className="grid gap-space-medium">
      <SettingsSection title="Workspace">
        <LabelledInput
          label="Name"
          value={draft.name}
          error={draft.name.trim() ? undefined : "Enter a name"}
          onChange={(e) => set({ ...draft, name: e.target.value })}
        />
        <Label>
          <Switch
            checked={draft.weekly}
            onCheckedChange={(weekly) => set({ ...draft, weekly })}
          />
          Weekly report
        </Label>
      </SettingsSection>
      <div className="flex flex-wrap items-center gap-space-small">
        <Button
          disabled={!changed || !draft.name.trim()}
          onClick={() => save(draft)}
        >
          Save
        </Button>
        <Button
          variant="outline"
          disabled={!changed}
          onClick={() => set(saved)}
        >
          Discard
        </Button>
        <span role="status">{changed ? "Unsaved changes" : "Up to date"}</span>
      </div>
    </div>
  )
}
