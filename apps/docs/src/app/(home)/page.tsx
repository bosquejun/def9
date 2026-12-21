import { buttonVariants } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { Logo } from "@def9/ui/components/logo"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { ServerCodeBlock } from "fumadocs-ui/components/codeblock.rsc"
import Link from "next/link"
import { Fragment } from "react"

import { exampleEndpoints, readExample } from "@/lib/example"
import { tagline } from "@/lib/shared"

const modules = [
  {
    name: "Auth",
    description:
      "Accounts, sessions, passwords, roles, permissions and API keys.",
  },
  {
    name: "Organizations",
    description:
      "Teams with members, roles and invites, each with its own data.",
  },
  {
    name: "Feedback",
    description: "A board where people post ideas and list the top ones.",
  },
  {
    name: "Admin",
    description:
      "A React admin made of the screens your installed modules bring.",
  },
]

function Hero() {
  return (
    <section className="landing-section relative grid items-center gap-space-xxlarge lg:grid-cols-[3fr_2fr]">
      <div className="flex flex-col items-start gap-space-xlarge">
        <h1 className="font-display text-5xl font-bold tracking-tight text-balance sm:text-6xl">
          {/* Wrap between the sentences, not inside one. */}
          {tagline.split(/(?<=\.) /).map((sentence) => (
            <Fragment key={sentence}>
              <span className="inline-block">{sentence}</span>{" "}
            </Fragment>
          ))}
        </h1>
        <p className="max-w-[60ch] text-base text-pretty text-muted-foreground">
          Def9 (pronounced “define”) is a TypeScript framework of installable
          full-stack features. Each module ships its own database tables, API
          and optional admin screens, all typed from one Zod contract.
        </p>
        <Link href="/docs/install" className={buttonVariants({ size: "lg" })}>
          Get started
          <Icon icon={ArrowRight01Icon} data-icon="inline-end" />
        </Link>
      </div>
      <div className="relative hidden justify-center lg:flex">
        <div className="blueprint-grid absolute -inset-20" aria-hidden />
        <Logo className="relative h-72" />
      </div>
    </section>
  )
}

async function Example() {
  const [contract, client] = await Promise.all(
    ["waitlist", "client"].map(readExample)
  )
  return (
    <section className="landing-section flex flex-col gap-space-xlarge border-t">
      <div className="flex max-w-[65ch] flex-col gap-space-small">
        <h2 className="font-display text-3xl font-bold tracking-tight">
          Write the contract, get the rest
        </h2>
        <p className="text-muted-foreground">
          You describe the data and who may use it, then write what each
          operation does. Def9 handles routes, validation, permission checks and
          client types.
        </p>
      </div>
      <div className="grid items-start gap-space-xlarge *:min-w-0 lg:grid-cols-2">
        <ServerCodeBlock
          lang="ts"
          code={contract}
          codeblock={{
            title: "waitlist.ts",
            className: "my-0",
            viewportProps: { className: "max-h-none" },
          }}
        />
        <div className="flex flex-col gap-space-xlarge lg:sticky lg:top-20">
          <div className="flex flex-col gap-space-small">
            <h3 className="font-semibold">Endpoints</h3>
            <ul className="divide-y border-y text-sm">
              {exampleEndpoints().map(({ name, method, pathname, caller }) => (
                <li
                  key={name}
                  className="flex flex-wrap items-baseline justify-between gap-x-space-large gap-y-space-xsmall py-space-small"
                >
                  <code className="font-mono text-[0.8125rem] break-all">
                    <span className="text-muted-foreground">{method}</span>{" "}
                    {pathname}
                  </code>
                  <span className="text-muted-foreground">{caller}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-space-small">
            <h3 className="font-semibold">A typed client</h3>
            <ServerCodeBlock
              lang="ts"
              code={client}
              codeblock={{ className: "my-0" }}
            />
          </div>
        </div>
      </div>
    </section>
  )
}

function Modules() {
  return (
    <section className="landing-section grid gap-space-xlarge border-t lg:grid-cols-[2fr_3fr]">
      <div className="flex max-w-[45ch] flex-col gap-space-small">
        <h2 className="font-display text-3xl font-bold tracking-tight">
          Start with four modules
        </h2>
        <p className="text-muted-foreground">
          Install the ones you need with{" "}
          <code className="font-mono text-[0.8125rem] whitespace-nowrap text-foreground">
            npx def9 add
          </code>
          . Yours are built the same way.
        </p>
      </div>
      <dl className="divide-y border-y">
        {modules.map(({ name, description }) => (
          <div
            key={name}
            className="grid gap-space-xsmall py-space-large sm:grid-cols-[10rem_1fr] sm:gap-space-large"
          >
            <dt className="font-semibold">{name}</dt>
            <dd className="text-muted-foreground">{description}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-(--fd-layout-width,1400px) px-space-large md:px-space-xxlarge">
      <Hero />
      <Example />
      <Modules />
    </div>
  )
}
