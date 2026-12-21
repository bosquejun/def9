import type { Metadata } from "next"
import type { ReactNode } from "react"

import { Provider } from "@/components/provider"
import { appName, tagline } from "@/lib/shared"

import "./global.css"

export const metadata: Metadata = {
  title: { default: tagline, template: `%s | ${appName}` },
  description:
    "Def9 is a TypeScript framework of installable full-stack features, all typed from one Zod contract.",
  icons: "/favicon.svg",
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-svh flex-col">
        <Provider>{children}</Provider>
      </body>
    </html>
  )
}
