import { BLOCK } from "@def9/ui/components/block"
import { useId } from "react"

const reach = 1400

/**
 * Construction lines along the edges of footprints, running off the sheet. An
 * offset is an edge's distance from the center of the floor. `fade` is where
 * the lines start to show, so they stay clear of text on the left.
 */
export function Guides({
  offsets,
  fade: [from, to] = [-260, -120],
}: {
  offsets: number[]
  fade?: [number, number]
}) {
  const id = useId()
  return (
    <g fill="none" strokeWidth={1} strokeDasharray="3 5" opacity={0.42}>
      <defs>
        <linearGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          className="text-sidebar-foreground"
          x1={from}
          x2={to}
        >
          <stop stopColor="currentColor" stopOpacity={0} />
          <stop offset={1} stopColor="currentColor" />
        </linearGradient>
      </defs>
      {offsets.flatMap((offset, index) =>
        [1, -1].map((slope) => (
          <path
            key={`${index} ${slope}`}
            className="guide"
            style={{ transform: `translateY(${BLOCK.depth + offset}px)` }}
            stroke={`url(#${id})`}
            vectorEffect="non-scaling-stroke"
            d={`M${-reach} ${(-slope * reach) / 2}L${reach} ${(slope * reach) / 2}`}
          />
        ))
      )}
    </g>
  )
}
