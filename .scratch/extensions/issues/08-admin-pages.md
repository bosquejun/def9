# What an extension can add to another module's admin pages

Type: prototype
Status: open
Blocked by: 02, 05

## Question

What can an extension add to a page it doesn't own, and how does it look there? [Every page that shows one record is open](05-open-places.md), and no other page is. Build a rough version in the admin's own frame, using impeccable and [DESIGN.md](../../../DESIGN.md): user profiles on a user's page, and the audit log's history on any record's page. Offer a few clearly different directions.

Cover:

- which places such a page has: a panel in the main column or beside it, a tab, a button by the title or a form field. Columns on a list are out for now, and any module can already add pages and sidebar items of its own.
- what the component receives, such as the record or its ID, and how that is typed, when the admin file can import only the types of `index.ts`, where [additions are named](04-declaration.md). The place names [the operation that reads the record](05-open-places.md), such as `users.get`, so its input and answer have types.
- a page with five extensions installed, and how they're ordered or folded away
- loading, failing, missing permissions and the open organization
- pages a module wrote itself, next to ones generated from a resource. They name [their record's operation](05-open-places.md) in `defineAdmin()`. What if two pages name the same one, and should the open organization's page name one, although its address has no ID of its own?
- how a page says ahead of time that an extension will refuse something, such as an eleventh member. The invites page isn't open, so the reason may have to come with the operation.
- how the admin says that [no page shows the record](05-open-places.md): on the screen in development, and in the browser's console in production
- a profile photo, when the generated form takes only text, numbers and choices, and the admin loads images only from the app itself
- what the places are called. `onRecord` and `everyRecord` are placeholders, and `on()` already means listening to an event.
