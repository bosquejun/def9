---
"@def9/auth": minor
"@def9/admin": patch
"@def9/admin-kit": patch
"@def9/ui": patch
---

People can sign in with Google and GitHub. Turn it on with `auth({ signInWith: [google(), github()] })` and set each one's client ID and secret. The admin's sign-in page then has a button for both. A page of your own can use `startProviderSignIn` and `session.finishProviderSignIn()`. See [Google and GitHub](https://def9.dev/docs/auth/google-and-github).

In the admin's settings, **Password** is now **Sign-in methods**, where people also connect and disconnect accounts. **Its address changed** from `/settings/auth/password` to `/settings/auth/sign-in-methods`.

A user may now have no password, and sets a first one with `setPassword`. Auth adds a migration, which runs when the app starts. **If your app owns auth's tables** (`migrations: "app"`), create `auth__identities` in a migration of your own.

- `account.pages` in `defineAdmin()` adds pages that anyone can open to the admin, for a module that supplies its sign-in.
- `ProviderMark` in `@def9/ui` draws Google's and GitHub's logos.
- Short messages in the corner of the built admin, such as billing's after a payment, look right again. The admin's own security policy blocked their styles.
