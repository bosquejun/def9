---
"@def9/core": minor
"@def9/admin": minor
"@def9/fastify": minor
"@def9/billing": minor
---

Fastify serves module-provided public files. Billing ships customer return pages at `/billing/return` and related result paths. When appUrl points to the site root, hosted flows now default to the built-in return page. Explicit returnTo values still take precedence. Set returnPages to false to keep your previous root redirect and reserve the routes for your app.

The pages inherit app branding from admin and verify Stripe checkout outcomes for the signed-in payer. Configure the Continue button with returnPages.continueTo (default /).

Organization checkouts carry the tenant across tabs. Verified organization checkouts can continue to an app-provided local route with returnPages.organizationContinueTo and an :organizationId segment.
