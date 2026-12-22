# Security policy

## Report a vulnerability

Please don't open a public issue. [Report it privately on GitHub](https://github.com/bosquejun/def9/security/advisories/new) instead, so it can be fixed before anyone else reads about it.

Include what someone could do with it, the steps to reproduce it, and the versions of Def9 and Node you used. A small app or a failing request helps most.

One person maintains Def9. You'll get a reply in the report, and credit in the advisory if you want it.

## Supported versions

Def9 is in preview. Fixes go into the newest release only, so upgrade with `npx def9 upgrade` before you report. All `@def9/*` packages share one version.

## What Def9 protects

[The security notes](docs/def9/security.md) list the protections Def9 turns on by default, and [the deployment guide](https://def9.dev/docs/deploy) covers what you set up yourself, such as HTTPS and backups.
