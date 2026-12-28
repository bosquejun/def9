# How an app page knows its organization

Type: grilling
Status: open
Blocked by: 11, 12

## Question

A signed-in person can belong to several organizations, and [an operation that runs in one](../../../docs/def9/organizations.md#tenants-in-the-core) expects its ID or slug in the `Def9-Tenant` header. Where does an app page get it from?

- **The choice:** from the address, such as `/acme/settings`, from a subdomain, or from the one someone picked last? Does Def9 pick one way, or work with each?
- **Passing it on:** once a page knows it, how do its reads, Server Actions, cached functions and the browser's client all get the same one, without naming it every time?
- **No access:** someone opens the address of an organization they don't belong to. Do they see "not found" or "not allowed"?
- **Shared copies:** may members share a cached result when their roles differ?
- **Before anyone signs in:** an organization's [name and logo](../../../docs/def9/organizations.md#brand) on public pages.
- **Any tenant provider:** the core knows tenants, not organizations. The answer has to work for another provider, and for apps without tenants.
