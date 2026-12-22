"use client"

import { Button } from "@def9/ui/components/button"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@def9/ui/components/tabs"
import { useCallback, useState, useRef, type ReactNode } from "react"
import { createPortal } from "react-dom"

import Resources from "@def9/registry/templates/resources"
import Users from "@def9/registry/templates/users"
import Settings from "@def9/registry/templates/settings"
import Actions from "./ui-examples/actions.tsx"
import Inputs from "./ui-examples/inputs.tsx"
import Choices from "./ui-examples/choices.tsx"
import Priority from "./ui-examples/priority.tsx"
import Records from "./ui-examples/records.tsx"
import Status from "./ui-examples/status.tsx"
import Identity from "./ui-examples/identity.tsx"
import Loading from "./ui-examples/loading.tsx"
import Dialogs from "./ui-examples/dialogs.tsx"
import Navigation from "./ui-examples/navigation.tsx"
import Sidebar from "./ui-examples/sidebar.tsx"
import Brand from "./ui-examples/brand.tsx"

const examples = {
  resources: Resources,
  users: Users,
  settings: Settings,
  actions: Actions,
  inputs: Inputs,
  choices: Choices,
  priority: Priority,
  records: Records,
  status: Status,
  identity: Identity,
  loading: Loading,
  dialogs: Dialogs,
  navigation: Navigation,
  sidebar: Sidebar,
  brand: Brand,
}

export function Playground({
  name,
  children,
}: {
  name: keyof typeof examples
  children: ReactNode
}) {
  const Example = examples[name]
  const [body, setBody] = useState<HTMLElement>()
  const [dark, setDark] = useState(true)
  const [width, setWidth] = useState("100%")
  // Static HTML may finish loading the frame before React hydrates it.
  const mountFrame = useCallback(
    (frame: HTMLIFrameElement | null) => {
      if (!frame) return
      function mount() {
        const doc = frame?.contentDocument
        if (!doc?.body || doc.URL !== "about:srcdoc" || doc.body.dataset.ready)
          return
        doc.body.dataset.ready = "true"
        for (const style of document.querySelectorAll(
          'style,link[rel="stylesheet"]'
        )) {
          doc.head.append(style.cloneNode(true))
        }
        doc.documentElement.classList.toggle("dark", dark)
        doc.body.className =
          "grid min-h-svh items-center bg-background text-foreground p-space-large"
        setBody(doc.body)
      }
      frame.addEventListener("load", mount)
      mount()
      return () => frame.removeEventListener("load", mount)
    },
    [dark]
  )
  const container = useRef<HTMLDivElement>(null)
  return (
    <div
      ref={container}
      className="not-prose my-space-large overflow-auto rounded-xl border bg-card text-card-foreground"
    >
      <Tabs defaultValue="preview">
        <div className="flex flex-wrap items-center justify-between gap-space-small border-b p-space-small">
          <TabsList aria-label={name + " example"}>
            <TabsTrigger value="preview">Preview</TabsTrigger>
            <TabsTrigger value="code">Code</TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap items-center gap-space-small">
            <select
              aria-label="Preview width"
              className="bg-card text-sm"
              value={width}
              onChange={(e) => setWidth(e.target.value)}
            >
              <option value="100%">Fit</option>
              <option value="375px">Phone</option>
              <option value="768px">Tablet</option>
              <option value="1280px">Desktop</option>
            </select>
            <Button
              size="sm"
              variant="outline"
              aria-pressed={dark}
              onClick={() => {
                body?.ownerDocument.documentElement.classList.toggle(
                  "dark",
                  !dark
                )
                setDark(!dark)
              }}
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
            title={name + " preview"}
            srcDoc="<!doctype html><html lang='en'><body></body></html>"
            className="mx-auto block h-80 max-w-none"
            style={{ width }}
            ref={mountFrame}
          />
          {body &&
            createPortal(
              <div className="min-w-0">
                <Example />
              </div>,
              body
            )}
        </TabsContent>
        <TabsContent value="code" className="min-w-0 overflow-auto">
          {children}
        </TabsContent>
      </Tabs>
    </div>
  )
}
