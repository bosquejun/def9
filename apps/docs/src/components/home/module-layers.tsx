import {
  Block,
  BlockDrawing,
  PuzzlePlaceholder,
} from "@def9/ui/components/block"
import { Icon } from "@def9/ui/components/icon"
import {
  ApiIcon,
  CheckListIcon,
  CodeIcon,
  File01Icon,
  PencilEdit02Icon,
  SecurityCheckIcon,
} from "@hugeicons/core-free-icons"
import { ServerCodeBlock } from "fumadocs-ui/components/codeblock.rsc"
import Link from "next/link"
import type { CSSProperties, ReactNode } from "react"

import { exampleEndpoints, readExample } from "@/lib/example"

/**
 * The lines of the example contract that each layer comes from, by the layer's
 * position. Pointing at a layer marks its lines, with the rules in global.css.
 */
const sources: Record<string, RegExp> = {
  client: /export const waitlist|^\s+(join|list): |input: /,
  endpoints: /mutation\(|query\(|path: /,
  access: /definePermissions\(|read: \{|auth: |rateLimit: /,
  input: /const email|schema: |input: /,
  code: /^\s+(join|list): /,
}

const layersOf = (line: string) =>
  Object.keys(sources).filter((layer) => sources[layer]?.test(line))

/**
 * Sets the code like the config in the hero: names and values in the text
 * color, the grammar around them in gray. Function names are blue, like the
 * verb of a command elsewhere on the page.
 */
const graphite = {
  name: "Graphite",
  appearance: "any",
  // The colors below are names of our CSS variables, so they follow the theme.
  cssVariables: { prefix: "--" },
  style: {
    text: "foreground",
    syntax: {
      keyword: "muted-foreground",
      function: "blueprint-hover",
      operator: "muted-foreground",
      punctuation: "muted-foreground",
    },
  },
}

const thickness = 9

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="font-mono text-[0.8125rem] wrap-anywhere text-foreground">
      {children}
    </code>
  )
}

/** The layer the reader writes: dashed, and as thick as the others. */
function Unwritten() {
  return (
    <>
      <PuzzlePlaceholder depth={thickness} />
      <g transform="matrix(1 .5 -1 .5 0 0)" className="text-blueprint-hover">
        <Icon icon={PencilEdit02Icon} x={-16} y={-16} width={32} height={32} />
      </g>
    </>
  )
}

/** The waitlist example taken apart, in the order a request goes through it. */
async function layers() {
  const endpoints = exampleEndpoints()
  const call = (await readExample("client")).match(/api\..+/)?.[0]
  return [
    {
      id: "contract",
      title: "Contract",
      href: "/docs/contracts",
      icon: File01Icon,
      body: "You write this file. The next four layers come from it.",
    },
    {
      id: "client",
      title: "Typed client",
      href: "/docs/client",
      icon: CodeIcon,
      body: <Code>{call}</Code>,
    },
    {
      id: "endpoints",
      title: "Endpoints",
      href: "/docs/http",
      icon: ApiIcon,
      body: endpoints.map(({ name, method, pathname }) => (
        <span key={name} className="block">
          <Code>
            {method} {pathname}
          </Code>
        </span>
      )),
    },
    {
      id: "access",
      title: "Access checks",
      href: "/docs/permissions",
      icon: SecurityCheckIcon,
      body: endpoints.map(({ name, permission }) => (
        <span key={name} className="block">
          {permission ? (
            <>
              <Code>{name}</Code> needs <Code>{permission}</Code>.
            </>
          ) : (
            <>
              Anyone can call <Code>{name}</Code>.
            </>
          )}
        </span>
      )),
    },
    {
      id: "input",
      title: "Input checks",
      href: "/docs/contracts",
      icon: CheckListIcon,
      body: "A bad address gets “Enter a valid email address” before your code runs.",
    },
    {
      id: "code",
      title: "Your code",
      href: "/docs/handlers",
      body: (
        <>
          You write what <Code>join</Code> and <Code>list</Code> do, and the
          table they use.
        </>
      ),
    },
  ]
}

export async function ModuleLayers() {
  const [contract, parts] = await Promise.all([
    readExample("waitlist"),
    layers(),
  ])
  const middle = (parts.length - 1) / 2

  return (
    <div className="layers grid items-start gap-space-xxlarge *:min-w-0 lg:grid-cols-[4fr_5fr]">
      <ServerCodeBlock
        lang="ts"
        code={contract}
        themes={{ light: graphite, dark: graphite }}
        transformers={[
          {
            line(node, number) {
              const line = contract.split("\n")[number - 1] ?? ""
              node.properties["data-layers"] = layersOf(line).join(" ")
            },
          },
        ]}
        codeblock={{
          title: "waitlist.ts",
          className: "my-0",
          viewportProps: { className: "max-h-none" },
        }}
      />
      <ol className="layers-stack relative lg:sticky lg:top-20">
        {parts.map(({ id, title, href, icon, body }, index) => (
          <li
            key={id}
            data-layer={id}
            className="layers-row grid grid-cols-[6.5rem_1fr] items-center gap-x-space-large sm:grid-cols-[13rem_1fr] sm:gap-x-space-xlarge"
            style={
              {
                "--from": middle - index,
                zIndex: parts.length - index,
              } as CSSProperties
            }
          >
            <BlockDrawing className="layers-slab w-full" depth={thickness}>
              {icon ? (
                <Block
                  icon={icon}
                  depth={thickness}
                  tone={id === "contract" ? "accent" : "neutral"}
                />
              ) : (
                <Unwritten />
              )}
            </BlockDrawing>
            <div className="grid gap-space-xsmall text-sm text-pretty text-muted-foreground">
              <h3 className="font-semibold text-foreground">
                <Link
                  href={href}
                  className="underline-offset-4 hover:underline"
                >
                  {title}
                </Link>
              </h3>
              <p>{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
