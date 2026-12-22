"use client"

import { useFolder } from "fumadocs-ui/components/sidebar/base"
import { usePathname } from "next/navigation"
import {
  createContext,
  use,
  useEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react"

type Toggle = (open: boolean) => void
const OpenGroup = createContext<RefObject<Toggle | null> | null>(null)

export function SidebarGroups({ children }: { children: ReactNode }) {
  const currentRef = useRef<Toggle | null>(null)
  return <OpenGroup value={currentRef}>{children}</OpenGroup>
}

/** Let Fumadocs own focus, keyboard controls, animation and the mobile drawer. */
export function GroupLabel({
  children,
  urls,
}: {
  children: ReactNode
  urls: string[]
}) {
  const currentRef = use(OpenGroup)
  const folder = useFolder()
  const pathname = usePathname()
  const setOpen = folder?.setOpen
  useEffect(() => {
    if (urls.includes(pathname)) setOpen?.(true)
  }, [pathname, urls, setOpen])
  useEffect(() => {
    if (!currentRef || !folder?.open || !setOpen) return
    if (currentRef.current !== setOpen) currentRef.current?.(false)
    currentRef.current = setOpen
    return () => {
      if (currentRef.current === setOpen) currentRef.current = null
    }
  }, [currentRef, folder?.open, setOpen])
  return <>{children}</>
}
