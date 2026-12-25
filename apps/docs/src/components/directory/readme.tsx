import { createMarkdownRenderer } from "fumadocs-core/content/md"
import Link from "fumadocs-core/link"
import { ServerCodeBlock } from "fumadocs-ui/components/codeblock.rsc"
import type { ComponentProps } from "react"

import { links } from "@/components/home/text"

import { elements, textOf } from "./parts.ts"

const { MarkdownServer } = createMarkdownRenderer()

/** A code block, titled with the file that its first line names. */
function Code({ children }: ComponentProps<"pre">) {
  const [code] = elements(children)
  const text = textOf(children).trim()
  const [, title, rest] = /^\/\/ (\S+\.ts)\n(.*)$/s.exec(text) ?? []
  const { className } = (code?.props ?? {}) as { className?: string }
  return (
    <ServerCodeBlock
      lang={className?.replace("language-", "") ?? "text"}
      code={rest ?? text}
      codeblock={{ title, className: "my-0" }}
    />
  )
}

/** Part of a README. It drops any HTML in it. */
export function Readme({ children }: { children: string }) {
  return (
    <div
      className={`grid min-w-0 gap-space-medium text-pretty text-muted-foreground [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-sm [&_:not(pre)>code]:wrap-anywhere [&_:not(pre)>code]:text-foreground ${links}`}
    >
      <MarkdownServer components={{ a: Link, pre: Code }}>
        {children}
      </MarkdownServer>
    </div>
  )
}
