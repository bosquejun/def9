---
"@def9/core": patch
---

A `resource()` can now store who owns a record without showing it. Before, `ownedBy` had to name a field of the entity, so every response included the owner's ID. It can now also name a column that only the model has:

```ts
// contract.ts
items: resource(Bookmark, { ownedBy: "ownerId" })

// server/models.ts
defineModel(bookmarks, { columns: { ownerId: z.string() } })
```

`create` fills the column with the caller's ID, and nobody can send one. A policy from `defineResourcePolicy()` can use it in `scope` and in the `row` of its rules. If the model has no such column, TypeScript, `def9 check`, `def9 build` and startup report it. That now includes a misspelled `ownedBy`, which used to fail in `resource()`.

An `ownedBy` that names an entity field works as before. To hide an owner you already store, move the field from the entity to the model's `columns`. The table stays the same.
