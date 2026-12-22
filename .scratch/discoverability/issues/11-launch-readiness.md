# What must be true before a public launch

Type: grilling
Status: open

## Question

Which conditions must hold before Def9 is promoted in public?

Consider the install command working from public npm, a set number of developers finishing the install guide with someone watching, known limits stated plainly, and a way to report problems. On 22 December 2026, `npx @def9/cli create` failed with a 404 for some minutes after 0.1.1 was published, until npm listed the new packages. The preview map has [defined the supported deployment](../../preview/issues/02-deployment.md): one server, Node 24 or newer, SQLite and daily backups. Its rehearsal passed with 0.1.1 from npm.

Writing the teams tutorial on 22 December 2026 turned up two things a new developer meets:

- Every start printed a Fastify deprecation warning, `FSTDEP023`. Fixed the same day, and `packages/frameworks/fastify/tests/warnings.test.ts` fails if a start prints any Node warning. It is not released yet.
- `system_admin` is the only built-in role, so the app's admin has to create another before inviting someone with less access.
