# Ship the Def9 developer preview

Label: wayfinder:map

## Destination

Set the acceptance criteria for an independent TypeScript developer to install a feature, author a module and operate a small SaaS app with Def9.

## Notes

Follow [the preview specification](../../docs/specs/v0.1/README.md) and [glossary](../../GLOSSARY.md). The developer authorized implementation of settled work alongside planning. Leave open product choices visible. Use the repository milestone tracker for implementation evidence.

## Decisions so far

- [Select the fourth official module](issues/01-modules.md): the preview ships without email, and account recovery stays with an admin.
- [Define the supported deployment](issues/02-deployment.md): one server with SQLite, HTTPS and daily backups is supported for real data, as a preview.
- [Choose a public reference application](issues/03-demo.md): the demo stays local until the first ten developers have tried Def9.

## Not yet specified

Which operating costs and support commitments emerge from the first external deployments. Revisit after collecting independent developer feedback.

## Out of scope

Email, self-service account recovery, billing, PostgreSQL, multiple hosts, source ejection, MCP and commercialization follow preview validation.
