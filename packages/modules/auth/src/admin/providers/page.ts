import { useModule, useTenant } from "@def9/admin-kit"
import { useMutation } from "@tanstack/react-query"
import { useEffect } from "react"

import { contract } from "../../contract.ts"

const leftKey = "def9-admin-left"
const inviteKey = "def9-admin-invite"

/** Starts with a provider: `startProviderSignIn` or `connectIdentity`. */
type Ask = (request: {
  provider: string
  returnTo: string
}) => Promise<{ data: { url: string } }>

/**
 * Opens a provider's page in this tab, such as Google's. People come back to
 * the module's /return page, whose address the provider has to know. The invite
 * they came with waits in this tab, so the provider never sees it.
 */
export function useProviderPage(ask: Ask, invite?: string) {
  const { id } = useModule(contract)
  const { home } = useTenant()
  const page = useMutation({
    async mutationFn(provider: string) {
      const { data } = await ask({ provider, returnTo: `${home}/${id}/return` })
      return data.url
    },
    onSuccess(url) {
      rememberPage(invite)
      window.location.assign(url)
    },
  })
  const { reset } = page
  useEffect(() => {
    // The browser's back button can bring this page back just as it was left.
    const onReturn = ({ persisted }: PageTransitionEvent) => {
      if (persisted) reset()
    }
    window.addEventListener("pageshow", onReturn)
    return () => window.removeEventListener("pageshow", onReturn)
  }, [reset])

  return {
    open: page.mutate,
    /** The provider whose page is opening, until this one goes away. */
    opening: page.isPending || page.isSuccess ? page.variables : null,
    /** Why a page didn't open. */
    error: page.error,
  }
}

function rememberPage(invite: string | undefined) {
  try {
    sessionStorage.setItem(leftKey, window.location.href)
    if (invite) sessionStorage.setItem(inviteKey, invite)
    else sessionStorage.removeItem(inviteKey)
  } catch {
    // Without storage, people come back to the admin's first page.
  }
}

/**
 * Opens the page someone left for a provider, or the admin's first one if this
 * tab doesn't know. The back button skips the page they came back to, because
 * its code only works once.
 */
export function returnToPage(home: string) {
  let left: string | null = null
  try {
    left = sessionStorage.getItem(leftKey)
  } catch {
    // The same as for a new tab.
  }
  window.location.replace(left ?? home)
}

/** The invite someone had when they left for a provider, if any. */
export function rememberedInvite() {
  try {
    return sessionStorage.getItem(inviteKey) ?? undefined
  } catch {
    return undefined
  }
}
