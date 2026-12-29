# Admin

`@def9/admin` is a module that serves one React app at `/admin`, made of the screens your other modules bring.

```ts
import admin from "@def9/admin"

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  modules: [auth(), feedback(), admin({ title: "Acme" })],
})
```

`def9 build` bundles it into `dist/admin-app`, and the host serves it. Without `admin()`, or with `admin({ enabled: false })`, nothing is bundled and the modules' screens are ignored. Turned off, the module keeps its operations, permissions and table, and the app keeps to the usage choice made in it.

Its options are on [the Admin page](../../apps/docs/content/docs/%28modules%29/admin/index.mdx), and [Admin screens](../../apps/docs/content/docs/%28modules%29/admin/screens.mdx) shows how a module adds its own.

| Package           | What it is                                                                          |
| ----------------- | ----------------------------------------------------------------------------------- |
| `@def9/admin`     | The module: the app, its sidebar, its build and the `admin:access` permission       |
| `@def9/admin-kit` | The library modules use to add screens. It keeps modules from importing each other. |
| `@def9/ui`        | Plain components and the theme, which know nothing about Def9                       |

## Add screens to a module

Use [Def9 UI](ui.md) for components shared with standalone React websites, including avatars, badges, alerts, toast feedback, and data tables.

[Admin screens](../../apps/docs/content/docs/%28modules%29/admin/screens.mdx) shows how to add pages, widgets and generated screens. A module points its `admin` loader at a file that exports a `defineAdmin()` result.

- **Bind it to a const before exporting it.** TypeScript 6.0 doesn't rewrite an `import()` inside an `export default` expression.
- **Pages** are default-exported components, and each loads when it's first opened.
  The admin shows the shared Def9 loader inside the workspace while a page loads.
  That's for the code. For the data, put a `Suspense` in the page with a skeleton of it as the fallback: `AdminPageSkeleton` when the whole page waits, or `SkeletonGroup` around the part that does.
- **Widgets** show outside the module's own pages, in one of these slots:
  - `home`: the admin's first page, in a two-column grid.
  - `topbar.start`: the top bar, right after the breadcrumbs.
  - `topbar.end`: the top bar's right end, before the search button.

  Widgets in a slot appear in the order their modules are installed. A top bar widget should be a small control, like a `ghost` `icon-sm` `Button` with a tooltip. It shows nothing while it loads, and if it fails it drops out of the bar and logs the error to the console.

- **Page paths** belong to the module, so two modules can't collide.
- **Groups** put nav items under a label in the sidebar. Items from any module with the same `group` share one group, and groups appear in the order their first item is installed. Items without a `group` come first, with no label, after Home. Collapsed to icons, the labels fold away and a gap stays between groups. Settings nav items take `group` too: Appearance and Password are under Personal, and Roles under Access.

| From the kit                                             | Use                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `useModule(contract)`                                    | The module's [client](client.md): `api` for calls and `q` for TanStack Query options |
| `ModuleLink`, `useModuleNavigate()`, `useModuleParams()` | Moving between the module's pages, or its settings pages                             |
| `useModuleSearch()`                                      | A filter or tab kept in the address. `ModuleLink` sets it with `search`              |
| `useWebhookUrl(contract, name)`                          | The address of a `webhook()` operation, to show or copy                              |
| `AdminPage`, `PageTabs`                                  | Page layouts, below                                                                  |
| `ConfirmDialog`                                          | Asks before every delete or remove, below                                            |
| `UnsavedChanges`                                         | The bar that holds many unsaved choices until Save                                   |
| `TextField`, `submitErrors()`                            | Forms                                                                                |

### Page layouts

Every page starts with `AdminPage`: an `h1` title, a description under it, and `actions` for buttons at the right. What follows depends on the page:

| Layout             | How                             | For                                                                                                                                       |
| ------------------ | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| One column         | `<AdminPage title description>` | A module's landing page: a table or a list of cards, 64rem wide and centered in the workspace                                             |
| Narrow             | `width="narrow"`                | Forms, settings and text, 48rem wide and centered in the workspace                                                                        |
| Full width         | `width="full"`                  | Only content that doesn't fit in 64rem, such as a table with many columns                                                                 |
| Two columns        | `aside={…}`                     | A record with its properties, status or related records in a 320px column at the right, which stays in view while the main column scrolls |
| Tabs down the left | `<PageTabs>` inside the page    | Sections of one page, with the tab list in a 192px column and the open tab at the right                                                   |

