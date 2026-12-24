import {
  Block,
  BlockDrawing,
  PuzzlePlaceholder,
} from "@def9/ui/components/block"
import { buttonVariants } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"
import type { Metadata } from "next"
import Link from "next/link"

import { AgentButton } from "@/components/home/agent-button"
import { Installer } from "@/components/home/installer"
import { ModuleLayers } from "@/components/home/module-layers"
import { JsonLd } from "@/components/json-ld"
import { pageMetadata } from "@/lib/metadata"
import { readModuleFacts, type ModuleFacts } from "@/lib/module-facts"
import { moduleIcons, moduleShapes, type ModuleId } from "@/lib/modules"
import { description, title } from "@/lib/shared"
import { homeData } from "@/lib/structured-data"

export const metadata: Metadata = pageMetadata({
  title,
  description,
  path: "/",
  text: { "text/plain": "/llms.txt" },
})

const modules: { id: ModuleId; name: string; brings: string[] }[] = [
  {
    id: "auth",
    name: "Auth",
    brings: [
      "Sign-up and sign-in",
      "Sessions people can end",
      "Limits on wrong passwords",
      "Roles and permissions",
      "API keys",
    ],
  },
  {
    id: "organizations",
    name: "Organizations",
    brings: [
      "Teams people create",
      "A role in each team",
      "Invites that expire",
      "Separate data for each team",
    ],
  },
  {
    id: "billing",
    name: "Billing",
    brings: [
      "Plans, limits and free trials",
      "Payments through Stripe",
      "Invoices to download",
      "What you earn each month",
    ],
  },
  {
    id: "admin",
    name: "Admin",
    brings: [
      "Users, roles and API keys",
      "Members and invites",
      "Pages made from your API",
      "Only what each person may use",
    ],
  },
]

const heading =
  "font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl"

const textLink =
  "text-foreground underline underline-offset-4 decoration-input-outline hover:decoration-current"

function Hero({ facts }: { facts: ModuleFacts }) {
  return (
    <section className="hero blueprint-sheet overflow-hidden border-b">
      <div className="landing-width installer gap-x-space-xxlarge">
        <h1 className="installer-title font-display font-bold tracking-tight text-balance">
          <span className="block text-muted-foreground">Install features.</span>{" "}
          <span className="block">Write what’s yours.</span>
        </h1>
        <div className="installer-intro relative flex flex-col items-start gap-space-xlarge">
          <div className="grid gap-space-medium">
            <p className="max-w-[36ch] text-xl leading-[1.4] font-medium tracking-[-0.01em] text-balance text-foreground">
              Def9 (pronounced “define”) is a TypeScript framework for SaaS
              apps.
            </p>
            <p className="max-w-[60ch] text-base text-pretty text-muted-foreground">
              Install auth, teams, billing and an admin as modules you update,
              not a boilerplate you maintain.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-space-medium">
            <Link
              href="/docs/install"
              className={buttonVariants({ size: "lg" })}
            >
              Get started
              <Icon icon={ArrowRight01Icon} data-icon="inline-end" />
            </Link>
            <AgentButton />
          </div>
        </div>
        <Installer facts={facts} />
      </div>
    </section>
  )
}

function Example() {
  return (
    <section className="landing-width landing-section flex flex-col gap-space-xxlarge">
      <div className="flex max-w-[65ch] flex-col gap-space-medium">
        <h2 className={heading}>Write the contract, get the rest</h2>
        <p className="text-pretty text-muted-foreground">
          You describe the data and who may use it, then write what each
          operation does. Def9 handles routes, validation, permission checks and
          client types.
        </p>
      </div>
      <ModuleLayers />
    </section>
  )
}

/** What each module saves the reader from building, then room for their own. */
function Modules() {
  const column = "flex flex-col items-start gap-space-large"
  const list =
    "w-full text-sm text-muted-foreground *:border-t *:py-space-small"
  return (
    <section className="border-t">
      <div className="landing-width landing-section flex flex-col gap-space-xxlarge">
        <div className="flex max-w-[65ch] flex-col gap-space-medium">
          <h2 className={heading}>The parts you’d rather not rebuild</h2>
          <p className="text-pretty text-muted-foreground">
            Add one with{" "}
            <code className="font-mono text-[0.8125rem] whitespace-nowrap text-foreground">
              npx def9 add
            </code>
            , and spend your time on the feature only your app has.
          </p>
        </div>
        <ul className="grid gap-x-space-xlarge gap-y-space-xxlarge sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {modules.map(({ id, name, brings }) => (
            <li key={id} className={column}>
              <BlockDrawing className="w-32">
                <Block
                  icon={moduleIcons[id]}
                  shape={moduleShapes[id]}
                  tone={id === "auth" ? "accent" : "neutral"}
                />
              </BlockDrawing>
              <h3 className="font-semibold">
                <Link
                  href={`/docs/${id}`}
                  className="underline-offset-4 hover:underline"
                >
                  {name}
                </Link>
              </h3>
              <ul className={list}>
                {brings.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </li>
          ))}
          <li className={column}>
            <BlockDrawing className="w-32">
              <PuzzlePlaceholder />
            </BlockDrawing>
            <h3 className="font-semibold">Yours</h3>
            <ul className={list}>
              <li>Your tables and API</li>
              <li>Your permissions</li>
              <li>Your admin screens</li>
              <li>
                <Link href="/docs/waitlist" className={textLink}>
                  Build one in the tutorial
                </Link>
              </li>
            </ul>
          </li>
        </ul>
      </div>
    </section>
  )
}

