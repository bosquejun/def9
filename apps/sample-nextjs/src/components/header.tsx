import { Button, buttonVariants } from "@def9/ui/components/button"
import { LogoMark } from "@def9/ui/components/logo"
import { SkeletonButton, SkeletonGroup } from "@def9/ui/components/skeleton"
import Link from "next/link"
import { Suspense } from "react"

import { signOut } from "../app/sign-in/actions.ts"
import { getSession } from "../session.ts"
import { NavLink } from "./nav-link.tsx"

/** Only this part depends on the visitor, so the rest is built ahead of time. */
async function Account() {
  const session = await getSession()
  if (!session) {
    return (
      <Link
        href="/sign-in"
        className={buttonVariants({ variant: "outline", className: "ms-auto" })}
      >
        Sign in
      </Link>
    )
  }
  return (
    <>
      {session.roles.includes("system_admin") ? (
        <>
          <NavLink href="/publish">Publish</NavLink>
          {/* Another app, with its own styles, so not a <Link>. */}
          <a
            href="/admin"
            className={buttonVariants({
              variant: "ghost",
              className: "text-muted-foreground",
            })}
          >
            Admin
          </a>
        </>
      ) : null}
      <form
        action={signOut}
        className="ms-auto flex min-w-0 items-center gap-space-small"
      >
        <span className="truncate text-xs text-muted-foreground max-sm:hidden">
          {session.user.email}
        </span>
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </>
  )
}

export function Header() {
  return (
    <header className="border-b">
      <nav
        aria-label="Main"
        className="mx-auto flex w-full max-w-2xl items-center gap-space-xsmall px-space-large py-space-small"
      >
        <LogoMark className="me-space-small h-5" />
        <NavLink href="/">Changelog</NavLink>
        <NavLink href="/requests">Requests</NavLink>
        <Suspense
          fallback={
            <SkeletonGroup>
              <SkeletonButton className="ms-auto" />
            </SkeletonGroup>
          }
        >
          <Account />
        </Suspense>
      </nav>
    </header>
  )
}
