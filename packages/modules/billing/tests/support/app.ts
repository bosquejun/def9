import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { TestContext } from "node:test"

import auth, { bearer, session } from "@def9/auth"
import billing from "@def9/billing"
import { stripe as payWithStripe } from "@def9/billing/stripe"
import {
  defineConfig,
  defineLogger,
  type Binding,
  type Listener,
} from "@def9/core"
import type { LogRecord } from "@def9/core/adapters"
import { createApp } from "@def9/core/server"
import { createRestAdapter } from "@def9/http"
import organizations from "@def9/organizations"
import {
  startStripe,
  stripeWebhookSecret,
  testDatabase,
  type FakeEvent,
  type FakeStripe,
} from "@def9/test-support"

type BillingOptions = NonNullable<Parameters<typeof billing>[0]>

export const plans = [
  { id: "free", name: "Free", limits: { projects: 1 } },
  {
    id: "pro",
    name: "Pro",
    description: "For one busy team",
    features: ["10 projects"],
    limits: { projects: 10 },
    prices: { month: "pro_monthly", year: "pro_yearly" },
  },
  {
    id: "team",
    name: "Team",
    limits: { projects: null },
    prices: { month: "team_monthly" },
  },
] satisfies BillingOptions["plans"]

/** The prices those plans name, as someone would set them up in Stripe. */
export function addPrices({ store: { addPrice } }: FakeStripe) {
  const pro = { product: "prod_pro", unit_amount: 1900 }
  addPrice({ ...pro, id: "price_pro_month", lookup_key: "pro_monthly" })
  addPrice({
    ...pro,
    id: "price_pro_year",
    lookup_key: "pro_yearly",
    unit_amount: 19000,
    interval: "year",
  })
  addPrice({
    id: "price_team_month",
    product: "prod_team",
    lookup_key: "team_monthly",
    unit_amount: 4900,
  })
}

export const appUrl = "https://app.example.test"

type RequestOptions = {
  method?: string
  body?: unknown
  /** The signed-in person's cookie. */
  as?: string
  /** An API key. */
  key?: string
  /** The organization, sent as the Def9-Tenant header. */
  org?: string
  headers?: Record<string, string>
}

const admin = { email: "admin@example.test", password: "admin password" }

type Settings = {
  /** Whether organizations pay, rather than people. */
  teams?: boolean
  options?: BillingOptions
  stripeOptions?: Parameters<typeof payWithStripe>[0]
  listeners?: Listener[]
  bindings?: Binding[]
  stripe?: FakeStripe
  directory?: string
}

/** Starts an app with billing, a stand-in for Stripe, and a first admin. */
export async function startBilling(t: TestContext, settings: Settings = {}) {
  const { teams = false, options, listeners, bindings } = settings
  const stripe = settings.stripe ?? (await startStripe())
  if (!settings.stripe) {
    addPrices(stripe)
    t.after(() => stripe.close())
  }
  const directory =
    settings.directory ?? mkdtempSync(join(tmpdir(), "def9-billing-"))
  const logs: LogRecord[] = []
  let setupToken: string | undefined
  const config = defineConfig({
    logger: defineLogger({
      write(record) {
        logs.push(record)
        setupToken ??= /Setup token: (\S+)$/.exec(record.message)?.[1]
      },
    }),
    database: testDatabase({ directory }),
    // Tests say when jobs run.
    jobs: { worker: false },
    modules: [
      auth({ strategies: [session(), bearer()] }),
      ...(teams ? [organizations()] : []),
      billing({
        plans,
        appUrl,
        provider: payWithStripe({
          secretKey: stripe.key,
          webhookSecret: stripeWebhookSecret,
          apiUrl: stripe.url,
          ...settings.stripeOptions,
        }),
        ...options,
      }),
    ],
    listeners,
    bindings,
  })
  const app = createApp(config)
  await app.start()
  t.after(async () => {
    await app.close()
    if (!settings.directory) {
      rmSync(directory, { recursive: true, force: true })
    }
  })
  const adapters = app.modules.map((runner) => ({
    base: `/${runner.id}`,
    adapter: createRestAdapter(runner),
  }))

  async function call(
    path: string,
    { method = "GET", body, as, key, org, headers = {} }: RequestOptions = {}
  ) {
    const sent = new Headers(headers)
    if (as) sent.set("cookie", as)
    if (key) sent.set("authorization", `Bearer ${key}`)
    if (org) sent.set("def9-tenant", org)
    const url = `https://example.test/api/v1${path}`
    const found = adapters.find(({ base }) => path.startsWith(base))
    if (!found) throw new Error(`No module answers ${path}`)
    const response = await found.adapter.handle({
      url,
      method,
      headers: sent,
      // As it would arrive over HTTP. A webhook's body is text already.
      body:
        body && typeof body === "object"
          ? JSON.parse(JSON.stringify(body))
          : body,
    })
    return {
      status: response.status,
      cookie: response.headers.get("set-cookie")?.split(";")[0],
      body: JSON.parse(await response.text()),
    }
  }
  const post = (path: string, body: unknown, options: RequestOptions) =>
    call(path, { method: "POST", body, ...options })

  let adminCookie = ""
  if (setupToken) {
    await post("/auth/setup", { ...admin, token: setupToken }, {})
  }
  adminCookie = (await post("/auth/sign-in", admin, {})).cookie ?? ""

  /** Sends a request to the webhook, as Stripe does. */
  function send(body: string, signature?: string) {
    return call("/billing/webhooks/payments", {
      method: "POST",
      body,
      headers: signature ? { "stripe-signature": signature } : {},
    })
  }
  let delivered = stripe.store.events.length

  return {
    app,
    config,
    stripe,
    logs,
    directory,
    call,
    post,
    send,
    adminCookie,

    /** Signs up someone new and returns their cookie. */
    async signUp(name: string) {
      const { cookie, status } = await post(
        "/auth/sign-up",
        {
          email: `${name.toLowerCase()}@example.test`,
          name,
          password: "long enough password",
        },
        {}
      )
      if (status !== 200 || !cookie) throw new Error(`Sign-up got ${status}`)
      return cookie
    },

    /** Has Stripe send every event it hasn't sent, and the app handle them. */
    async deliver({ run = true } = {}) {
      const events = stripe.store.events.slice(delivered)
      delivered = stripe.store.events.length
      for (const event of events) {
        const { body, signature } = stripe.deliver(event)
        const { status } = await send(body, signature)
        if (status !== 200) throw new Error(`${event.type} got ${status}`)
      }
      if (run) await app.jobs.run()
      return events
    },
    /** Loses the events that Stripe would send now. */
    lose() {
      delivered = stripe.store.events.length
    },
    sendEvent(event: FakeEvent) {
      const { body, signature } = stripe.deliver(event)
      return send(body, signature)
    },

    /** Opens the payment page of a plan. */
    checkout(
      options: RequestOptions,
      body: object = { plan: "pro", interval: "month" }
    ) {
      return post("/billing/checkout", body, options)
    },
    async account(options: RequestOptions) {
      const { body } = await call("/billing/account", options)
      return body.data
    },
    /** Subscribes someone, and tells the app about it. */
    async subscribe(options: RequestOptions, body?: object) {
      const page = await post(
        "/billing/checkout",
        body ?? { plan: "pro", interval: "month" },
        options
      )
      if (page.status !== 200) {
        throw new Error(`Checkout got ${JSON.stringify(page.body)}`)
      }
      const { subscription } = stripe.store.pay(page.body.data.url)
      await this.deliver()
      return subscription
    },
  }
}
export type BillingApp = Awaited<ReturnType<typeof startBilling>>
