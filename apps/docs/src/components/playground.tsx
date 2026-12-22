"use client"

import { Button } from "@def9/ui/components/button"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@def9/ui/components/tabs"
import { cn } from "@def9/ui/lib/utils"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { templateNames, type PreviewName } from "@/lib/previews"

const widths = {
  Fit: "100%",
  Phone: "375px",
  Tablet: "768px",
  Desktop: "1280px",
}
/** Whole screens need more room than one component. */
const isTemplate = (name: PreviewName) =>
  (templateNames as readonly string[]).includes(name)

/**
 * Shows an example beside its code. The example is a page of its own in a
 * frame, so its dialogs, menus, theme and breakpoints stay inside the preview.
 */
export function Playground({
  name,
  children,
}: {
  name: PreviewName
  children: ReactNode
}) {
  const container = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [dark, setDark] = useState(false)
  const [width, setWidth] = useState<keyof typeof widths>("Fit")
  const root = () => frame.current?.contentDocument?.documentElement

  // The frame follows the site's theme on its own, until the button changes it.
  useEffect(() => {
    const element = frame.current
    if (!element) return
    let observer: MutationObserver | undefined
    function watch() {
      const html = root()
      if (!html) return
      const read = () => setDark(html.classList.contains("dark"))
      observer?.disconnect()
      observer = new MutationObserver(read)
      observer.observe(html, { attributeFilter: ["class"] })
      read()
    }
    // Static HTML may finish loading the frame before React hydrates it.
    watch()
    element.addEventListener("load", watch)
    return () => {
      observer?.disconnect()
      element.removeEventListener("load", watch)
    }
  }, [])

  function toggleTheme() {
    const html = root()
    if (!html) return
    html.classList.toggle("dark", !dark)
    html.style.colorScheme = dark ? "light" : "dark"
  }

  return (
    <div
      ref={container}
      className="group/preview not-prose my-space-large overflow-auto rounded-xl border bg-card text-card-foreground"
    >
      <Tabs defaultValue="preview">
        <div className="flex flex-wrap items-center justify-between gap-space-small border-b p-space-small">
          <TabsList aria-label={`${name} example`}>
            <TabsTrigger value="preview">Preview</TabsTrigger>
            <TabsTrigger value="code">Code</TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap items-center gap-space-small">
            <div role="group" aria-label="Preview width" className="flex">
              {(Object.keys(widths) as (keyof typeof widths)[]).map((label) => (
                <Button
                  key={label}
                  size="sm"
                  variant={label === width ? "secondary" : "ghost"}
                  aria-pressed={label === width}
                  onClick={() => setWidth(label)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <Button
              size="sm"
              variant="outline"
              aria-pressed={dark}
              onClick={toggleTheme}
            >
              Dark
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen()
                else void container.current?.requestFullscreen?.()
              }}
            >
              Fullscreen
            </Button>
          </div>
        </div>
        <TabsContent value="preview" keepMounted className="overflow-auto">
          <iframe
            ref={frame}
            title={`${name} preview`}
            src={`/preview/${name}`}
            loading="lazy"
            className={cn(
              "group-fullscreen/preview:h-[90svh] mx-auto block max-w-none",
              isTemplate(name) ? "h-128" : "h-80"
            )}
            style={{ width: widths[width] }}
          />
        </TabsContent>
        <TabsContent value="code" className="min-w-0 overflow-auto">
          {children}
        </TabsContent>
      </Tabs>
    </div>
  )
}
