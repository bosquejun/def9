import { contentId } from "./layout.tsx"

/** The control that has focus, and what was around it. */
type Place = {
  element: HTMLElement
  path: string
  /** Whether it was reached with the keyboard, not a pointer. */
  byKeyboard: boolean
  /** In a list or table, the rows after and before its own. */
  neighbors: Element[]
}

const controls =
  "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)"
/** These hand focus back to what opened them, so they're never a place. */
const overlays =
  "[role=dialog], [role=alertdialog], [role=menu], [role=listbox]"

const controlsIn = (element: Element) => [
  ...element.querySelectorAll<HTMLElement>(controls),
]

/** The same control in the nearest row that's left, such as its Remove. */
function inNextRow({ element, neighbors }: Place, position: number) {
  if (element.isConnected || position < 0) return
  for (const row of neighbors.filter((row) => row.isConnected)) {
    const found = controlsIn(row)
    if (found.length) return found[Math.min(position, found.length - 1)]
  }
}

/** The page's title, which can hold focus although nobody can tab to it. */
function pageTitle() {
  const title = document.querySelector<HTMLElement>(`#${contentId} h1`)
  if (title) title.tabIndex = -1
  return title
}

/**
 * Finds a place for keyboard focus when the control that had it goes away,
 * such as a row that was removed, a bar that closed or a link on the last
 * page. Browsers drop focus then, so the next Tab would start from the top.
 * It covers every module's screens, so none has to do this itself.
 */
export function keepFocus() {
  let place: Place | undefined
  let position = -1
  let earlier: HTMLElement[] = []

  document.addEventListener("focusin", ({ target }) => {
    if (!(target instanceof HTMLElement) || target.closest(overlays)) return
    if (place && place.element !== target)
      earlier = [place.element, ...earlier]
        .filter((element) => element.isConnected && element !== target)
        .slice(0, 8)
    const row = target.closest("li, tr")
    position = row ? controlsIn(row).indexOf(target) : -1
    place = {
      element: target,
      path: window.location.pathname,
      byKeyboard: target.matches(":focus-visible"),
      neighbors: [row?.nextElementSibling, row?.previousElementSibling].filter(
        (row) => row != null
      ),
    }
  })
  // Whoever clicks an empty part of the page has let go of their place.
  document.addEventListener("pointerdown", () => {
    place = undefined
    earlier = []
  })

  function recover() {
    if (!place || place.element.isConnected) return
    if (document.activeElement && document.activeElement !== document.body)
      return
    const content = document.getElementById(contentId)
    const next =
      place.path === window.location.pathname
        ? (inNextRow(place, position) ??
          earlier.find((element) => content?.contains(element)))
        : undefined
    // A page that's still loading has no title yet. The next change retries.
    // The page only moves for someone who is following the focus.
    ;(next ?? pageTitle())?.focus({ preventScroll: !place.byKeyboard })
  }
  let waiting = 0
  new MutationObserver(() => {
    // Lets a new form focus its own first field, or a dialog its button.
    window.clearTimeout(waiting)
    waiting = window.setTimeout(recover)
  }).observe(document.body, { childList: true, subtree: true })
}
