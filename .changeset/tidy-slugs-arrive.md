---
"@def9/organizations": patch
"@def9/core": patch
---

Organizations have a `slug` made from their name, such as `acme-inc`. The admin's address now reads `/admin/o/acme-inc/`, and the `Def9-Tenant` header takes the slug or the ID, so older links keep working. A migration gives existing organizations a slug at startup.

A tenant provider may now resolve what the caller named to a different tenant ID.
