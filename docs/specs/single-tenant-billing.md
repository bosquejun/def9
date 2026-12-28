# Customer billing for the single-tenant sample

**Implementation update, 28 December 2026.** The billing module now owns the return screens. Fastify serves them on the API origin, including the script handoff at `/billing/test-return`. The sample needs no separate web server for these pages. The proposed frontend below remains separate work. The browser helper records the expected action in the same tab. The server confirms current state. The built-in screens show subscription details and payment due information without fetching invoice history.

Proposed on 28 December 2026. This plan covers the sample in `apps/sample-single-tenant`. It describes work to build.

## What a customer should be able to do

A customer signs in, chooses Supporter, completes hosted checkout and lands back on **Billing**. The page tells them which plan they have, what they owe today and when the next payment is due. They can come back later to manage payment details, see invoices, cancel or resume. They need no admin access or terminal.

The first release is complete when a regular user can do this in the Stripe sandbox and a second user sees only their own billing information.

## What happens today

The [checkout script](../../apps/sample-single-tenant/scripts/checkout.mjs) creates a new user with its own cookie and sends the browser back to `/admin/?billing=subscribed`. A local test reached `trialing` and processed subscription creation and invoice webhooks. That proves the trial started. A zero-dollar invoice does not prove a card was charged.

Changing the script's return path alone would show whichever user the browser signed in as. Keep the script as a separate test. Its terminal should report the result for its own user. Give it a neutral completion page that says “Return to your terminal” and shows no account data. Never transfer a session in a URL.

## Proposed boundaries

- Add a small React and Vite frontend under `apps/sample-single-tenant/web`. Serve it locally at `http://localhost:39471/billing` with a fixed port and proxy `/api` to the existing server on port 39470. Follow the [web proxy pattern](../../apps/web/vite.config.ts). The existing web app assumes organization membership, so leave its routes alone.
- Use the same hostname throughout. Cookies can be shared across localhost ports. Test the customer in a private browser profile separate from the operator. Keep `/admin` on 39470 for operators. Signing in as a customer must never require an organization or an admin role.
- Send the absolute frontend URL built from the current origin and the fixed path `/billing/return` as `returnTo`. A relative path resolves against the configured API app URL. Test mode already permits loopback. Preserve the [return address rules](../../packages/modules/billing/src/server/account/return-address.ts). Keep the webhook listener pointed at port 39470.
- Use the auth and billing contract entries, `@def9/client`, its TanStack Query options and `@def9/auth/client`. Infer data from the contracts. Keep provider keys, card data and Stripe SDK calls out of the browser. Reuse the behavior of the [organization billing screen](../../packages/modules/billing/src/admin/account/page.tsx) without importing admin internals.
- Keep the existing contracts, ownership checks, jobs and webhook processing. No new tables, public API, paid plans, entitlement rules or changes to the Stripe account defaults. Hosting the frontend on Render and extracting a reusable billing UI package are separate decisions.

## Customer experience

Follow [DESIGN.md](../../DESIGN.md) for both themes. Use the shared UI components, spacing tokens and Hugeicons. Put the signed-in email and a test-mode indicator above the current plan. Use one primary action per state. Stack plan choices on narrow screens and keep invoice actions accessible by keyboard.

| Account state | What the customer sees and can do |
| --- | --- |
| Signed out | Sign in and return to Billing. Offer registration only when enabled. Explain when initial admin setup is pending. |
| Free | Compare Free and Supporter, select monthly or yearly, and see the price and eligible trial before checkout. |
| Checkout unavailable | Keep the current plan visible. Disable unavailable intervals and explain why purchasing is unavailable. |
| Trialing | Show trial end, first payment date when known, amount and interval. Offer payment details and cancellation. |
| Active | Show the next renewal, billing details, interval change and cancellation. |
| Payment due | Show the server's payment notice and recovery action. Use the account's effective plan for access. |
| Scheduled to end | Show the effective end date and offer resume while allowed. |
| Ended | Show the effective plan and previous invoices. Offer checkout again without promising another trial. |

Read plan names and trial length from the [sample config](../../apps/sample-single-tenant/src/config/plans.ts) through `listPlans`. Format provider amounts using their currency. The current sandbox examples are $5 monthly and $50 yearly with 14 free days for eligible users. Do not hardcode those values. Hide purchase actions when the caller cannot manage billing.

## Checkout and return behavior

1. Load the signed-in session, `getAccount` and `listPlans`. Clear private cached data on sign-out or account change. Keep invoice queries scoped to the current account.
2. On an explicit click, send the plan ID, interval and return URL to `startCheckout`. Disable competing actions while opening the hosted page. Recover controls after an error or browser Back. Never retry checkout automatically.
3. Follow the [Stripe return pages spec](billing-return-pages.md) for hosted checkout, plan changes, portal returns, verification, error recovery and the neutral script page. The browser must confirm the signed-in account’s state before showing success.

## Implementation sequence

### 1. Deliver the first checkout

- [ ] Add the frontend entry, local start command and proxy. Verify direct navigation and hard reload at `/billing`.
- [ ] Add session handling, sign-in, optional registration, sign-out and a signed-in account summary.
- [ ] Render plan options and build the hosted checkout and return flow above. Make the script's completion page independent of browser login.
- [ ] Verify a regular customer can start a trial, close the tab, reopen Billing and still see Supporter.

### 2. Complete self-service

- [ ] Use `openPortal` for payment methods and billing details. Use `changePlan` for interval changes. Follow a returned provider URL or refresh immediately when the change completes in place.
- [ ] Confirm cancellation using `cancelsAtOnce` and the server's dates. Use `cancelSubscription` and `resumeSubscription`, then render the returned account. Distinguish canceling checkout from canceling a subscription.
- [ ] Add paginated `listInvoices`, invoice details via `getInvoice`, and provider links when available. Include empty, loading, unavailable and overdue states.

### 3. Verify and document

- [ ] Use the existing Stripe stand-in for automated tests. Cover normal checkout, duplicate clicks, browser Back, canceled checkout, forged return parameters, delayed events, failed refresh, expired sessions and account switching.
- [ ] Test two ordinary users. Verify neither can fetch the other's invoices, see stale cached data or use operator controls. Verify checkout is unavailable without configured prices.
- [ ] Exercise both themes, mobile widths, keyboard focus and screen-reader announcements for pending and confirmed changes.
- [ ] Run affected builds and type checks, lint, Node and Bun suites. Add a local walkthrough to the README and update the [billing page guide](../../apps/docs/content/docs/%28modules%29/billing/billing-page.mdx) after the sample works.

## Sandbox acceptance checklist

| Exercise | Evidence required |
| --- | --- |
| Browser checkout | Return to `/billing/return?billing=subscribed` as the same customer. The address cleans up to `/billing/return`. View Billing opens `/billing` with the confirmed plan. |
| Webhook delivery alone | Run the separate script with the listener active. Confirm the matching customer and processed webhook events in Billing → Connection before any manual refresh. A browser refresh can otherwise hide a delivery failure. |
| Return before webhook | Pause forwarding for a fresh checkout. Confirm account refresh recovers the trial or shows a pending state. Resume forwarding and replay the event. Verify one subscription and no duplicate invoices. |
| Actual sandbox charge | Use a dedicated sandbox customer and end the trial early in Stripe. Verify a successful nonzero test payment, paid invoice and active subscription in Def9. Record the amount and currency. |
| Management | Change interval, update the payment method, schedule cancellation and resume. Verify each confirmed state after reload. Test a failed renewal and recovery separately. |

Record results against the same customer and event timestamps. Exclude secrets, private Checkout URLs, cookies and card details from test evidence.
