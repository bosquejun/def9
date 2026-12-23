import { useSyncExternalStore } from "react"

export const themes = ["dark", "light", "system"] as const
export type Theme = (typeof themes)[number]

const storageKey = "def9-admin-theme"
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)")
const listeners = new Set<() => void>()

/** Dark until the person chooses. A browser may also refuse storage. */
function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(storageKey)
    return themes.find((theme) => theme === saved) ?? "dark"
  } catch {
    return "dark"
  }
}

let current = readTheme()

/** Puts the theme on the page, and keeps it in step with the system's. */
export function applyTheme() {
  const render = () =>
    document.documentElement.classList.toggle(
      "dark",
      current === "dark" || (current === "system" && prefersDark.matches)
    )
  listeners.add(render)
  prefersDark.addEventListener("change", render)
  render()
}

export function setTheme(theme: Theme) {
  current = theme
  try {
    localStorage.setItem(storageKey, theme)
  } catch {
    // The choice then lasts until the page closes.
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function useTheme() {
  return [useSyncExternalStore(subscribe, () => current), setTheme] as const
}
