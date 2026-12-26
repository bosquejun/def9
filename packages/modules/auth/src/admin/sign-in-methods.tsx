import { AdminPage, AdminPageSkeleton, useModule } from "@def9/admin-kit"
import { SkeletonButton, SkeletonField } from "@def9/ui/components/skeleton"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, useId, type ReactNode } from "react"

import { contract } from "../contract.ts"
import { ChangePassword, SetPassword } from "./password.tsx"
import { ConnectedAccounts } from "./providers/connected.tsx"

const page = {
  title: "Sign-in methods",
  description: "The ways you can sign in to your account.",
  width: "narrow",
} as const

/** A settings page for the signed-in person's password and connected accounts. */
export default function SignInMethodsSettings() {
  return (
    <Suspense fallback={<SignInMethodsSkeleton />}>
      <SignInMethods />
    </Suspense>
  )
}

function SignInMethods() {
  const { q } = useModule(contract)
  const { data: methods } = useSuspenseQuery(q.getSignInMethods.queryOptions())
  const { data: providers } = useSuspenseQuery(
    q.listSignInProviders.queryOptions()
  )
  const { hasPassword, identities } = methods
  return (
    <AdminPage {...page}>
      <Section
        title="Password"
        description={
          hasPassword
            ? "Changing it signs you out everywhere else. This browser stays signed in."
            : "You don’t have one yet. Set it to also sign in with your email address."
        }
      >
        {hasPassword ? <ChangePassword /> : <SetPassword />}
      </Section>
      {providers.length || identities.length ? (
        <Section
          title="Connected accounts"
          description="Accounts at other services that you can sign in with."
        >
          <ConnectedAccounts
            identities={identities}
            providers={providers}
            hasPassword={hasPassword}
          />
        </Section>
      ) : null}
    </AdminPage>
  )
}

function Section({
  title,
  description,
  children,
}: {
  title: string
  description: ReactNode
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-space-medium">
      <div className="grid gap-space-xsmall">
        <h2 id={id} className="text-sm font-semibold">
          {title}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">
          {description}
        </p>
      </div>
      {children}
    </section>
  )
}

/** Most people have a password, and only some apps have accounts to connect. */
function SignInMethodsSkeleton() {
  return (
    <AdminPageSkeleton {...page} label="Loading your sign-in methods…">
      <Section
        title="Password"
        description="Changing it signs you out everywhere else. This browser stays signed in."
      >
        <div className="grid max-w-sm gap-space-medium">
          <SkeletonField label="Current password" />
          <SkeletonField label="New password" />
          <SkeletonButton className="w-32" />
        </div>
      </Section>
    </AdminPageSkeleton>
  )
}
