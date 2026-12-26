import { TenantAvatar } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { Input } from "@def9/ui/components/input"
import { useId, useRef, useState } from "react"

import { logoFrom } from "./logo.ts"

export const logoHint =
  "Shows in the sidebar and the browser tab, and where people sign in or join. A square image looks best."

/** Picks a logo, and shows it as it will look, or the initials without one. */
export function LogoField({
  name,
  value,
  onChange,
}: {
  /** The organization's name, for the initials. */
  name: string
  value: string | null
  onChange: (logo: string | null) => void
}) {
  const id = useId()
  const [failed, setFailed] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const choose = useRef<HTMLButtonElement>(null)

  async function pick(picked: File) {
    try {
      onChange(await logoFrom(picked))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }

  return (
    <div
      role="group"
      aria-labelledby={id}
      aria-describedby={`${id}-note`}
      className="grid gap-space-xsmall"
    >
      <span id={id} className="text-sm leading-snug font-medium">
        Logo
      </span>
      <div className="flex flex-wrap items-center gap-space-small">
        <TenantAvatar name={name} logo={value} size="lg" />
        <Button
          ref={choose}
          type="button"
          variant="outline"
          onClick={() => file.current?.click()}
        >
          {value ? "Change logo" : "Choose an image"}
        </Button>
        {value ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onChange(null)
              // This button goes away, and would take the focus with it.
              choose.current?.focus()
            }}
          >
            Use initials
          </Button>
        ) : null}
        <Input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={({ currentTarget }) => {
            const [picked] = currentTarget.files ?? []
            if (picked) void pick(picked)
            // Picking the same file again counts as a change.
            currentTarget.value = ""
          }}
        />
      </div>
      <p
        key={failed ? "error" : "hint"}
        id={`${id}-note`}
        role={failed ? "alert" : undefined}
        className={
          failed
            ? "text-sm text-pretty text-error"
            : "text-sm text-pretty text-muted-foreground"
        }
      >
        {failed
          ? "Your browser can’t read this file as an image. Try a PNG, JPEG or WebP."
          : logoHint}
      </p>
    </div>
  )
}
