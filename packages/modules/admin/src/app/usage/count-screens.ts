import type { z } from "zod"
import { useLocation } from "@tanstack/react-router"
import { useEffect } from "react"

import { screenOwner } from "../../contract.ts"
import { useShell } from "../shell/context.ts"

export type ScreenOwner = z.infer<typeof screenOwner>

/** Whose screen an address shows. An app's own modules are never named. */
export function ownerOf(pathname: string): ScreenOwner {
  const [first, ...rest] = pathname.split("/").filter(Boolean)
  const id = first === "settings" ? rest[0] : first
  if (id === undefined) return "home"
  const { success, data } = screenOwner.safeParse(id)
  return success && data !== "home" ? data : "custom"
}

/** Counts each module whose screens are opened, while the app collects usage. */
export function useCountScreens(collectsUsage: boolean) {
  const { countScreen } = useShell()
  const { pathname } = useLocation()
  const owner = ownerOf(pathname)
  useEffect(() => {
    if (collectsUsage) countScreen(owner)
  }, [collectsUsage, countScreen, owner])
}
