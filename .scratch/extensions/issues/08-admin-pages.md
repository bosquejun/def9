# What an extension can add to another module's admin pages

Type: prototype
Status: open
Blocked by: 02, 05

## Question

What can an extension add to a page it doesn't own, and how does it look there? Build a rough version in the admin's own frame, using impeccable and [DESIGN.md](../../../DESIGN.md): user profiles on a user's page, and the audit log's history on any record's page. Offer a few clearly different directions.

Cover:

- which places a page has: a panel in the main column or beside it, a tab, a button by the title, a table column, a form field, a sidebar item or a whole page
- what the component receives, such as the record or its ID, and how that is typed, when the admin file can import only the types of `index.ts`, where [additions are named](04-declaration.md)
- a page with five extensions installed, and how they're ordered or folded away
- loading, failing, missing permissions and the open organization
- pages a module wrote itself, next to ones generated from a resource
- how a page says ahead of time that an extension will refuse something, such as an eleventh member
- a profile photo, when the generated form takes only text, numbers and choices, and the admin loads images only from the app itself
