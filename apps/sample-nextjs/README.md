# Next.js sample

One [Next.js](https://nextjs.org) app with its own pages and Def9's API. It uses `@def9/nextjs`, which isn't released yet. [The spec](../../docs/specs/nextjs.md) says what it does today and what comes next.

From the repository root:

```sh
bun install
bunx turbo build --filter=@def9/sample-nextjs^...
bun run --filter @def9/sample-nextjs seed
bun run --filter @def9/sample-nextjs dev
```

Open `http://localhost:3020`. The terminal shows a link that creates the first admin. It works for an hour after the last start. To choose the token in it, copy [`.env.example`](.env.example) to `.env`. Delete `.data` to start over.

| Page                                                                      | What it shows                                                                                                        |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [Changelog](src/app/page.tsx)                                             | Public data that Next.js builds ahead of time with `asPublic()`, and clears after a publish                          |
| [Requests](src/app/requests/page.tsx)                                     | The visitor's own data, from an installed module, and a [Server Action](src/app/requests/actions.ts) that adds to it |
| [Publish](src/app/publish/actions.ts)                                     | An operation that needs a permission, from [a module in this app](src/modules/releases/contract.ts)                  |
| [Sign in](src/app/sign-in/actions.ts) and [setup](src/app/setup/page.tsx) | The auth module's operations behind the app's own pages                                                              |

The admin is at `http://localhost:3020/admin`, with the screens of the installed modules. Both have the same sign-in.

The API has the same data at `http://localhost:3020/api/v1`, such as `/releases`.

For production, build and start it:

```sh
bun run --filter @def9/sample-nextjs build
bun run --filter @def9/sample-nextjs start
```

A release published through the API shows up on the changelog only once Next.js renews the page. That's a later step in the spec.
