# Next.js sample

One [Next.js](https://nextjs.org) app with its own pages and Def9's API. It uses `@def9/nextjs`, which isn't released yet. [The spec](../../docs/specs/nextjs.md) says what it does today and what comes next.

From the repository root:

```sh
bun install
bunx turbo build --filter=@def9/sample-nextjs^...
bun run --filter @def9/sample-nextjs seed
bun run --filter @def9/sample-nextjs dev
```

Open `http://localhost:3020`. The first time you sign in, it asks for the setup token from the terminal and makes you the admin. A restart makes a new token, so set `DEF9_AUTH_SETUP_TOKEN` in `.env` to keep one. [`.env.example`](.env.example) shows how. Delete `.data` to start over.

| Page                                                                      | What it shows                                                                                                        |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [Changelog](src/app/page.tsx)                                             | Public data that Next.js builds ahead of time with `asPublic()`, and clears after a publish                          |
| [Requests](src/app/requests/page.tsx)                                     | The visitor's own data, from an installed module, and a [Server Action](src/app/requests/actions.ts) that adds to it |
| [Publish](src/app/publish/actions.ts)                                     | An operation that needs a permission, from [a module in this app](src/modules/releases/contract.ts)                  |
| [Sign in](src/app/sign-in/actions.ts) and [setup](src/app/setup/page.tsx) | The auth module's operations behind the app's own pages                                                              |

The API has the same data at `http://localhost:3020/api/v1`, such as `/releases`.

For production, build and start it:

```sh
bun run --filter @def9/sample-nextjs build
bun run --filter @def9/sample-nextjs start
```

There's no admin yet, and a release published through the API shows up on the changelog only once Next.js renews the page. Both are later steps in the spec.
