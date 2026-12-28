---
"@def9/billing": patch
---

Set `stripe({ managedPayments: false })` to disable Managed Payments for your app's Checkout sessions when your Stripe account enables it by default. Leaving the option unset preserves the account default.
