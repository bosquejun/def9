import { nested, text } from "./objects.ts"
import type { FakeStore } from "./store.ts"

type Page = { status: number; html: string; location?: string }

const page = (title: string, body: string): Page => ({
  status: 200,
  html: `<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title><main><h1>${title}</h1>${body}</main></html>`,
})
const button = (label: string, action: string) =>
  `<form method="post" action="${action}"><button>${label}</button></form>`
const redirect = (location: string): Page => ({
  status: 303,
  html: "",
  location,
})

/** Bare versions of the pages that Stripe hosts, to click through in a browser. */
export function pages(store: FakeStore, method: string, path: string): Page {
  const [, kind, id = "", action] = path.split("/")
  if (kind === "pay") {
    const session = store.sessions.get(id)
    if (session?.status === "open") {
      const back = text(session.request.cancel_url) ?? ""
      if (method === "POST" && action === "now") {
        return redirect(store.pay(path.replace("/now", "")).returnTo)
      }
      if (method === "POST" && action === "back") return redirect(back)
      return page(
        "Stand-in payment page",
        button("Pay", `/pay/${id}/now`) + button("Back", `/pay/${id}/back`)
      )
    }
  }
  if (kind === "portal") {
    const session = store.portals.get(id)
    if (session) {
      const flow = nested(session.request.flow_data)
      const back = text(session.request.return_url) ?? ""
      const switches = text(flow.type) === "subscription_update_confirm"
      if (method === "POST" && action === "now") {
        return redirect(
          switches
            ? store.confirmSwitch(path.replace("/now", "")).returnTo
            : back
        )
      }
      if (method === "POST" && action === "back") return redirect(back)
      return page(
        "Stand-in customer portal",
        button(switches ? "Confirm" : "Done", `/portal/${id}/now`) +
          button("Back", `/portal/${id}/back`)
      )
    }
  }
  const invoice = kind === "invoice" ? store.invoices.get(id) : undefined
  if (invoice) {
    if (method === "POST" && action === "now") {
      store.retryPayment(id, true)
      return redirect(`/invoice/${id}`)
    }
    return page(
      "Stand-in invoice",
      invoice.status === "open"
        ? button("Pay", `/invoice/${id}/now`)
        : `<p>This invoice is ${invoice.status}.</p>`
    )
  }
  return { ...page("Not found", ""), status: 404 }
}