```tsx
<AdminPage title={data.title} aside={<Properties request={data} />}>
  <Activity request={data} />
</AdminPage>

<AdminPage title="Billing" description="What this workspace pays for.">
  <PageTabs
    label="Billing"
    tabs={[
      { value: "plan", label: "Plan", content: <Plan /> },
      { value: "invoices", label: "Invoices", icon: Invoice01Icon, content: <Invoices /> },
    ]}
  />
</AdminPage>
```

The columns follow the page's width, not the window's. Below 48rem the aside moves under the main column, and below 640px the tabs run across the top. The first tab opens unless `defaultValue` names another. To keep the open tab in the URL, pass `value` and `onValueChange`. A tab's `meta`, such as a count, shows beside its label. Pass `orientation="horizontal"` to keep the tabs across the top: next to an `aside`, so the page doesn't get three columns, and on a record with a few tabs whose content needs the width. Pass `width="narrow"` to keep the open tab's content to 48rem, centered under the tabs, so a row's label stays close to what sits at its right, as on a role's tabs. The tab list keeps the full width.

A page below a nav item's own page, such as `/$id` or `/new`, passes `back={{ to: "/roles", label: "Roles" }}` for a link above its title to the page it belongs to. The admin also adds the page's title as the last breadcrumb, after the nav item.

### Generate pages for a resource

