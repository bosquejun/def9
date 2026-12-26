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
- **One backend is one app.** Whether it has the admin is just one of the modules it reports. With the admin, its ID is in its database, which survives deploys and is shared by its servers. Without it, a UUID is in `.def9/telemetry.json` in the project, because an app may have no database. Commands use the computer's own ID, since some run before there's a project.
- **The project's ID stays out of git.** A committed one would be shared by every fork and template, and would tie a public project's reports to its owner. `.def9` also holds files that people commit, so its own `.gitignore` names only this file, and itself.
- **Counts are estimates.** Teammates' copies of a project count separately in development. Without the admin, a host that deploys from git gets a new ID on every deploy. Apps with the admin report only after someone agrees, so their share looks lower than it is.
