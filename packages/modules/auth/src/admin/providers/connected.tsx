import { ConfirmDialog, isError, useModule } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { ProviderMark } from "@def9/ui/components/provider-mark"
import { useMutation } from "@tanstack/react-query"
import type { ReactNode } from "react"
import type { z } from "zod"

import {
  contract,
  type SignInMethods,
  type SignInProvider,
} from "../../contract.ts"
import { formatDate } from "../roles/format.ts"
import { SignInAgain } from "../sign-in-again.tsx"
import { useProviderPage } from "./page.ts"

type Provider = z.output<typeof SignInProvider>
type Identity = z.output<typeof SignInMethods>["identities"][number]

/**
 * The accounts elsewhere that someone signs in with, and those they could add.
 * A provider keeps its place in the list whether or not it's connected.
 */
export function ConnectedAccounts({
  identities,
  providers,
  hasPassword,
}: {
  identities: readonly Identity[]
  providers: readonly Provider[]
  hasPassword: boolean
}) {
  const { api } = useModule(contract)
  const page = useProviderPage(api.connectIdentity)
  // The app may no longer have the provider of an account.
  const all = new Map(
    [...providers, ...identities.map(({ provider }) => provider)].map(
      (provider) => [provider.id, provider]
    )
  )
  return (
    <div className="grid gap-space-medium">
      {isError(page.error, api.connectIdentity, "RECENT_SIGN_IN_REQUIRED") ? (
        <SignInAgain />
      ) : (
        <FormMessage error={page.error?.message} />
      )}
      <ul className="divide-y divide-border rounded-md border border-border">
        {[...all.values()].map((provider) => {
          const own = identities.filter(
            (identity) => identity.provider.id === provider.id
          )
          return own.length ? (
            own.map((identity) => (
              <Row
                key={identity.id}
                provider={provider}
                details={[
                  identity.email,
                  `Connected ${formatDate(identity.createdAt)}`,
                ]}
              >
                {hasPassword || identities.length > 1 ? (
                  <Disconnect identity={identity} />
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Your only way to sign in
                  </p>
                )}
              </Row>
            ))
          ) : (
            <Row
              key={provider.id}
              provider={provider}
              details={["Not connected"]}
            >
              <Button
                variant="outline"
                size="sm"
                aria-label={`Connect ${provider.name}`}
                disabled={page.opening !== null}
                onClick={() => page.open(provider.id)}
              >
                {page.opening === provider.id ? "Opening…" : "Connect"}
              </Button>
            </Row>
          )
        })}
      </ul>
    </div>
  )
}

function Row({
  provider,
  details,
  children,
}: {
  provider: Provider
  details: readonly (string | null)[]
  children: ReactNode
}) {
  return (
    <li className="flex items-center gap-space-medium p-space-medium">
      <ProviderMark provider={provider.id} className="size-5 shrink-0" />
      <div className="grid min-w-0 flex-1 gap-space-xsmall">
        <p className="text-sm font-medium">{provider.name}</p>
        <p className="text-xs wrap-anywhere text-muted-foreground">
          {details.filter(Boolean).join(" · ")}
        </p>
      </div>
      {children}
    </li>
  )
}

function Disconnect({
  identity: { id, provider, email },
}: {
  identity: Identity
}) {
  const { q } = useModule(contract)
  const remove = useMutation(q.removeIdentity.mutationOptions())
  return (
    <ConfirmDialog
      trigger={
        <Button
          variant="destructive"
          size="sm"
          aria-label={`Disconnect ${[provider.name, email].filter(Boolean).join(", ")}`}
        >
          Disconnect
        </Button>
      }
      title={`Disconnect ${provider.name}?`}
      description={`You can’t sign in with ${email ?? `this ${provider.name} account`} at ${provider.name} any more, unless you connect it again. Browsers that are signed in stay signed in.`}
      confirmLabel="Disconnect"
      pendingLabel="Disconnecting…"
      onConfirm={() => remove.mutateAsync({ id })}
    />
  )
}
