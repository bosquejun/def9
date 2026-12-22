# What must be true before a public launch

Type: grilling
Status: resolved

## Question

Which conditions must hold before Def9 is promoted in public?

Consider the install command working from public npm, a set number of developers finishing the install guide with someone watching, known limits stated plainly, and a way to report problems. On 22 December 2026, `npx @def9/cli create` failed with a 404 for some minutes after 0.1.1 was published, until npm listed the new packages. The preview map has [defined the supported deployment](../../preview/issues/02-deployment.md): one server, Node 24 or newer, SQLite and daily backups. Its rehearsal passed with 0.1.1 from npm.

Writing the teams tutorial on 22 December 2026 turned up two things a new developer meets:

- Every start printed a Fastify deprecation warning, `FSTDEP023`. Fixed the same day, and `packages/frameworks/fastify/tests/warnings.test.ts` fails if a start prints any Node warning. It is not released yet.
- `system_admin` is the only built-in role, so the app's admin has to create another before inviting someone with less access.

## Answer

Decided by the developer on 22 December 2026.

**Before any big launch post,** such as Show HN, Console.dev, the newsletters or Reddit:

1. **Strangers can install it.** Three new developers in a row reach a running app without help, and at least one finishes the changelog task in [the test kit](../../../docs/validation/README.md). They count toward the ten.
2. **Windows and macOS are tested.** CI creates, builds and starts an app on both. If Windows fails and isn't quick to fix, the install page says so.
3. **There is somewhere to ask.** GitHub Discussions takes questions, and a short form takes bug reports. No Discord, because an empty one looks abandoned.
4. **Security problems can be reported in private.** The repository has a `SECURITY.md` and GitHub's private vulnerability reporting.

Discussions and private reporting were turned on the same day.

**What doesn't hold up a launch:** a README picture, a contribution guide, a code of conduct, or four passes out of five in [the agent test](10-agent-kit.md). If that test falls short, the launch doesn't mention agents.

**A ready-made member role** waits until after launch. The multi-tenant tutorial shows how to create one. It moves up if testers get stuck there.
