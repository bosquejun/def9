---
version: 1
slug: "packages-modules-billing-src-admin-index-ts"
primary_target: "packages/modules/billing/src/admin/index.ts"
related_targets: []
---

# Billing in the admin

Mode: Operate. Two audiences share one set of parts.

- **The customer**: someone who manages an organization's plan. They come rarely, to check what they pay, switch plan, fix a failed payment or fetch an invoice for their accountant.
- **The operator**: the developer who runs the app. They come to see what needs attention, look up one customer, and check that Stripe is connected.

Card data and price math stay on Stripe's pages. The admin says what will happen, sends people there, and greets them when they come back.

## Direction contract

THESIS: A statement, not a pricing page. Every screen answers "what is paid, what is due, what happens next" in rows and dates. Refuses the default: three pricing cards with a highlighted middle, and a dashboard of metric tiles.

OWN-WORLD: Graphite Blueprint as DESIGN.md has it. Hairline rules, 13px tables, tabular figures aligned right, dates in words, status as a label with a color, Geist Mono only for IDs, lookup keys and commands. One blue button at most. No cards, no illustration beyond the empty state's outline.

STORY: The customer reads their plan, its price and the next date in one line, and finds the one thing to do if a payment failed. The operator reads what needs work first, then the figures, then who joined. Each problem names its fix and links to it.

FIRST VIEWPORT: Customer: title, then a notice only if money is due or the plan ends, then tabs Plan and Invoices; Plan opens with the plan's name and status at the left, price and next date at the right, then the plans as rows, each with its price and one action. Operator: title, "Needs attention" rows with a link each at the left, a 320px aside of figures at the right, the newest customers below. Primary action: the first plan that can be bought, or Pay now when money is due; none on the operator's pages, except Connect Stripe before a key is set.

FORM: Settings page and record pages of the existing admin. seed: none (pinned). The request names the surface, "Don't forget the admin ui screen", and asks for it to match the one that exists: "Use /impeccable for consistent and yet complete UIUX of how billing looks like".

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
