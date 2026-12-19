import { Icon, type IconData } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@def9/ui/components/tabs"
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"

export type PageTab = {
  /** Names the tab; also its value in `value` and `onValueChange`. */
  value: string
  label: string
  /** A short count beside the label, such as how many people a tab lists. */
  meta?: ReactNode
  icon?: IconData
  content: ReactNode
}

/** Below this width the tabs run across the top instead of down the left. */
const sideBySide = 640

/**
 * Tabs down the left of a page, with the open tab's content at the right.
 * Put it in an `AdminPage`. Leave `value` out and the tabs keep their own
 * state; pass it with `onValueChange` to keep the open tab in the URL. Pass
 * `orientation="horizontal"` to keep the tabs across the top: next to an
 * `aside`, or when a record has a few tabs whose content needs the width.
 * Pass `width="narrow"` to keep the content to the reading width of a narrow
 * `AdminPage`, so a list's labels stay close to what sits at its right.
 */
export function PageTabs({
  label,
  tabs,
  value,
  defaultValue = tabs[0]?.value,
  onValueChange,
  orientation = "auto",
  width = "full",
}: {
  /** What the tabs are, for screen readers, such as "Feedback settings". */
  label: string
  tabs: PageTab[]
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  /** Down the left when there's room (auto), or always across the top. */
  orientation?: "auto" | "horizontal"
  /** How wide the open tab's content may grow. The tabs keep the full width. */
  width?: "full" | "narrow"
}) {
  const root = useRef<HTMLDivElement>(null)
  const wide = useWiderThan(root, sideBySide)
  const vertical = orientation === "auto" && wide

  return (
    <Tabs
      ref={root}
      orientation={vertical ? "vertical" : "horizontal"}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => onValueChange?.(String(next))}
      className="grid items-start gap-space-large data-vertical:grid-cols-[12rem_minmax(0,1fr)] data-vertical:gap-space-xlarge"
    >
      <TabsList
        variant="line"
        aria-label={label}
        className="relative w-full items-stretch justify-start gap-0 p-0 group-data-horizontal/tabs:h-auto group-data-horizontal/tabs:overflow-x-auto group-data-horizontal/tabs:border-b group-data-vertical/tabs:border-r"
      >
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="h-8 flex-none justify-start gap-space-small rounded-sm px-space-small text-[0.8125rem] text-sidebar-foreground transition-colors duration-100 group-data-vertical/tabs:py-0 group-data-vertical/tabs:pl-0 after:bg-blueprint group-data-horizontal/tabs:after:-bottom-px group-data-vertical/tabs:after:-right-px hover:text-foreground focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:text-sidebar-foreground data-active:text-foreground [&_svg]:size-4 data-active:[&_svg]:text-blueprint-hover"
          >
            {tab.icon ? <Icon icon={tab.icon} /> : null}
            {tab.label}
            {tab.meta !== undefined ? (
              <span className="text-muted-foreground tabular-nums">
                {tab.meta}
              </span>
            ) : null}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent
          key={tab.value}
          value={tab.value}
          className={cn(
            "grid min-w-0 gap-space-large text-sm",
            width === "narrow" && "mx-auto w-full max-w-3xl"
          )}
        >
          {tab.content}
        </TabsContent>
      ))}
    </Tabs>
  )
}

/** Whether the element is at least `width` pixels wide, kept up to date. */
function useWiderThan(element: RefObject<HTMLElement | null>, width: number) {
  const [wide, setWide] = useState(true)
  useEffect(() => {
    const node = element.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWide(entry.contentRect.width >= width)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [element, width])
  return wide
}
