import { Brand } from "../shell/brand.tsx"
import { LogoWordmark } from "@def9/ui/components/logo"
import { useEffect, useState, type ReactNode } from "react"

import { useShell } from "../shell/context.ts"
import { ThemeMenu } from "../theme/theme-menu.tsx"

/** Only download the motion asset when the split layout is visible. */
function ModuleIllustration() {
  const [art, setArt] = useState<{ __html: string }>()

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)")
    function load() {
      if (!desktop.matches) return
      desktop.removeEventListener("change", load)
      // Only the bundled Def9 SVG can supply this markup.
      void Promise.all([import("./blocks.svg?raw"), import("./blocks.css")])
        .then(([svg]) => setArt({ __html: svg.default }))
        .catch(console.error)
    }
    desktop.addEventListener("change", load)
    load()
    return () => desktop.removeEventListener("change", load)
  }, [])

  return (
    <div
      className="def9-module-illustration relative aspect-[8/5] w-9/10 max-w-[760px]"
      dangerouslySetInnerHTML={art}
    />
  )
}

/** Keep the illustration mounted while the account module switches forms. */
export function SignInLayout({ children }: { children: ReactNode }) {
  const { title } = useShell()
  useEffect(() => {
    document.title = title
  }, [title])

  return (
    <div className="app-shell grid min-h-svh lg:grid-cols-[55%_45%]">
      <div
        aria-hidden="true"
        className="def9-sign-in-grid relative hidden place-items-center overflow-hidden border-r lg:grid"
      >
        <ModuleIllustration />
      </div>
      <main className="flex min-w-0 flex-col bg-(image:--gradient-inset) px-space-large sm:px-space-xxlarge">
        <div className="flex h-16 shrink-0 items-center justify-end">
          <ThemeMenu className="size-11" />
        </div>
        <div className="def9-sign-in-form m-auto grid w-full max-w-[22.5rem] gap-space-xxlarge">
          <Brand className="w-28">
            <LogoWordmark className="w-28" alt="Def9" />
          </Brand>
          {children}
        </div>
        <div aria-hidden="true" className="h-16 shrink-0" />
      </main>
    </div>
  )
}
