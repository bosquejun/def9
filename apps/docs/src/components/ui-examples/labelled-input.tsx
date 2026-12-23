"use client"
import { LabelledInput } from "@def9/ui/components/labelled-input"
import { useState } from "react"
export default function Example() {
  const [name, setName] = useState("Studio")
  return (
    <LabelledInput
      label="Project"
      hint="Visible to everyone on the team."
      value={name}
      error={name.trim() ? undefined : "Enter a project name."}
      onChange={(e) => setName(e.target.value)}
    />
  )
}
