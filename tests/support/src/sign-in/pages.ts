import { ProviderRefusal, type AccountStore, type ProviderId } from "./store.ts"

const names: Record<ProviderId, string> = { google: "Google", github: "GitHub" }

/** Where each provider asks people whether they want to sign in. */
const signInPages: Record<string, ProviderId> = {
  "/o/oauth2/v2/auth": "google",
  "/login/oauth/authorize": "github",
}

const escape = (value: string) =>
  value.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`)

function page(title: string, body: string) {
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title}</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; color: #222; background: #f4f4f1; }
  main { max-width: 26rem; margin: 12vh auto; padding: 2rem; background: #fff; border: 2px dashed #999; }
  h1 { font-size: 1.25rem; margin: 0 0 .5rem; }
  button { font: inherit; display: block; width: 100%; margin-top: .75rem; padding: .6rem .8rem; text-align: left; background: #fff; border: 1px solid #999; cursor: pointer; }
  small { color: #555; }
</style>
<main><h1>${title}</h1>${body}</main>
</html>`
}

const button = (action: string, label: string) =>
  `<form method="post" action="${escape(action)}"><button>${label}</button></form>`

/**
 * A plain page to pick an account on, which says what it is. It doesn't look
 * like the provider's own, so nobody takes it for the real one.
 */
export function pages(
  store: AccountStore,
  method: string,
  url: URL
): { status: number; html: string; location?: string } | undefined {
  const provider = signInPages[url.pathname]
  if (!provider) return undefined
  const name = names[provider]
  try {
    store.readRequest(provider, url)
  } catch (error) {
    if (!(error instanceof ProviderRefusal)) throw error
    const text = `<p>${escape(error.message)}. <small>${error.code}</small></p>`
    return { status: 400, html: page(`Stand-in for ${name}`, text) }
  }
  const choice = url.searchParams.get("choice")
  if (method === "POST" && choice !== null) {
    const account = store.accounts[provider].find(({ id }) => id === choice)
    const location = account
      ? store.agree(provider, url.href, account)
      : store.decline(provider, url.href)
    return { status: 303, html: "", location }
  }
  const pick = (id: string) => `${url.pathname}${url.search}&choice=${id}`
  const accounts = store.accounts[provider].map((account) =>
    button(
      pick(account.id),
      `${escape(account.name ?? "No name")}<br><small>${escape(account.email ?? "No email")}</small>`
    )
  )
  const text = `<p>This page stands in for ${name}, to try sign-in on this machine. Nothing here goes to ${name}, and the accounts are made up.</p>`
  return {
    status: 200,
    html: page(
      `Stand-in for ${name}`,
      text + accounts.join("") + button(pick("none"), "Cancel")
    ),
  }
}
