# How an extension adds fields to another module's records

Type: prototype
Status: open
Blocked by: 01, 04

## Question

How does user profiles add a photo and job title to auth's users? Build a rough version to see whether it holds together from the table to the typed client.

- **Where they're stored:** in the extension's own table, by user ID, or in columns on auth's table. Each module keeps its own migrations and owns its own tables.
- **Where they show up:** in auth's own answers, such as the list of users, or only in the extension's operations. The client, API reference and generated forms all read auth's contract, which the extension can't edit. Vendure and WordPress keep added fields under one key, so they can't clash with fields the record gets later.
- **What they can do:** whether a list can filter or sort by them, whether the admin's generated form can edit them, and who may read them.
- **When the user is removed:** how their fields go too, in the same transaction or soon after. A user can also be removed while the extension is [turned off](04-declaration.md) or not installed.
- **Links:** whether the [planned links](../../../docs/def9/composition.md#links) are how this works, or whether this replaces them. As designed, links leave their rows behind when a record is deleted.
