import { ContentSkeleton } from "../shell/messages.tsx"
import { ModuleView } from "../modules/module-view.tsx"
import { useWidgets } from "../modules/widgets.tsx"

/** The first page, made of the widgets that modules put there. */
export function Home() {
  const widgets = useWidgets("home")

  return (
    <div className="grid gap-space-large">
      <h1 className="text-2xl font-semibold tracking-tight">Home</h1>
      {widgets.length ? (
        <div className="grid gap-space-xlarge lg:grid-cols-2">
          {widgets.map(({ id, key, Widget }) => (
            <section key={key} className="min-w-0">
              <ModuleView
                id={id}
                part="section"
                fallback={<ContentSkeleton part="section" />}
              >
                <Widget />
              </ModuleView>
            </section>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nothing here yet. Modules can add widgets to this page.
        </p>
      )}
    </div>
  )
}
