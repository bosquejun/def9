import type { Metadata } from "next"
import type { ReactNode } from "react"

import { Header } from "../components/header.tsx"
import "./globals.css"

export const metadata: Metadata = {
  title: { default: "Changelog", template: "%s · Next.js sample" },
  description: "A sample app that runs Def9 inside Next.js.",
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        <Header />
        <main className="mx-auto w-full max-w-2xl px-space-large py-space-xxlarge">
          {children}
        </main>
      </body>
    </html>
  )
}