/** Answers what people who searched for a boilerplate ask first. */
function Boilerplate() {
  return (
    <section className="border-t">
      <div className="landing-width landing-section grid items-center gap-space-xxlarge lg:grid-cols-2">
        <div className="flex max-w-[65ch] flex-col items-start gap-space-medium">
          <h2 className={heading}>Why not a boilerplate?</h2>
          <p className="text-pretty text-muted-foreground">
            A boilerplate is a copy you maintain, so new versions reach you only
            if you merge them in. Def9’s modules are packages, and one command
            updates them all.
          </p>
          <Link href="/docs/compare-saas-boilerplates" className={textLink}>
            Compare Def9 with a boilerplate
          </Link>
        </div>
        <div className="min-w-0 overflow-hidden rounded-lg border bg-card">
          <p className="border-b px-space-large py-space-medium font-mono text-[0.8125rem]">
            <span className="text-blueprint-hover">$ </span>npx def9{" "}
            <span className="text-blueprint-hover">upgrade</span>
          </p>
          <ol className="divide-y text-sm">
            <li className="px-space-large py-space-medium">
              Every Def9 package moves to one version. There’s nothing to merge.
            </li>
            <li className="px-space-large py-space-medium text-muted-foreground">
              Then check that the app compiles.
            </li>
            <li className="px-space-large py-space-medium text-muted-foreground">
              Apply any new migrations.
            </li>
          </ol>
        </div>
      </div>
    </section>
  )
}

/** The way in: the three steps every app goes through, on a blue sheet. */
function Close() {
  const command = "font-mono text-[0.8125rem]"
  return (
    <section className="border-t">
      <div className="landing-width landing-section">
        {/* Dark in both themes, so its blocks stay graphite against the blue. */}
        <div className="close dark blueprint-sheet overflow-hidden rounded-xl">
          <div className="close-lead flex flex-wrap items-end justify-between gap-space-xlarge">
            <div className="flex flex-col gap-space-medium">
              <h2 className="max-w-[20ch] font-display text-4xl font-bold tracking-tight text-balance sm:text-5xl">
                Your next app starts with sign-in done.
              </h2>
              <p className="max-w-[52ch] text-pretty">
                Create it, add the modules it needs, then get to the feature you
                had in mind.
              </p>
            </div>
            <div className="flex flex-col items-start gap-space-small">
              <Link
                href="/docs/install"
                className={buttonVariants({ variant: "inverse", size: "lg" })}
              >
                Start your app
                <Icon icon={ArrowRight01Icon} data-icon="inline-end" />
              </Link>
              <p className="text-sm">In preview, so APIs can still change.</p>
            </div>
          </div>
          <ol className="close-steps grid divide-y border-t md:grid-cols-3 md:divide-x md:divide-y-0">
            <li>
              <BlockDrawing className="w-32">
                <Block
                  icon={moduleIcons.auth}
                  shape={moduleShapes.auth}
                  tone="accent"
                />
              </BlockDrawing>
              <div className="grid gap-space-xsmall">
                <h3 className="font-semibold">Create the app</h3>
                <p className="text-sm text-pretty">
                  Auth, a database and an API are in from the start.
                </p>
              </div>
              <code className={command}>npx @def9/cli create my-app</code>
            </li>
            <li>
              <BlockDrawing className="w-32">
                <Block icon={moduleIcons.admin} shape={moduleShapes.admin} />
              </BlockDrawing>
              <div className="grid gap-space-xsmall">
                <h3 className="font-semibold">Add a module</h3>
                <p className="text-sm text-pretty">
                  It can bring its own tables, API and screens.
                </p>
              </div>
              <code className={command}>npx def9 add admin</code>
            </li>
            <li>
              <BlockDrawing className="w-32">
                <PuzzlePlaceholder />
              </BlockDrawing>
              <div className="grid gap-space-xsmall">
                <h3 className="font-semibold">Build your own</h3>
                <p className="text-sm text-pretty">
                  One contract, and Def9 types the rest.
                </p>
              </div>
              <Link
                href="/docs/waitlist"
                className="text-sm underline underline-offset-4"
              >
                Build a waitlist
              </Link>
            </li>
          </ol>
        </div>
      </div>
    </section>
  )
}

export default async function HomePage() {
  const facts = await readModuleFacts()
  return (
    <>
      <JsonLd data={homeData()} />
      <Hero facts={facts} />
      <Example />
      <Modules />
      <Boilerplate />
      <Close />
    </>
  )
}
