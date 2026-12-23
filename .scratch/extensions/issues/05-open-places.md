# Which places are open on every module, and which its author opens

Type: grilling
Status: open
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

## What the code does today

Written on 24 December 2026, when the user asked to build [the declaration](04-declaration.md) before the spec. It's a starting point, and answers none of the questions above.

- `before(module, operation)` works on every operation of every module. An author doesn't open it and can't close it. If one goes wrong around sign-in, the way out is to turn it off in the config and start the app again.
- An extension can add to another extension's operations.
- `extension()`, `extensions` in `defineHandlers()` and `EXTENSION_FAILED` keep their names. `EXTENSION_FAILED` now also covers an addition that breaks.
