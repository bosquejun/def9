# Usage data

`@def9/telemetry` reports anonymous usage from the CLI, running apps and the admin. [The docs page](../../apps/docs/content/docs/%28reference%29/telemetry.mdx) tells people what it sends and how to turn it off. Keep it in step with [the event schemas](../../packages/telemetry/src/events.ts), which are strict, so nothing else can be sent.

Decided on 26 December 2026. It replaces the decision of 22 December that Def9 reports no usage.

- **Reports go to a PostHog project in the EU** that discards IP addresses, set in [the destination](../../packages/telemetry/src/destination.ts). `telemetry.def9.dev` is a CNAME to PostHog's managed proxy, which runs on Cloudflare. In our DNS it has to stay "DNS only", or Cloudflare refuses it. The key is public and can only add events.
- **Our own checks report nothing.** Scripts that start an app or run the CLI set `DEF9_TELEMETRY_DISABLED`.
- **The admin asks first.** `defineAdminApp({ usageReporter })` tells the core the ID the app reports under, and the core asks it before every report, so a choice made on one server counts on all. The switch starts on, like the CLI, because the data is anonymous. The screen needs `admin:manageUsage` app-wide, so an organization's owner can't decide for the app. Upgraded apps are asked too.
- **It never collects an email.** A random ID already tells apps apart. An email would only say who to contact, and as personal data it would need a choice nobody made in advance. To hear from users, offer a separate signup.
- **The admin module has a table now**, `admin__usage`, so it needs a database.
- **Def9's own address** is in every release, so the service behind it can change without breaking old versions.
- **The app sends the admin's counts.** The admin's security policy only allows its own server, and this way we never see the address of a person who uses someone's app.
- **Opting out fails safe.** Settings that can't be read count as a no, and so does any value of `DEF9_TELEMETRY_DISABLED` that isn't clearly a no to it.
- **One computer isn't one person.** A host without a lasting disk gets a new ID on every deploy, so count production apps with care.
