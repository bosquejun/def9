# Client

UI is optional. Every module gets a typed client from its contract, and modules with UI also supply pages, nav and widgets that render inside layouts chosen by app config.

## Two client layers

- **A plain TypeScript client**, fetch-based and framework-free. A Vue app, a mobile app or a CLI can use Def9 modules through it.
- **React hooks** on top of it, using TanStack Query.

```ts
const api = feedback.useApi()
const { data } = api.getTop.useQuery({ limit: 5 })
api.submitVote.useMutation()
```

The same word works on the server: `ctx.api(feedback).getTop({ limit: 5 })`. See [composition.md](composition.md).

- **Results** are always `{ data, meta }`, and failures throw a typed `Def9Error`. Lists add `useInfiniteQuery`, which follows `meta.pagination.nextCursor`. See [http.md](http.md).
- **Query keys** are generated from the module, operation and input.
- **Invalidation:** resources invalidate their own cache, and custom mutations declare `invalidates`.

## Layouts

Layouts are plain components (`DashboardLayout`, `DocsLayout`, or custom ones via `defineLayout`) that take only props and slots and never fetch data.

Which layout a page uses:

- **Global:** a default in `defineConfig`.
- **Module:** an override, also in the config.
- **Page:** a page can opt out.

## Nav, slots and widgets

- **Modules supply navigation data, not chrome.** Each module exports a nav tree, static or from `defineNav`, and every layout knows how to render it.
- **Widgets** are small slices of a module (`defineWidget(module, {...})`) placed in named slots such as `<Slot name="home.widgets" />`. The app config decides which widgets go in which slot.

```ts
defineConfig({
  layout: DashboardLayout,
  modules: [feedback(), changelog(), { module: docs, layout: DocsLayout }],
  slots: { 'home.widgets': [feedback.widgets.latest] },
})
```

## Routing

Module code never touches a router. Pages use `<ModuleLink>` and `useModuleParams()`, so the same module works with any router integration. v0.1 ships a Vite plus TanStack Router integration.

## Headless

With `ui: false` for a module or the app, pages, nav and widgets are left out of the build. The plain client, hooks for other apps and agent tools are unaffected. See [architecture.md](architecture.md#headless-mode).

## Open

- **Page registration:** proposed `definePages(module, [...])`, with the integration building a code-based route tree under `/<module-id>/` and no codegen step.
