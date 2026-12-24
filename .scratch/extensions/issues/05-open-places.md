# Which places are open on every module, and which its author opens

Type: grilling
Status: resolved
Blocked by: 01, 02

## Question

Does every module open a standard set of places without its author doing anything, such as a step around each operation and a panel on each record's page? Or does its author open each one?

- An open place is a promise to keep it. Operations and page addresses are already public, so how much more does a standard set promise?
- Can an author close a place? In auth, a slow or failing step around sign-in could lock everyone out.
- Does `extension()` stay the way an author opens a place, although it takes exactly one binding? Are the admin's slots the same thing under another name?
- If `extension()` stays, what is it called? It declares an extension point, while [an extension is now a module](04-declaration.md). `extensions` in `defineHandlers()` and the error `EXTENSION_FAILED` have the same problem.
- How does startup know which places an admin page has? [A missing place has to stop the app](04-declaration.md), but nothing on the server runs the admin file.
- Can an extension open places of its own for other extensions, as plugins can in Medusa, Strapi and Grafana?
- What does Def9 itself open, for an extension that isn't about one module?

## Answer

Two kinds of place are open on every module, without its author deciding so: every operation, and the admin page of every record. It doesn't matter whether the module is official, the app's own, another extension or the extension itself. In the first version nobody can close one, and nobody can open another kind.

```ts
adds: {
  memberLimit: before(organizations, "createInvite"),
  profileCard: onRecord(auth, "users.get"), // the page of one user
  log: after(everyOperation),
  history: onRecord(everyRecord),
},
```

`before` works today. The other names are placeholders until [06](06-operations.md) and [08](08-admin-pages.md) pick them.

- **Operations:** every one, including sign-in and webhooks. The audit log has to see modules whose authors never thought of it. In Medusa authors choose, and its steps for inviting someone have no place at all.
- **Records' pages:** every page that shows one record, generated or written by hand. Of today's four, only the user's is generated. Roles, customers and feedback items have hand-written ones. Lists, forms and other pages stay closed, because none of the test cases clearly needs them.
- **What a place promises:** an operation promises its name, input and output, as its contract already does to API clients. It doesn't promise to stay the only way to do something. If organizations later adds an operation that invites many people at once, plan limits won't stop it until its author covers that one too. A record keeps a page, but the page can move or look different.
- **Closing one:** an author can't. When a check before sign-in breaks, people who are signed in and API keys keep working, and the app can turn the addition off. Closing sign-in and sign-up would also rule out a captcha, or a rule about which email addresses may sign up. The risk is that closing one later breaks the extensions that use it, while opening one later breaks nothing.
- **What Def9 opens itself:** a place after every operation, and one on every record's page. There's none before every operation, because no test case refuses everywhere and one broken check there would stop the whole app. Jobs and startup have none either. Whether an extension can listen to events is for [06](06-operations.md).
- **The admin's slots:** stay as they are, outside `adds`. They belong to Def9's own frame, and any module can already put widgets there. Widgets have no names, so an app still can't turn off a single one.
- **Naming a page:** by the operation that reads its record. Startup checks the operation as it does for `before()`, and that the module has admin screens at all.
- **Which record a page shows:** a generated page knows. A hand-written one says so in `defineAdmin()`, and has to when its address has a part that changes, so that no page is left out by mistake:

  ```ts
  pages: {
    "/": () => import("./list.tsx"),
    "/$id": { record: "getNote", page: () => import("./note.tsx") },
    "/reports/$month": { record: false, page: () => import("./report.tsx") },
  },
  ```

- **A record without a page:** gets past startup, because the server never runs an admin file. Billing has `getInvoice`, for example, but no page for one invoice. The admin then opens without the addition and says so: on the screen in development, and in the browser's console in production. Refusing to open would lock everyone out because of one card.
- **`extension()`:** stays for what a module asks the app, which takes exactly one answer. It isn't a place for extensions, so it's now called a **gap**. Only the app fills one, because no test case needs more. [06](06-operations.md) can change that for plan limits, if it decides that organizations has to ask for its member limit itself.

| Today | From now on |
| --- | --- |
| `extension()` | `gap()` |
| `extensionPoints` in a contract, `extensions` in `defineHandlers()` | `gaps` in both |
| `EXTENSION_FAILED` when the app's function or the module's default breaks | `GAP_FAILED` |
| `EXTENSION_FAILED` when an addition breaks | stays |
| "Extension point" for both | only for a place where an extension can add something |

For the spec:

- `extension()`, `extensionPoints`, `extensions` and `EXTENSION_FAILED` have been on npm since 0.1.1. The new names break apps that use `bind()` with billing, and modules that use `extension()`. Nobody else was running an app on 22 December 2026, so changing them costs the least now.
- Two ways to let startup find a record without a page were turned down: a list of records in every contract, and a build step that runs the admin files. Both cost more than they save.
- The new words change [composition.md](../../../docs/def9/composition.md), [the lexicon](../../../docs/def9/lexicon.md) and [the philosophy](../../../docs/def9/philosophy.md#4-explicit-over-magic), whose "no silent fallbacks when an extension fails" is about gaps.

Only the types of the `record` line were tried, in a throwaway file. TypeScript asks for it when the address has a `$`, and offers only operations that read. [06](06-operations.md), [08](08-admin-pages.md), [12](12-versions.md) and [15](15-app-connections.md) got notes from this.

## What this changes in the code

[The declaration](04-declaration.md) and a first `before()` were built on 24 December 2026, ahead of the spec. Compared with that code:

- **Stays:** `before()`, `adds`, `needs`, the switch in the config and `EXTENSION_REFUSED`.
- **Gets new names:** everything in the table, in the core, the REST adapter, billing, the sample and the docs. The `extension_failed` result of `invoke()` splits in two as well, so an app with its own transport has one more to handle.
- **Needs the `record` line:** the hand-written pages of a role, a customer and a feedback item, the examples in the docs, and the pages that the CLI writes when someone ejects a generated one. Other authors' admin files with such a page break too.
- **Isn't built yet:** the place on a record's page, the place after an operation, and the admin's message about a record without a page.
