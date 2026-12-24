"use client"

import { Icon, type IconData } from "@def9/ui/components/icon"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@def9/ui/components/tooltip"
import {
  ViewIcon,
  ReloadIcon,
  CodeIcon,
  SmartPhone01Icon,
  Tablet01Icon,
  LaptopIcon,
  FitToScreenIcon,
  Sun01Icon,
  Moon02Icon,
  Maximize01Icon,
  Minimize01Icon,
} from "@hugeicons/core-free-icons"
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
const devices = {
  Fit: FitToScreenIcon,
  Phone: SmartPhone01Icon,
  Tablet: Tablet01Icon,
  Desktop: LaptopIcon,
}

function Tool({
  label,
  icon,
  pressed,
  onClick,
}: {
  label: string
  icon: IconData
  pressed?: boolean
  onClick: () => void
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            size="icon-sm"
            variant={pressed ? "secondary" : "ghost"}
            aria-label={label}
            aria-pressed={pressed}
            className={cn(
              "text-muted-foreground",
              pressed && "text-blueprint-hover ring-1 ring-border"
            )}
            onClick={onClick}
          />
        }
      >
        <Icon icon={icon} className="size-4" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * The preview's own frame holds the code, so the block drops its own. Long
 * lines wrap and are numbered, so none of the example hides off to the side.
 */
const codePanel = cn(
  "min-w-0 overflow-auto [&_figure]:my-0 [&_figure]:rounded-none [&_figure]:border-0 [&_figure]:shadow-none",
  "[&_figure>div:last-child]:max-h-none [&_pre]:w-full [&_pre]:min-w-0 [&_pre_code]:[counter-reset:line]",
  "[&_.line]:relative [&_.line]:block [&_.line]:pl-space-xxlarge! [&_.line]:wrap-anywhere [&_.line]:whitespace-pre-wrap",
  "[&_.line]:before:absolute [&_.line]:before:left-0 [&_.line]:before:w-6 [&_.line]:before:text-right",
  "[&_.line]:before:text-muted-foreground [&_.line]:before:content-[counter(line)] [&_.line]:before:[counter-increment:line]"
)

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
  const [fullscreen, setFullscreen] = useState(false)
  const [code, setCode] = useState(false)
  useEffect(() => {
    const sync = () =>
      setFullscreen(document.fullscreenElement === container.current)
    document.addEventListener("fullscreenchange", sync)
    return () => document.removeEventListener("fullscreenchange", sync)
  }, [])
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
      <Tabs
        defaultValue="preview"
        onValueChange={(value) => setCode(value === "code")}
        className="gap-0"
      >
        <TooltipProvider>
          <div className="@container border-b">
            <div className="flex flex-wrap items-center justify-between gap-space-small p-space-small">
              <TabsList aria-label={`${name} example`} variant="line">
                <TabsTrigger value="preview" aria-label="Preview">
                  <Icon icon={ViewIcon} className="size-4" />
                  <span className="hidden @[28rem]:inline">Preview</span>
                </TabsTrigger>
                <TabsTrigger value="code" aria-label="Code">
                  <Icon icon={CodeIcon} className="size-4" />
                  <span className="hidden @[28rem]:inline">Code</span>
                </TabsTrigger>
              </TabsList>
              <div className="flex items-center gap-space-xsmall">
                {!code && (
                  <>
                    <div
                      role="group"
                      aria-label="Preview width"
                      className="flex items-center gap-space-xsmall border-r pr-space-small"
                    >
                      {(Object.keys(widths) as (keyof typeof widths)[]).map(
                        (label) => (
                          <Tool
                            key={label}
                            label={
                              label === "Fit"
                                ? "Fit to width"
                                : label + " · " + widths[label]
                            }
                            icon={devices[label]}
                            pressed={label === width}
                            onClick={() => setWidth(label)}
                          />
                        )
                      )}
                    </div>
                    {name === "empty-state" && (
                      <Tool
                        label="Replay drawing"
                        icon={ReloadIcon}
                        onClick={() => {
                          for (const animation of frame.current?.contentDocument?.getAnimations() ??
                            []) {
                            animation.currentTime = 0
                            animation.play()
                          }
                        }}
                      />
                    )}
                    <Tool
                      label={
                        dark ? "Switch to light mode" : "Switch to dark mode"
                      }
                      icon={dark ? Sun01Icon : Moon02Icon}
                      onClick={toggleTheme}
                    />
                  </>
                )}
                <Tool
                  label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
                  icon={fullscreen ? Minimize01Icon : Maximize01Icon}
                  onClick={() => {
                    if (document.fullscreenElement)
                      void document.exitFullscreen()
                    else void container.current?.requestFullscreen?.()
                  }}
                />
              </div>
            </div>
          </div>
        </TooltipProvider>
        <TabsContent
          value="preview"
          keepMounted
          className="min-w-0 overflow-auto bg-muted/40"
        >
          <iframe
            ref={frame}
            title={`${name} preview`}
            src={`/preview/${name}`}
            loading="lazy"
            className={cn(
              "group-fullscreen/preview:h-[90svh] mx-auto block max-w-none bg-background",
              isTemplate(name) ? "h-128" : name === "status" ? "h-104" : "h-80"
            )}
            style={{ width: widths[width] }}
          />
        </TabsContent>
        <TabsContent value="code" className={codePanel}>
          {children}
        </TabsContent>
      </Tabs>
    </div>
  )
}
