# Define the supported deployment

Type: grilling
Status: closed

## Question

What single-instance deployment, restore drill and account recovery evidence would justify recommending the preview for real user data?

## Answer

Decided 2026-12-22: support one server for real data, and keep calling it a preview. That means one Node 24+ process, SQLite on a persistent disk, HTTPS from a web server in front, and a backup every day and before each release, kept on another machine. Several servers, other databases and hosts that start a copy per request aren't supported.

The evidence is `bun run check:deploy`, which passed with 0.1.1 from npm on Node 26: production refused pending migrations, cookies were secure over HTTPS, a backup of the running app restored accounts, membership and data, and saved data survived a crash. `bun run check:recovery` covers revoked members after a restore. An admin resets passwords, as [decided earlier](01-modules.md).

The rehearsal ran on one computer with a stand-in for Caddy. The developer accepted that without a trial on a hosted server first. A hosted trial would add evidence and isn't a release gate.