A module can opt into an admin screen for a [resource](contract.md#resources) with `resources: [{ name: "notes", label: "Notes", to: "/notes" }]`, where the contract declares `operations.notes`.

The resource needs a list operation. Its sidebar item opens a list with 25 records per page and a **Load more** button. If enabled, create opens `/notes/new` and detail opens `/notes/$id` under the module. Edit and confirmed deletion live on the detail page. The screens use the permissions and tenant scope of each operation. The server still applies row policies and can refuse an individual change.

- Set `settings: true` to use the settings area. Use `group`, `icon` and `staffOnly` as on other sidebar items.
- Supply a `details` component that takes `{ id: string }` to add controls under a record. Auth uses it for role assignments and password recovery.
- An explicit loader in `pages` or `settings.pages` wins at the same path. For example, register `"/notes/$id": () => import("./note.tsx")` to keep the generated list and provide your own detail page.

Forms use the operation's input schema. They support strings, numbers, booleans and enums, including nullable fields and defaults. Booleans and enums use `Select` from `@def9/ui`, and an enum keeps its values' types, so a numeric one sends numbers. A blank defaulted field on create lets the server choose its value. Updates send the ID and changed fields. Generated fields, ownership and read-only fields stay out of the editor. If the input includes an unsupported field, such as an array, a date or a nested object, the admin leaves out that form and its button, so supply a custom screen for that write.

### Creating, editing and removing

Every module follows the same pattern, so people find the same controls in the same place on every screen:

| Task              | Where                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Creating a record | Its own page at `/new` under the list, such as `/roles/new`, opened by a **New role** button in the list's `actions`. The page is `width="narrow"`, with a `back` link to the list, titled **New role**, with a sentence on what happens next. The form ends with **Create role** and a **Cancel** link back to the list. Once created, it opens the new record's page, or the list if records have none. Declare `/new` beside `/$id`: the admin tries a fixed path first.                                             |
| Editing a record  | On the record's own page, never a separate `/edit` page. A few fields save with their own button. Many choices, such as permissions, wait in the unsaved changes bar until **Save**.                                                                                                                                                                                                                                                                                                                                    |
| Removing a record | At the end of the record's page, or its **General** tab, with a sentence on what is lost. Every delete or remove, of a record or of a row such as a role's member, and signing out a session, uses `<Button variant="destructive">` and asks first in `ConfirmDialog` from `@def9/admin-kit`, titled **Remove <thing>?**, with what is lost and the action's own destructive button. Set `dismissLabel`, such as **Keep Pro**, when **Cancel** could be read as the action. Removing a record then returns to the list. |

A page rather than a dialog, because a page keeps its address, so a reload, the back button and a shared link all work; it has room for the fields a record gains later; it works the same on a phone; and it loads lazily like every other page. Besides confirming a delete or remove, use a dialog only to create something without leaving another task, such as a new tag from inside a picker, and only for one to three fields.

A record people configure, like a role, puts its work in tabs, with name, facts and removal last under **General**. A record people mostly read, like a feedback request, keeps its facts in an `aside` instead.

### Settings pages

Settings has its own sidebar, opened from **Settings** at the bottom of the main one, above the account. It starts with the admin's own **Appearance** page, then lists every module's settings pages in the order modules are installed. **Back** returns to the page settings was opened from.

Auth adds **Sign-in methods** and **Sessions** for the signed-in account. Sign-in methods has the password, and the accounts people [connect](auth.md#google-and-github) at Google and GitHub. Staff with the relevant permissions also get the following pages.

- **Users** lists accounts. Open one to inspect it, edit the name, remove it, assign or remove global roles, or issue a one-time password reset token. Email is read-only. Accounts are created through setup or sign-up.
- **API keys** lists key IDs, names, expiration dates and roles. With `bearer()` enabled, create a key and copy the secret before closing the form. With an organization open, the page is about its own keys instead of the app's. The role picker offers the roles you may give. A key without roles has no permissions. Confirm revocation to withdraw the key immediately. See [API keys](auth.md#api-keys).
- **Roles** manages the app's own roles and who holds them. With an organization open, it manages that organization's roles instead: no People tab or step, because its Members page gives roles out, `Owner` is read-only, and permissions the viewer doesn't have there are locked. The user picker and the People step of role creation also require `auth:users.list`.

Roles has two tabs. **All roles** lists every role, the built-in one first: the modules it reaches, who holds it, and how many of the installed permissions it grants. A role that grants `auth:roles.manage` is marked **Manages access**, since whoever holds it can give themselves any permission. **Compare** puts every permission against every role, to see where roles overlap; a role's name there opens it. **New role** opens `/roles/new`, which creates a role in three steps: **Name**, **Permissions** and **People**. Each step shows a summary of what's chosen, and a step already reached opens again with a click. Permissions is the same checklist as a role's page, and can start from what another role grants, a one-time copy. People lists who will hold the role. Nothing is saved until **Create role**, which makes the role, grants its permissions and gives it to each person, then opens it. A name that's taken goes back to the first step, and if a later part fails, the page says what and links to the role to finish there. A role's page has three tabs across the full width: **Permissions**, **People** and **General**, each tab showing its count, so how many people a change reaches is visible while editing. Permissions says how many of the installed permissions the role grants, and can show all of them, only the granted ones or only the rest, with a filter by name. Each module is a section that folds away, and a button beside the filter opens or closes them all together. Modules start open unless there are more than 24 permissions, and a filter or view opens every module it matches. A module's header keeps a box that sets its permissions, how many it grants, **Changes access** when it grants one that does, and how many changes wait to be saved. Inside, there's a checkbox for each permission, grouped by resource, with a box per resource that sets them all. A resource with one permission reads as one row, such as **Manage API keys**. Each change is marked **Adding** or **Removing** where it is, and changes wait in a bar until **Save permissions**. `auth:roles.manage` is marked **Changes access**, and permissions `system_admin` can't lose are marked **Always kept**. **People** gives the role to one of the app's users, and lists everyone who holds it, with when they got it and a button that takes it away. **General** renames the role and shows when it was added and its ID, and **Remove role** removes it, asking once more first. The built-in `system_admin` can't be renamed or removed, and its permissions to open the admin and manage roles are locked on, so nobody can lock everyone out. Checking `auth:roles.manage` on any other role warns what it allows. These screens need `auth:roles.manage`.

A module adds pages there with `settings`, shaped like its own `pages` and `nav`:

```ts
const authAdmin = defineAdmin(contract, {
  settings: {
    nav: { label: "Sessions", icon: ComputerPhoneSyncIcon, to: "/sessions" },
    pages: { "/sessions": () => import("./sessions.tsx") }, // /admin/settings/auth/sessions
  },
})
```

Settings pages live under `/settings/<module ID>`, apart from the module's own pages, so a module can use the same path in both. Inside a settings page, `ModuleLink` and `useModuleNavigate()` go to other settings pages. Pass `area="pages"` to reach the module's own pages instead, or `area="settings"` for the reverse.

Plain components come from `@def9/ui`, such as `import { Button } from "@def9/ui/components/button"`. A component belongs there if it would make sense in an app without Def9, and in the kit if it knows about modules, contracts or Def9 errors. The kit doesn't re-export `@def9/ui`.

The app's `tsconfig.json` needs `"jsx": "react-jsx"` and `"DOM"` and `"DOM.Iterable"` in `lib`, because the loader brings the screens into the same project. The app installs `react`, `@tanstack/react-query` and whatever else its own screens import. A published module lists them, with `@def9/admin-kit` and `@def9/ui`, as optional peer dependencies.

To keep a module's API but leave out its screens, install it with `{ ...billing(), admin: false }`.

## How it looks

The admin follows [DESIGN.md](../../DESIGN.md), and its frame comes from shadcn's `dashboard-01` block: a sidebar that collapses to icons, and one rounded workspace with breadcrumbs above the page. Breadcrumbs come from each module's `nav`. A nav item without an `icon` gets a plain box.

Icons come from Hugeicons' free set, `@hugeicons/core-free-icons`. A nav item's `icon` is the icon itself, such as `Message01Icon`, not a component. To draw one elsewhere, pass it to `Icon` from `@def9/ui/components/icon`, as `<Icon icon={Message01Icon} />`. A module that uses icons lists both `@hugeicons/core-free-icons` and `@hugeicons/react` as dependencies. The admin bundles a single copy of each.

The tokens are in `@def9/ui/globals.css`, so your screens can use classes such as `text-muted-foreground`, `text-error` and `text-blueprint-hover`. The admin starts dark. Each person can pick dark, light or system, and their browser remembers it.

The Def9 logo is on the sign-in screen, in the sidebar and in the browser tab. The `title` you give `admin()` names the app in the browser tab and on the sign-in screen. An organization's own pages show [its brand](organizations.md#brand) in place of all of these.

To match the rest of the admin:

- **Spacing** uses tokens such as `gap-space-medium` and `p-space-large`. [DESIGN.md](../../DESIGN.md#9-spacing-and-geometry) says when to use each.
- **Lists** use the `Table` from `@def9/ui`, with numbers and dates aligned right. A short list in a widget can be plain rows.
- **Loading** has two steps. The logo shows while a page's code loads, and a skeleton of the page while its data does. Build the skeleton from the page's own parts, such as its table columns, with `SkeletonText` and `SkeletonButton` where the data goes, so nothing moves when it arrives. A page or widget without one keeps the logo until its data is there.
- **Failures** need no code: a page or widget that throws gets a message with a retry. A record that doesn't exist gets no retry.
- **Form errors** for the whole form go in `FormMessage` from `@def9/ui`, and those of one field show under its `TextField`.

## Search

⌘K or Ctrl+K opens one dialog with pages, actions and records. The user docs are under Admin screens in `apps/docs`; this is why it works as it does.

- **The browser asks each record source on its own**, through an ordinary list operation with `search`. So a result is only something the person could already list, and one slow module loses only its own group. There is no search index and no search endpoint.
- **A model keeps one normalized column, `searchText`**, matched with `LIKE`. It behaves the same on SQLite and Postgres. It scans the table, which is fine at admin sizes; sorting a large table by another column can be slow.
- **Writes that skip `model()`** leave the column as it was. Rows with `NULL` are filled at the next start.
- **Record groups sit below pages and actions**, in the order modules are installed, so rows don't move while results arrive.
- **No history, recent items or app-level hiding** yet.

## Who gets in

The admin calls `GET /api/v1/admin/access`, which requires the `admin:access` permission. `system_admin` has it. Give it to other people through a [role](auth.md#roles-and-permissions).

- **A visitor** sees the sign-in screen, at whatever page they asked for.
- **Someone without the permission** sees why they can't enter, and can sign out.
- **Every operation still checks its own permission.** Opening the admin grants nothing else.

The access response includes `userId` and the caller's effective `permissions` in that scope. The admin refreshes on focus, every minute while active and after successful mutations through its query client. When the caller or grants change, it discards cached page data.

Pass a permission from the module contract as `requires` on a nav item or widget. Nested pages inherit the closest matching nav item, including when opened directly. For a custom action, check its permission in the component as well.

```tsx
// For a module that declares permissions.notes with crud("notes").
const nav = { label: "Notes", to: "/notes", requires: permissions.notes.list }

function NewNoteLink() {
  const allowed = usePermission(contract, permissions.notes.create)
  return allowed ? <ModuleLink to="/notes/new">New note</ModuleLink> : null
}
```

Import `usePermission` and `ModuleLink` from `@def9/admin-kit`. The hook checks global grants by default. Use `usePermission(contract, permissions.notes.create, "current")` for an operation that runs in the selected organization.

### Organizations

With [organizations](organizations.md) installed, the admin also asks inside the open organization, so someone who holds `admin:access` only in their own organization can run it there. People who hold it app-wide are staff. That opens the admin outside organizations only: they can't open one they don't belong to. The open organization is in the address, `/admin/o/<slug>/…`, and `useTenant()` from the kit reads it and opens another.

- A nav item with `staffOnly: true` is hidden from people who aren't staff, such as auth's Users. Unless it runs in a tenant, it's about the platform, so it's also hidden while an organization is open. Set `inTenant: "optional"` to keep it there. The same goes for search entries.
- A module whose operations all run in a tenant shows its nav items and widgets only while an organization is open. Set `inTenant: true` for organization-only items, `false` for global items, or `"optional"` to use the open organization's grants when present. The same option works on widgets.
- The module that provides tenants adds `tenants: { switcher, start }` to its `defineAdmin()`. The switcher takes the logo's place at the top of the sidebar, and gets the app's own as `appLogo`, to show while no organization is open. `start` is the screen for someone who isn't staff before they open an organization.
- The optional `tenants.brand` finds the name and logo that a page shows in place of the app's, or returns null for a page of the app itself. It runs before anyone has signed in, so it only calls public operations. Screens read the answer with `useTenant().brand`, and the kit's `TenantAvatar` draws it. Without `brand`, every page keeps the app's own.
- The optional `tenants.welcome` shows below the sign-in screen's heading. Organizations uses it to say what an invite link is for. `tenants.invite` reads the invite in the address, which the sign-in screen gets as `invite` once `tenants.brand` has found who it's from.

The API authorizes each request independently of these display rules.

### Sign-in

Sign-in comes from the module that provides auth, through `account` in its `defineAdmin()`:

```ts
defineAdmin(contract, {
  account: {
    signIn: () => import("./sign-in.tsx"), // gets onSignedIn, offerSignUp and children
    menu: () => import("./account-menu.tsx"), // gets onSignedOut
    pages: { "/setup": () => import("./setup.tsx") }, // /admin/auth/setup
  },
})
```

Anyone can open `account.pages`, signed in or not. They show in the sign-in screen's layout, without the admin's shell. Auth has two: one [creates the first admin](auth.md#the-setup-flow), and people come back to the other from [Google or GitHub](auth.md#google-and-github). A path can't be in `pages` too.

`offerSignUp` is true when a module provides tenants and the address names none, because someone new can then join or create an organization. Otherwise a new account opens nothing. Put `children` below your heading. It's what `tenants.welcome` has to say, if anything. When `useTenant().brand` isn't null, name it in the heading, as in "Sign in to Harbor Coffee", since nothing else on the page says what the form opens.

`@def9/auth` has both, and its sign-in screen goes to `/admin/auth/setup` while the app has no system admin. With `offerSignUp`, it lets people create an account too, unless the app has `signUp: false` and they bring no `invite`. If the module that provides auth has no `admin` loader, the build stops, because nobody could sign in.

## How it's built

`def9 build` calls each module's `admin` loader while a hook intercepts the import. That gives the file's path without running browser code on the server. Vite then bundles those files with the admin's shell, and a module's server code never enters the browser build.

- **The build needs Node 24 or newer**, for the hook. The built app also runs on Bun.
- **The build reads the config.** Required environment variables may be unset then, so a build machine needs no secrets. Invalid values still fail it, and the app checks everything when it starts.
- **Shared libraries are single copies.** React, TanStack Query, Router and Form, Zod, the core and the kit are all the ones `@def9/admin` uses, whatever version a module has. Two copies would break hooks and the cache.
- **Contracts are single copies too.** `useModule()` finds a module by its contract object. In development, Vite bundles installed packages ahead of time, which would copy a contract that another module imports, so module packages are left out of that step.
- **Files are served from memory** with a [strict content security policy](security.md#response-headers), so a page can only load scripts, styles and fonts from the app itself.

## While developing

`def9 develop` also serves the admin with hot reload, at `http://localhost:39491/admin`. `/admin` on the API redirects there. It forwards `/api` to the app, so sessions work.

Editing a file in a module's admin folder updates the page without restarting the API. TypeScript doesn't check those edits until something else triggers a build, so rely on your editor or run `tsc`.

## Not yet

- Slots on other modules' pages, placed by the app
