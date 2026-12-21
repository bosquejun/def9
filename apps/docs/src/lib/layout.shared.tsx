import { LogoWordmark } from "@def9/ui/components/logo"
import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared"

import { appName } from "./shared.ts"

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <>
          <LogoWordmark className="h-6" />
          <span className="sr-only">{appName} home</span>
        </>
      ),
    },
  }
}
