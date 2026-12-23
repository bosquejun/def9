# How an extension is written and installed

Type: grilling
Status: resolved
Blocked by: 01

## Question

What does an author write, and what does an app add to its config? Decide by writing the three test cases in two or three shapes and comparing them.

- Is an extension a definition of its own, or a module that also says what it extends? The audit log is both, and user profiles may have no operations of its own.
- How does it name the module it extends: by importing its contract, or by ID? After a rename, an import fails at type-check and an ID matches nothing without a word. How does the audit log say "every module"?
- What can it own: an ID, tables and migrations, options, environment variables, permissions, operations, jobs and admin pages? Under which address are its operations served?
- Where does it go in `defineConfig()`, how does the config turn one part off, and does the order matter?
- What happens when the module it extends isn't installed, or no longer has the place it uses? In Vendure, such an addition vanishes without a word.
- Where does an extension live in an app that never publishes it?

## Answer

An extension is a module that also lists what it adds to others, and an app installs it like any module. This is shape A [below](#sketches), plus a contract and `needs`:

```ts
// plan-limits/index.ts
const planLimits = defineModule({
  id: "plan-limits",
  contract: defineContract({ operations: {} }),
  adds: { memberLimit: before(organizations, "createInvite") },
  needs: [billing],
  server: () => import("./server/handlers.ts"),
})

export default planLimits
```

```ts
// def9.config.ts
modules: [
  auth(),
  organizations(),
  billing({ plans }),
  planLimits(),
  { ...userProfiles(), adds: { profileCard: false } }, // turns one addition off
],
```

- **What it owns:** whatever a module can. Its ID names its tables, permissions, jobs and address, so its operations are never served under another module's address. It always has a contract, even without operations.
- **Where it lives:** in a package, or in `src/modules/<id>/` when the app never publishes it.
- **Additions:** `adds` in `index.ts` gives each one a name and a place, and the server and admin files hold its code under the same name. One extension can add to several modules. Only its author decides the places, so an app's options can't move them.
- **Naming a module:** by importing it, as `api()`, `on()` and `bind()` already expect. A place that covers every module, such as `everyOperation`, comes from Def9. It includes the app's own modules, other extensions and the extension itself.
- **Modules it only calls:** go in `needs`, which any module may use. The modules it adds to count as needed already.
- **When something is missing:** without the module or the place, the app doesn't start and `def9 check` fails. The message says which extension needs what. Additions to admin pages are left out without an error when the app has no admin, or leaves that module's screens out.
- **Turning one off:** on the extension's own line in the config. Its module may then be missing, so the first version has no optional additions.
- **Order:** an extension works anywhere in `modules`. Def9 runs the migrations of the modules it adds to first.
- **Removing it:** as with any module, its tables stay, and its operations, permissions and pages go.

For the spec:

- Modules no longer always stand alone. That changes [the philosophy](../../../docs/def9/philosophy.md#2-modules-stand-alone), [composition.md](../../../docs/def9/composition.md), [the lexicon](../../../docs/def9/lexicon.md) and [the docs page on modules](../../../apps/docs/content/docs/%28guide%29/modules.mdx).
- Check places in `defineConfig()`, not when an extension is imported. Otherwise the import fails first, and the config never gets to turn the addition off.
- When an app has another copy of a module, `api()` says today that the module is missing. The new message has to tell the two apart.
- If `def9 eject` is built, an app's own copy of a module won't match extensions that import the package. Other modules that call it with `api()` have the same problem.

Only the types and a few small scripts were tried, in throwaway files. [05](05-open-places.md), [06](06-operations.md), [07](07-fields.md), [08](08-admin-pages.md), [11](11-adding.md) and [12](12-versions.md) got notes from this, and [15](15-app-connections.md) is new.

## Sketches

Shape A was chosen, and the answer above has its final form.

The three test cases in three shapes. Nothing here exists yet. `before`, `after`, `onRecord`, `everyModule`, `everyOperation` and `refuse` stand in for whatever [05](05-open-places.md), [06](06-operations.md) and [08](08-admin-pages.md) decide, so compare the shapes and not those names.

In all three, `index.ts` gives each addition a name and a place, and the server and admin files hold its code. [Below](#where-additions-are-named) is the other way to do that.

- **A. One definition.** A module may also say what it adds to others.
- **B. Two definitions.** An extension has a builder and a list in the config of its own.
- **C. Loose additions.** An addition is a value that a module carries, or that the app lists by itself.

### What the app adds

```ts
// A
modules: [
  auth(),
  organizations(),
  billing({ plans }),
  auditLog(),
  planLimits(),
  { ...userProfiles(), adds: { profileCard: false } }, // turns one addition off
  admin(),
],
```

```ts
// B
modules: [auth(), organizations(), billing({ plans }), admin()],
extensions: [
  auditLog(),
  planLimits(),
  { ...userProfiles(), adds: { profileCard: false } },
],
```

```ts
// C
modules: [
  auth(),
  organizations(),
  billing({ plans }),
  auditLog(),
  { ...userProfiles(), extensions: { profileCard: false } },
  admin(),
],
extensions: [planLimits],
```

### Plan limits

It refuses an invite when the plan's members are used up. It owns no table, operation or page.

```ts
// A: index.ts
const planLimits = defineModule({
  id: "plan-limits",
  adds: { memberLimit: before(organizations, "createInvite") },
  server: () => import("./server/handlers.ts"),
})
```

```ts
// B: index.ts
const planLimits = defineExtension(organizations, {
  id: "plan-limits",
  adds: { memberLimit: before("createInvite") },
  server: () => import("./server/handlers.ts"),
})
```

```ts
// C: index.ts, with no module around it
export const planLimits = extend(organizations, {
  memberLimit: before("createInvite", async ({ api, refuse }) => {
    // the same code as below
  }),
})
```

```ts
// A and B: server/handlers.ts
export default defineHandlers(planLimits, {}, {
  adds: {
    memberLimit: async ({ api, refuse }) => {
      const { data: account } = await api(billing).getAccount({})
      const { data: members } = await api(organizations).listMembers({})
      const limit = account.limits.members // null means no limit
      if (limit !== null && members.length >= limit) {
        throw refuse(`Your plan allows ${limit} members.`)
      }
    },
  },
})
```

### User profiles

It keeps a photo and job title for each of auth's users, shows them on the user's admin page and deletes them with the user. Here it owns a table and an operation, `saveProfile`, though [07](07-fields.md) may decide otherwise.

```ts
// A: index.ts
const userProfiles = defineModule({
  id: "user-profiles",
  contract,
  adds: {
    removeWithUser: after(auth, "users.remove"),
    profileCard: onRecord(auth, "users"),
  },
  server: () => import("./server/handlers.ts"),
  admin: () => import("./admin/index.ts"),
  migrations: () => import("./server/migrations.ts"),
})
```

```ts
// B: index.ts
const userProfiles = defineExtension(auth, {
  id: "user-profiles",
  contract,
  adds: {
    removeWithUser: after("users.remove"),
    profileCard: onRecord("users"),
  },
  // server, admin and migrations as in A
})
```

```ts
// C: index.ts
const userProfiles = defineModule({
  id: "user-profiles",
  contract,
  extensions: [
    extend(auth, {
      removeWithUser: after("users.remove"),
      profileCard: onRecord("users"),
    }),
  ],
  // server, admin and migrations as in A
})
```

```ts
// All three: server/handlers.ts
export default defineHandlers(
  userProfiles,
  {
    saveProfile: ({ input, authUser, use }) =>
      use(profiles).save(authUser.id, input),
  },
  { adds: { removeWithUser: ({ input, use }) => use(profiles).remove(input.id) } }
)
```

```ts
// All three: admin/index.ts
const admin = defineAdmin(contract, { adds: { profileCard: ProfileCard } })
export default admin
```

### Audit log

It records every operation in every module. It owns a table, an operation, a permission and a page.

```ts
// A: index.ts
const auditLog = defineModule({
  id: "audit-log",
  contract,
  adds: { record: after(everyOperation) },
  // server, admin and migrations as in user profiles
})
```

```ts
// B: index.ts
const auditLog = defineExtension(everyModule, {
  id: "audit-log",
  contract,
  adds: { record: after(everyOperation) },
  // server, admin and migrations as in user profiles
})
```

```ts
// C: index.ts
const auditLog = defineModule({
  id: "audit-log",
  contract,
  extensions: [extend(everyModule, { record: after(everyOperation) })],
  // server, admin and migrations as in user profiles
})
```

### How they compare

|  | A. One definition | B. Two definitions | C. Loose additions |
| --- | --- | --- | --- |
| **New for authors** | One field on `defineModule()` | A second builder with almost the same fields | `extend()`, and when it needs a module around it |
| **New in the config** | Nothing | A second list | A second list, for additions without a module |
| **Plan limits** | A module without a contract | An extension without a contract | The shortest, but it has no ID, checked options or switch |
| **Audit log, which is both** | One line in `modules` | One line in `extensions`, though it also has its own operations and page | One line in `modules` |
| **A module that later adds to another** | Its author adds a field, and apps change nothing | Every app that uses it moves it to the other list | Its author adds a field, and apps change nothing |
| **Several modules at once** | Each place names its module | One definition for each module | One `extend()` for each module |
| **[Modules stand alone](../../../docs/def9/philosophy.md#2-modules-stand-alone)** | Gets an exception, for a module that says what it adds to | Stays true as written | Gets the same exception as A |
| **In an app that never publishes it** | A folder in `src/modules/` | A folder in `src/extensions/` | A few lines in the config, or a folder in `src/modules/` |

A fourth shape, `auth({ extensions: [userProfiles()] })`, is out because the audit log has no single module to go in.

### Where additions are named

The other way is to name only the module in `index.ts`, and each place next to its code:

```ts
// index.ts
const userProfiles = defineModule({
  id: "user-profiles",
  contract,
  extends: [auth],
  // server, admin and migrations as before
})

// server/handlers.ts
export default defineHandlers(userProfiles, { saveProfile }, {
  adds: {
    removeWithUser: after(auth, "users.remove", ({ input, use }) =>
      use(profiles).remove(input.id)
    ),
  },
})

// admin/index.ts
const admin = defineAdmin(contract, {
  adds: { profileCard: onRecord(auth, "users", ProfileCard) },
})
```

Each name is then written once. But `def9 describe` reads only the config, and nothing on the server runs the admin file, so `describe` would miss `profileCard` and the config couldn't check its name.

### Checked on 23 December 2026

- With shape A typed in a throwaway file, against the real contracts of auth and organizations, TypeScript refuses a target operation that doesn't exist, an addition without code, and a wrong name in the config's switch. The grouped form in C also refuses an unknown operation. The admin file needs a type-only import of `index.ts` for this.
- A module without operations or handlers already starts today. It still has to pass an empty contract.
- Two modules can't serve the same address. Startup refuses it, so an extension can't put operations under auth's address.
- `on()` and `bind()` already stop `defineConfig()` when the module they name isn't installed.
