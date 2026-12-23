import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { Kbd } from "@def9/ui/components/command"
import { Search01Icon } from "@hugeicons/core-free-icons"
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"

import { SearchDialog } from "./dialog.tsx"

const OpenSearch = createContext<() => void>(() => {})

const shortcut = /Mac|iP(hone|ad)/.test(navigator.userAgent) ? "⌘K" : "Ctrl K"

/** Holds the dialog, which ⌘K or Ctrl+K opens from any page. */
export function SearchProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || event.altKey || event.shiftKey)
        return
      if (!event.metaKey && !event.ctrlKey) return
      event.preventDefault()
      setOpen((current) => !current)
    }
    window.addEventListener("keydown", listen)
    return () => window.removeEventListener("keydown", listen)
  }, [])
  return (
    <OpenSearch value={() => setOpen(true)}>
      {children}
      <SearchDialog open={open} onOpenChange={setOpen} />
    </OpenSearch>
  )
}

/**
 * The top bar's way in: shaped like a field so it reads as search, and only an
 * icon on a phone.
 */
export function HeaderSearch() {
  const openSearch = useContext(OpenSearch)
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={openSearch}
        className="w-48 justify-start text-muted-foreground max-md:hidden"
      >
        <Icon icon={Search01Icon} />
        Search
        <Kbd className="ml-auto">{shortcut}</Kbd>
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        className="md:hidden"
        aria-label="Search"
        onClick={openSearch}
      >
        <Icon icon={Search01Icon} />
      </Button>
    </>
  )
}
