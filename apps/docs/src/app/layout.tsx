import type { Metadata, Viewport } from "next"
import type { ReactNode } from "react"

import { Provider } from "@/components/provider"
import { appName, description, siteUrl, title } from "@/lib/shared"

import "./global.css"

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: appName,
  title: { default: title, template: `%s | ${appName}` },
  description,
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
    ],
    apple: "/apple-touch-icon.png",
  },
}

/** The page's background in each theme, for the bar around the browser. */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#15171b" },
  ],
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
