import { EmptyState } from "@def9/ui/components/empty-state"
import { Home01Icon } from "@hugeicons/core-free-icons"

import { ModuleView } from "../modules/module-view.tsx"
import { useWidgets } from "../modules/widgets.tsx"

/** The first page, made of the widgets that modules put there. */
export function Home() {
  const widgets = useWidgets("home")

  return (
    // As wide as an `AdminPage`.
    <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col gap-space-large">
      <h1 className="text-2xl font-semibold tracking-tight">Home</h1>
      {widgets.length ? (
        <div className="grid gap-space-xlarge lg:grid-cols-2">
          {widgets.map(({ id, key, Widget }) => (
            <section key={key} className="min-w-0">
              <ModuleView id={id} part="section">
                <Widget />
              </ModuleView>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState
          layout="page"
          icon={Home01Icon}
          heading={<h2>Nothing here yet</h2>}
        >
          Modules can add widgets to this page.
        </EmptyState>
      )}
    </div>
  )
}
