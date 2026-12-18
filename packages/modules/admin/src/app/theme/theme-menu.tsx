import { Button } from "@def9/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@def9/ui/components/dropdown-menu"
import { DarkModeIcon } from "@hugeicons/core-free-icons"
import { Icon } from "@def9/ui/components/icon"

import { themes, useTheme, type Theme } from "./theme.ts"

const labels: Record<Theme, string> = {
  dark: "Dark",
  light: "Light",
  system: "System",
}

/** Dark, light or system. Pass a class to line the button up with its row. */
export function ThemeMenu({ className }: { className?: string }) {
  const [theme, setTheme] = useTheme()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className={className ?? "-mr-space-xsmall"}
            aria-label="Theme"
          />
        }
      >
        <Icon icon={DarkModeIcon} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value: Theme) => setTheme(value)}
        >
          {themes.map((value) => (
            <DropdownMenuRadioItem key={value} value={value} closeOnClick>
              {labels[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
