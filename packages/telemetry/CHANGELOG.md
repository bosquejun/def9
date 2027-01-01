# @def9/telemetry

## 0.11.0

No changes in this release.

## 0.10.0

No changes in this release.

## 0.9.0

No changes in this release.

## 0.8.0

No changes in this release.

## 0.7.0

No changes in this release.

## 0.6.0

No changes in this release.

## 0.5.0

No changes in this release.

## 0.4.0

No changes in this release.

## 0.3.0

### Minor Changes

- ce604ff: **Def9 now collects anonymous usage data**, from the CLI, running apps and the admin. It sends which commands ran and whether they worked, which of Def9's own modules an app has, and how often each one's admin screens were opened. It never sends names, emails, settings, error messages or anything your app stores. It sends nothing from CI or tests.

  **An app with the admin sends nothing until someone decides.** The admin asks after the first account is set up, and once in apps you upgrade, with a switch that starts on. Change it under Settings, then Usage data. This needs the new `admin:manageUsage` permission, and a new table, so run `def9 migrate` when you deploy. `@def9/admin` now needs a database. The CLI, and an app without the admin, say so once before they send anything. An app without the admin keeps its random ID in `.def9/telemetry.json`, which git ignores.

  To turn it off, run `npx def9 telemetry disable`, or set `DEF9_TELEMETRY_DISABLED=true` for one app or a server. `DEF9_TELEMETRY_DEBUG=1` prints the data instead of sending it. [Usage data](https://def9.dev/docs/telemetry) lists every field.
