import { useTenant } from "@def9/admin-kit"
import { LogoWordmark } from "@def9/ui/components/logo"
import { useEffect, useState, type ReactNode } from "react"

import { useTabTitle } from "../brand/tab.ts"
import { Brand } from "../shell/brand.tsx"
import { Centered } from "../shell/messages.tsx"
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

/** A tenant's page carries its brand alone, without the app's logo or drawing. */
export function SignInLayout({ children }: { children: ReactNode }) {
  const { brand } = useTenant()
  return brand ? (
    <Centered>{children}</Centered>
  ) : (
    <AppSignInLayout>{children}</AppSignInLayout>
  )
}

/** Keep the illustration mounted while the account module switches forms. */
function AppSignInLayout({ children }: { children: ReactNode }) {
  useTabTitle()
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
