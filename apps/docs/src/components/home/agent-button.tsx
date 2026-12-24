"use client"

import { Button, buttonVariants } from "@def9/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@def9/ui/components/dropdown-menu"
import { Icon } from "@def9/ui/components/icon"
import {
  ArrowDown01Icon,
  ChatGptIcon,
  ClaudeIcon,
  Copy01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"
import { useState } from "react"

import { siteUrl } from "@/lib/shared"

/** What the agent gets. Claude Code takes at most 5,000 characters. */
const prompt = `Help me start a SaaS app with Def9, a TypeScript framework. ${siteUrl}/llms.txt lists its docs.

Ask me what to name the app and which folder to put it in. It needs Node 24 or newer. Run \`npx @def9/cli create <name>\` in that folder, and read the new project's AGENTS.md before you change anything. Start it with \`npm run dev\`, then ask me what to build.`

const query = encodeURIComponent(prompt)

/** Each link opens the agent with the prompt filled in, not yet sent. */
const agents = [
  {
    name: "Claude Code",
    icon: ClaudeIcon,
    href: `claude-cli://open?q=${query}`,
  },
  {
    name: "Codex",
    icon: ChatGptIcon,
    href: `codex://new?prompt=${query}`,
  },
]

/** Hands the first steps to a coding agent: Claude Code, or one from the menu. */
export function AgentButton() {
  const [copied, setCopied] = useState(false)

  function copy() {
    navigator.clipboard.writeText(prompt).then(() => setCopied(true))
  }

  return (
    <div className="group/split flex">
      <a
        href={agents[0]!.href}
        title="Open in Claude Code"
        className={buttonVariants({
          variant: "outline",
          size: "lg",
          className:
            "rounded-e-none border-e-0 group-hover/split:border-input-outline group-has-aria-expanded/split:border-input-outline focus-visible:z-10 focus-visible:border-e",
        })}
      >
        Build with
        <Icon icon={ClaudeIcon} data-icon="inline-end" />
        <span className="sr-only">Claude Code</span>
      </a>
      <DropdownMenu onOpenChange={(open) => open && setCopied(false)}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="icon-lg"
              className="rounded-s-none group-hover/split:border-input-outline group-has-aria-expanded/split:border-input-outline focus-visible:z-10"
              aria-label="More ways to build with an agent"
            />
          }
        >
          <Icon icon={ArrowDown01Icon} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          {agents.map(({ name, icon, href }) => (
            <DropdownMenuItem key={name} render={<a href={href} />}>
              <Icon icon={icon} />
              {name}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem closeOnClick={false} onClick={copy}>
            <Icon icon={copied ? Tick02Icon : Copy01Icon} />
            <span aria-live="polite">{copied ? "Copied" : "Copy prompt"}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
