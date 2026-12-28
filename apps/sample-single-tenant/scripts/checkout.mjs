import { contract } from "@def9/billing/contract"
import { z } from "zod"

const { listPlans, startCheckout, getAccount, refreshAccount } =
  contract.operations
const origin = "http://localhost:39470"

// Stripe can change its hosted URL format. Verify the session itself.
const testSession = z.object({
  livemode: z.literal(false),
  status: z.literal("open"),
  mode: z.literal("subscription"),
  client_reference_id: z.string(),
  url: z.url({ protocol: /^https$/ }),
})

export async function verifyCheckout(link, customer, request = fetch) {
  const key = process.env.DEF9_BILLING_STRIPE_SECRET_KEY
  if (!/^[rs]k[a-z]*_test_\S+$/.test(key ?? ""))
    throw new Error("Expected a Stripe test key.")
  const response = await request(
    "https://api.stripe.com/v1/checkout/sessions?status=open&limit=20",
    {
      headers: { authorization: "Bearer " + key },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    }
  ).catch(() => {
    throw new Error("Could not reach Stripe to verify the checkout session.")
  })
  if (!response.ok)
    throw new Error(
      "Stripe session verification failed (HTTP " +
        response.status +
        "). Check Checkout Sessions read access."
    )
  const { data } = z
    .object({ data: z.array(z.unknown()) })
    .parse(await response.json())
  const verified = data.some((item) => {
    const session = testSession.safeParse(item)
    return (
      session.success &&
      session.data.client_reference_id === customer &&
      session.data.url === link
    )
  })
  if (!verified)
    throw new Error(
      "No matching open test session for this customer. Check that the server and script use the same Stripe sandbox."
    )
}

export async function checkout(interval, request = fetch, wait = Bun.sleep) {
  if (!["month", "year"].includes(interval))
    throw new Error("Use month or year.")
  if (
    !/^[rs]k[a-z]*_test_\S+$/.test(
      process.env.DEF9_BILLING_STRIPE_SECRET_KEY ?? ""
    )
  ) {
    throw new Error("Set a Stripe test key in the single-tenant .env first.")
  }

  let cookie
  async function call(path, body) {
    const response = await request(origin + "/api/v1/" + path, {
      method: body ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        ...(body && { "content-type": "application/json" }),
        ...(cookie && { cookie }),
      },
      body: JSON.stringify(body),
    }).catch(() => {
      throw new Error(
        "Cannot reach " + origin + ". Check the single-tenant server."
      )
    })
    const result = await response.json()
    if (!response.ok)
      throw new Error(path + ": " + (result.error?.code ?? response.status))
    if (path === "auth/sign-up") {
      cookie = response.headers.get("set-cookie")?.split(";")[0]
      if (!cookie) throw new Error("Sign-up did not start a session.")
    }
    return result.data
  }

  const plans = listPlans.output.parse(await call("billing/plans"))
  const plan = plans.find((p) => p.id === "supporter")
  const price = plan?.prices.find((p) => p.interval === interval)
  if (!price) throw new Error("Refresh Supporter prices under Billing → Plans.")
  console.log(
    "Supporter",
    price.currency === "USD"
      ? "$" + (price.amount / 100).toFixed(2)
      : price.amount + " " + price.currency + " minor units",
    "per",
    interval
  )
  if (plan.trialDays)
    console.log(plan.trialDays, "free days. No initial charge expected.")

  const email = "checkout-" + crypto.randomUUID() + "@example.com"
  await call("auth/sign-up", { email, password: crypto.randomUUID() + "Aa1!" })
  console.log("Test customer:", email)
  const before = getAccount.output.parse(await call("billing/account"))
  if (!before.testMode || !before.canPay || before.provider.id !== "stripe") {
    throw new Error("The running app must have Stripe enabled in test mode.")
  }
  const input = startCheckout.input.parse({
    plan: plan.id,
    interval,
    returnTo: origin + "/billing/test-return",
  })
  const page = startCheckout.output.parse(await call("billing/checkout", input))
  await verifyCheckout(page.url, before.customer.id, request)
  console.log("Open this private test link within five minutes:\n" + page.url)
  console.log("Waiting for Def9 to record the subscription…")
  function verify(account) {
    const sub = account.subscription
    if (!sub) return false
    if (sub.status === "incomplete") return false
    if (
      account.plan?.id !== plan.id ||
      sub.interval !== interval ||
      !["trialing", "active"].includes(sub.status)
    ) {
      throw new Error(
        "Unexpected subscription: " + sub.status + " / " + sub.interval
      )
    }
    console.log("Supporter", interval, sub.status)
    return true
  }
  for (let i = 0; i < 60; i++) {
    await wait(5000)
    if (verify(getAccount.output.parse(await call("billing/account")))) {
      console.log(
        "Subscription synced without a manual refresh. Check Billing → Connection for the event."
      )
      return
    }
  }
  const account = refreshAccount.output.parse(
    await call("billing/account/refresh", {})
  )
  if (verify(account))
    throw new Error(
      "Subscription found on refresh. Check Stripe CLI webhook delivery."
    )
  throw new Error(
    "No subscription found. Check whether checkout was completed."
  )
}

if (import.meta.main) {
  checkout(process.argv[2] ?? "month").catch((error) => {
    console.error(
      error instanceof z.ZodError
        ? "Unexpected Def9 response shape."
        : error.message
    )
    process.exitCode = 1
  })
}
