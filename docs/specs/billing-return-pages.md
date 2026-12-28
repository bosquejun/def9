# Stripe checkout and billing return pages

**Implementation update, 28 December 2026.** Billing owns the screens and inherits the app identity from admin. The single Continue action defaults to `/` and supports `returnPages.continueTo`. This supersedes the navigation and branding proposals below. The server verifies the returned Stripe session against the signed-in customer and payer. The screens distinguish paid, trial, no charge, pending, failed, canceled and verification errors. A URL alone cannot confirm a charge. The terminal script uses a separate neutral handoff at `/billing/test-return`.

Proposed 28 December 2026 · Companion to [single-tenant customer billing](single-tenant-billing.md).

## Decision

Give customers a clear answer when they come back from Stripe. Did their plan change, was money collected, and what can they do next? Use one browser entry point, `/billing/return`, and render the appropriate result page from verified account data. Keep `/billing` as the permanent account page.

The four existing Def9 outcomes cover hosted Checkout and the customer portal. There is no separate Stripe error URL in this integration. A failed attempt can stay on the hosted page, a request can fail before navigation, and a renewal can fail with no browser present. Handle each where the customer can act on it.

## URL map

For browser actions pass `new URL("/billing/return", window.location.origin).href` as `returnTo`. The proposed local frontend origin is `http://localhost:39471`. Def9 adds the outcome. Use the [existing return address validation](../../packages/modules/billing/src/server/account/return-address.ts).

| Journey | Destination | What the page does |
| --- | --- | --- |
| [Checkout](../../packages/modules/billing/src/server/account/checkout.ts) completed | `/billing/return?billing=subscribed` | Refresh the account. Check the expected plan, interval and status before confirming a trial or subscription. |
| Checkout canceled | `/billing/return?billing=canceled` | Read current state. Offer a return to plans. Never cancel an existing subscription. |
| [Plan or interval change](../../packages/modules/billing/src/server/account/changes.ts) confirmed | `/billing/return?billing=changed` | Compare refreshed plan and interval with the requested values. |
| Left the plan confirmation page | `/billing/return` | Show current billing details without announcing a change. |
| [Portal home or payment method flow](../../packages/modules/billing/src/stripe/portal.ts) | `/billing/return?billing=updated` | Refresh account and invoices. Leaving and completing can produce the same URL. Never claim a card was saved based on this hint. |
| Script checkout | `/billing/test-return` with the Checkout outcome | Show “Return to your terminal” for either outcome. The terminal owns the test session. Never read the browser user's billing details here. |

Serve both routes on hard reload. Update the script only when its neutral destination is reachable. Keep the API-only script usable without Vite by making the frontend destination opt-in. Existing admin and organization return URLs remain valid and unchanged.

## Result pages

Use one responsive layout with a descriptive heading, one sentence explaining the outcome, verified plan details and one prominent action. Use the shared Def9 design tokens, visible keyboard focus and a status announcement when checking finishes. Show sandbox mode when confirmed by the account. Avoid automatic redirects while the customer is reading.

| Page | Example heading | Details and primary action |
| --- | --- | --- |
| Checking | Checking your subscription | Keep the last confirmed plan visible. Disable repeat checkout while checking. |
| Trial success | Your Supporter trial has started | Show trial end, recurring price and interval. Show “View billing”. A zero-dollar invoice is never proof of a charge. |
| Active subscription | Your subscription is active | Show plan and renewal date when known. Show “View billing”. Only display a receipt for a verified matching paid invoice with a positive amount. |
| Confirmed change | Your plan has changed | Show the confirmed interval and effective plan. Show “View billing”. |
| Checkout canceled | Checkout closed | Show the current plan and “Return to plans”. Avoid claims about charges. |
| Pending | We’re still checking your subscription | Explain that confirmation may take time. Offer “Check again” and a link to Billing. |
| Payment due | A payment needs attention | Show amount due, currency and next retry when available. Offer “Update payment method” if permitted. |
| Error | We couldn’t check your subscription | Keep the last confirmed state. Offer “Try again” for the read only. Never imply payment failed because the API timed out. |
| Neutral return | Your billing details | Show the current account without claiming a change. Offer “View billing”. |

## How to choose the page

1. Before leaving, store a short-lived per-tab intent with the account ID, action, expected plan and interval, previous state and start time. Expire it after 30 minutes. Store no credentials, provider links or card details. Treat it only as context for messages.
2. Parse a single known `billing` value with Zod. Remove the query from history with replace. For missing, unknown, repeated, stale or mismatched hints, show the neutral view. A direct visit or reload must still work. Ignore arbitrary redirect targets.
3. Restore the signed-in session first. On expiry, sign in and return to a fixed internal route. Discard intent and cached data when the user changes. Never fetch by an account ID from the URL or browser storage.
4. For a matching positive return call `refreshAccount` once, deduplicated across renders. Refresh invoice queries. Prefer confirmed outstanding payment information over success copy. Confirm a new subscription only on a matching transition to `trialing` or `active`. For a change, require the new plan or interval to differ from the previous state. A portal return without a verifiable change stays neutral.
5. If the expected transition is missing, read `getAccount` after 2, 5 and 10 seconds. Stop on confirmation, sign-out, navigation or unmount. Then show Pending. A failed refresh shows Error. Manual rechecks respect rate limits. Clear the intent on a terminal result. Never automatically start a second checkout.
6. On browser Back or a restored tab, reset pending buttons and re-read the account. Webhooks can arrive before, after or without a return. The subscription and invoice data determine access and payment status.

## Other Stripe outcomes

- **Before redirect.** Show unavailable plans or provider errors beside the initiating action. Preserve the selection. For an existing subscription, reload Billing. Only an explicit customer action may retry checkout.
- **Declines and bank authentication.** Leave recovery to hosted Checkout. If the customer closes the tab or a link expires, recheck the account on their next visit. Do not invent a redirect for an abandoned session.
- **Immediate changes.** A null change URL, cancellation or resume completes inside Billing. Use the returned account or refetch. Show the actual scheduled end date or immediate end.
- **Invoices and renewals.** Hosted invoice and PDF links have no application return contract. Refresh on focus. Surface later failures and recovery on Billing even if nobody visited a return page.
- **Webhooks.** Keep `POST /api/v1/billing/webhooks/payments` on the API server, locally port 39470. Keep signature verification and event processing server-side. A browser visit cannot acknowledge a webhook. Do not expose raw provider errors or secrets in page content, analytics or logs.

## Delivery and acceptance

- [ ] **Routing.** Add both frontend routes and the fixed return URL helper. Cover all four hints, bare returns, invalid input and direct reloads. Verify existing admin returns still work.
- [ ] **State and presentation.** Build the resolver against billing contract types. Test all result pages in both themes at mobile and desktop widths. Verify keyboard recovery and screen reader announcements.
- [ ] **Failure handling.** Test forged success on Free, stale intent, another signed-in user, duplicate renders, closed tabs, expired login, timeouts and delayed confirmation. Assert no duplicate checkout or cross-account data.
- [ ] **Sandbox walkthrough.** Complete a trial, cancel a separate checkout, change interval, leave the portal without edits and recover from a failed payment. Confirm a nonzero payment separately. Verify the script return exposes no account information.
- [ ] **Delivery evidence.** Check matching webhook events independently of browser refresh. Record test results in the parent plan without private URLs or personal details. Document the routes after they ship.
