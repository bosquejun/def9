# How authors start and test a package

Type: grilling
Status: open
Blocked by: 09

## Question

How does someone go from nothing to a package they can trust, and how does code inside an app become one?

- What a starting template contains, which command makes it, and how to try the package in a real app while writing it.
- How handlers get their type. An app writes `export default defineHandlers(…)`, but in a package that emits type declarations TypeScript refuses that with TS2883. Def9's own modules write out the type, `ReturnType<typeof defineHandlers<typeof planLimits>>`, and that works for an extension too. Does the template do the same, or does the core change so nobody has to?
- What authors test with. `@def9/test-support`, which runs our own modules on SQLite and Postgres, isn't published.
- Whether the template can publish from GitHub Actions without a stored npm token. npm plans to end direct publishing with tokens that skip two-factor authentication on 28 February 2027.
- Whether a command checks a package before it's published: its entry points, its peer dependencies, its migrations on both databases, and that no server code reaches the browser.

## Notes

[A Def9 command writes the `def9` block](09-package.md) in `package.json` from the code. Decide here which command, and when it runs.
