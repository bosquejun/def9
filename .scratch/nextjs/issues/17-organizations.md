# How an app page knows its organization

Type: grilling
Status: resolved
Blocked by: 11, 12

## Question

A signed-in person can belong to several organizations, and [an operation that runs in one](../../../docs/def9/organizations.md#tenants-in-the-core) expects its ID or slug in the `Def9-Tenant` header. Where does an app page get it from?

- **The choice:** from the address, such as `/acme/settings`, from a subdomain, or from the one someone picked last? Does Def9 pick one way, or work with each?
- **Passing it on:** once a page knows it, how do its reads, Server Actions, cached functions and the browser's client all get the same one, without naming it every time?
- **No access:** someone opens the address of an organization they don't belong to. Do they see "not found" or "not allowed"?
- **Shared copies:** may members share a cached result when their roles differ?
- **Before anyone signs in:** an organization's [name and logo](../../../docs/def9/organizations.md#brand) on public pages.
- **Any tenant provider:** the core knows tenants, not organizations. The answer has to work for another provider, and for apps without tenants.

## Answer

The page names it once, with `def9.tenant()`. Decided with the developer on 28 December 2026.

```tsx
// app/[org]/projects/page.tsx
const { org } = await params
const acme = def9.tenant(org)
const { data } = await acme.api(projects).listProjects()
```

- **Where it comes from** is the app's choice. The docs recommend the address, such as `/acme/projects`, so that a shared link opens the right organization.
- **What it gives:** `api()`, `visitor()` and `requireVisitor()` for that organization. A cached function gets the organization as part of `visitor`. A Server Action names it again, and Def9 checks membership again. In the browser, the typed client [takes it in its options](../../../docs/def9/client.md#tanstack-query).
- **No access** looks like "not found", as in the API.
- **Shared copies:** members don't share one, because their roles can differ. The organization's name and logo are public, so everyone can.
- **The word is "tenant",** because the core knows tenants and not organizations. It works with any tenant provider, and an app without one never sees it.

The code is a draft, and nothing was run.
