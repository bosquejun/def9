import {
  ModuleAreaContext,
  ModuleIdContext,
  type Load,
  type ModuleArea,
} from "@def9/admin-kit/host"
import { Button } from "@def9/ui/components/button"
import { Loader } from "@def9/ui/components/loader"
import { QueryErrorResetBoundary } from "@tanstack/react-query"
import {
  Component,
  lazy,
  Suspense,
  type ComponentType,
  type ReactNode,
} from "react"

import { ErrorMessage } from "../shell/messages.tsx"

/** An inline part, such as a top bar widget, hides itself when it fails. */
type Part = "page" | "section" | "inline"
type BoundaryProps = { part: Part; onReset: () => void; children: ReactNode }

/** Keeps a failure in one module's screen from taking down the others. */
class ErrorBoundary extends Component<BoundaryProps, { error?: unknown }> {
  state: { error?: unknown } = {}

  static getDerivedStateFromError(error: unknown) {
    return { error }
  }

  componentDidCatch(error: unknown) {
    if (this.props.part === "inline") console.error(error)
  }

  render() {
    const { error } = this.state
    if (error === undefined) return this.props.children
    if (this.props.part === "inline") return null
    return (
      <ErrorMessage error={error} part={this.props.part}>
        <Button
          variant="outline"
          size="lg"
          onClick={() => {
            this.props.onReset()
            this.setState({ error: undefined })
          }}
        >
          Try again
        </Button>
      </ErrorMessage>
    )
  }
}

/** Renders part of a module, so that its hooks know which module it is. */
export function ModuleView({
  id,
  area = "pages",
  part = "page",
  fallback = <Loader />,
  children,
}: {
  id: string
  /** Whether it's one of the module's own pages or its settings. */
  area?: ModuleArea
  /** A section has a smaller heading when it fails, and an inline part none. */
  part?: Part
  /** Shows until it's ready. With false, what's around it waits for it too. */
  fallback?: ReactNode
  children: ReactNode
}) {
  return (
    <ModuleIdContext value={id}>
      <ModuleAreaContext value={area}>
        <QueryErrorResetBoundary>
          {({ reset }) => (
            <ErrorBoundary part={part} onReset={reset}>
              {fallback === false ? (
                children
              ) : (
                <Suspense fallback={fallback}>{children}</Suspense>
              )}
            </ErrorBoundary>
          )}
        </QueryErrorResetBoundary>
      </ModuleAreaContext>
    </ModuleIdContext>
  )
}

const loaded = new Map<unknown, ComponentType<never>>()

/** Turns a loader into a component once, because each lazy() is a new one. */
export function loadedComponent<Props>(load: Load<Props>) {
  let component = loaded.get(load) as ComponentType<Props> | undefined
  if (!component) {
    component = lazy(load) as unknown as ComponentType<Props>
    loaded.set(load, component as ComponentType<never>)
  }
  return component
}
