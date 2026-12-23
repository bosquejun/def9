# How authors start and test a package

Type: grilling
Status: open
Blocked by: 09

## Question

How does someone go from nothing to a package they can trust, and how does code inside an app become one?

- What a starting template contains, which command makes it, and how to try the package in a real app while writing it.
- What authors test with. `@def9/test-support`, which runs our own modules on SQLite and Postgres, isn't published.
- Whether the template can publish from GitHub Actions without a stored npm token. npm plans to end direct publishing with tokens that skip two-factor authentication on 28 February 2027.
- Whether a command checks a package before it's published: its entry points, its peer dependencies, its migrations on both databases, and that no server code reaches the browser.
