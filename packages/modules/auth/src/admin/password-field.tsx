import { TextField } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { ViewIcon, ViewOffSlashIcon } from "@hugeicons/core-free-icons"
import { useState, type ComponentProps } from "react"

/** A password input with a button that shows or hides what's typed. */
export function PasswordField(
  props: Omit<ComponentProps<typeof TextField>, "type" | "end">
) {
  const [shown, setShown] = useState(false)
  // Names the field, so two of them on a page have different buttons.
  const action = `${shown ? "Hide" : "Show"} ${props.label.toLowerCase()}`
  return (
    <TextField
      {...props}
      type={shown ? "text" : "password"}
      autoCapitalize="none"
      spellCheck={false}
      end={
        <Button
          type="button"
          variant="ghost"
          className="h-full w-11 px-0 text-muted-foreground"
          aria-label={action}
          onClick={() => setShown(!shown)}
        >
          <Icon icon={shown ? ViewOffSlashIcon : ViewIcon} />
        </Button>
      }
    />
  )
}
