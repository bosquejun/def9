import { cn } from "@def9/ui/lib/utils"

import motion from "./motion.module.css"
import styles from "./objects.module.css"
import {
  Code,
  Disc,
  Figure,
  line,
  offset,
  Place,
  project,
  Row,
  Slab,
  Slide,
} from "./parts.tsx"

/** Three dots and a bar, as on a window. */
function TitleBar() {
  return (
    <>
      <path d="M-46 -17H46" className="stroke-input-outline" {...line} />
      {[-39, -32, -25].map((x) => (
        <circle
          key={x}
          cx={x}
          cy={-23.5}
          r={2}
          className="fill-sidebar-foreground"
        />
      ))}
    </>
  )
}

/** The CLI, with its command typed at the prompt. */
export function Terminal() {
  return (
    <Figure bottom={48}>
      <Slab width={92} height={60} depth={10}>
        <TitleBar />
        <path
          d="M-37 0L-30 6.5L-37 13"
          fill="none"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-blueprint-hover"
        />
        <Code x={-23} y={12.5} size={18}>
          {Array.from("def9", (letter, index) => (
            <tspan
              key={letter}
              x={-23 + index * 11}
              className={styles.letter}
              style={{ animationDelay: `${260 + index * 220}ms` }}
            >
              {letter}
            </tspan>
          ))}
        </Code>
        <rect
          x={24}
          y={-2}
          width={9}
          height={17}
          className={cn("fill-blueprint-solid", styles.cursor)}
        />
      </Slab>
    </Figure>
  )
}

/** An editor that knows what `api` can do, because the types are there. */
export function Client() {
  return (
    <Figure top={42} bottom={48}>
      <Slab width={92} height={60} depth={10}>
        <TitleBar />
        <Code x={-40} y={2} size={18}>
          api.
        </Code>
      </Slab>
      <Slide from={[0, -10]} after={330}>
        <Slab at={project(24, 12)} width={40} height={34} depth={6}>
          <rect
            x={-20}
            y={-17}
            width={40}
            height={12}
            className={cn("fill-blueprint-solid", styles.selection)}
          />
          <rect
            x={-15}
            y={-13}
            width={22}
            height={4}
            className={cn("fill-blueprint-foreground", styles.first)}
          />
          <rect
            x={-15}
            y={-1}
            width={28}
            height={4}
            className={cn("fill-input-outline", styles.second)}
          />
          <Row x={-15} y={9} width={18} />
        </Slab>
      </Slide>
    </Figure>
  )
}

/** The files of an app, with the reader's module in blue. */
export function Files() {
  const rows = [
    { indent: 0, width: 26 },
    { indent: 1, width: 20 },
    { indent: 2, width: 30, accent: true },
    { indent: 2, width: 22 },
    { indent: 1, width: 28 },
  ]
  return (
    <Figure bottom={44}>
      <Slab width={76} height={76} depth={6}>
        <g fill="none" className="stroke-input-outline">
          {[
            "M-25 -22V-14H-19",
            "M-13 -10V-2H-7",
            "M-13 -2V10H-7",
            "M-25 -14V22H-19",
          ].map((d, index) => (
            <path
              key={d}
              d={d}
              pathLength={1}
              className={motion.trace}
              style={{
                animationDelay: `${220 + index * 280}ms`,
                animationDuration: "350ms",
              }}
              {...line}
            />
          ))}
        </g>
        {rows.map(({ indent, width, accent }, index) => (
          <Row
            key={index}
            x={-29 + indent * 12}
            y={-28 + index * 12}
            width={width}
            accent={accent}
            after={index === 0 ? 0 : 240 + 280 * index}
          />
        ))}
      </Slab>
    </Figure>
  )
}

/** A function: braces around the reader's own logic. */
export function Handler() {
  return (
    <Figure bottom={44}>
      <Slab width={92} height={60} depth={6}>
        <Row x={-38} y={-22} width={34} />
        <Code x={0} y={-15} size={14}>
          {"{"}
        </Code>
        <Row x={-26} y={-9} width={46} accent after={610} />
        <Row x={-26} y={2} width={34} accent after={960} />
        <g className={styles.brace}>
          <Code x={-39} y={22} size={14}>
            {"}"}
          </Code>
        </g>
      </Slab>
    </Figure>
  )
}

/** A database. */
export function Database() {
  return (
    <Figure top={48} bottom={52}>
      <Disc at={[0, 16]} radius={56} depth={16} />
      <Slide from={[0, -14]} after={200}>
        <Disc at={[0, -3]} radius={56} depth={16} />
      </Slide>
      <Slide from={[0, -20]} after={620}>
        <Disc at={[0, -22]} radius={56} depth={16} tone="accent" />
        <path
          d="M-56 -14A56 28 0 0 0 56 -14"
          className={styles.record}
          pathLength={1}
          fill="none"
          {...line}
        />
      </Slide>
    </Figure>
  )
}

/** Who may do what: a row for each role, with one role in blue. */
export function Access() {
  const allowed = [
    [true, true, true],
    [true, true, false],
    [true, false, false],
  ]
  return (
    <Figure bottom={44}>
      <Slab width={76} height={76} depth={6}>
        {allowed.map((row, y) =>
          row.map((yes, x) => (
            <g
              key={`${x}${y}`}
              transform={`translate(${(x - 1) * 22} ${(y - 1) * 22})`}
            >
              <rect
                x={-8}
                y={-8}
                width={16}
                height={16}
                className={
                  yes && y === 1
                    ? "fill-blueprint-solid stroke-blueprint-hover"
                    : "fill-surface-inset stroke-input-outline"
                }
                {...line}
              />
              {yes ? (
                <path
                  d="M-4 0L-1 3.5L4.5 -3.5"
                  fill="none"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={1}
                  className={cn(
                    motion.trace,
                    y === 1
                      ? "stroke-blueprint-foreground"
                      : "stroke-foreground"
                  )}
                  style={{
                    animationDelay: `${200 + 510 * y + 165 * x}ms`,
                    animationDuration: "400ms",
                  }}
                />
              ) : null}
            </g>
          ))
        )}
      </Slab>
    </Figure>
  )
}

/** Jobs waiting in line. The one in front runs when its time comes. */
export function Queue() {
  return (
    <Figure top={42} bottom={50}>
      <Slide from={project(-20, 0)} after={570}>
        <Slab at={project(-35, 0)} width={24} height={48} depth={10} />
      </Slide>
      <Slide from={project(-20, 0)} after={200}>
        <Slab at={project(-3, 0)} width={24} height={48} depth={10} />
      </Slide>
      <Slab at={project(36, 0)} width={38} height={48} depth={10} tone="accent">
        <g
          fill="none"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-blueprint-foreground"
        >
          <circle r={12} />
          <path d="M0 0L5 3" />
          <path d="M0 -7V0" className={styles.hand} />
        </g>
      </Slab>
    </Figure>
  )
}

/** The one machine an app runs on, with its light on. */
export function Server() {
  return (
    <Figure top={50} bottom={62}>
      <Place at={[0, -12]}>
        <Slab width={76} height={76} depth={46} />
        {/* The front, drawn upright. */}
        <g transform="translate(-76 0) matrix(1 .5 0 1 0 0)">
          <g className="stroke-input-outline" {...line}>
            <path d="M0 15.3H76M0 30.6H76" fill="none" {...line} />
          </g>
          {[7.6, 23, 38.3].map((y, index) => (
            <g key={y}>
              <Row x={8} y={y - 2} width={34} after={180 + (2 - index) * 390} />
              <circle
                cx={66}
                cy={y}
                r={3}
                className={cn(
                  index ? "fill-input-outline" : "fill-blueprint-hover",
                  styles.light
                )}
                style={{ animationDelay: `${440 + (2 - index) * 390}ms` }}
              />
            </g>
          ))}
        </g>
      </Place>
    </Figure>
  )
}

/** Settings: a slider for each, one of them changed. */
export function Settings() {
  const sliders = [
    { y: -20, x: 14, start: -15, after: 180 },
    { y: 0, x: -16, start: 20, after: 790, accent: true },
    { y: 20, x: 22, start: -4, after: 410 },
  ]
  return (
    <Figure bottom={46}>
      <Slab width={92} height={60} depth={8}>
        {sliders.map(({ y }) => (
          <rect
            key={y}
            x={-36}
            y={y - 2}
            width={72}
            height={4}
            className="fill-input-outline"
          />
        ))}
      </Slab>
      {sliders.map(({ x, y, accent, start, after }) => {
        const [left, top] = project(x, y)
        return (
          <g
            key={y}
            className={styles.knob}
            style={offset(project(start - x, 0), after)}
          >
            <Disc
              at={[left, top - 7]}
              radius={10}
              depth={7}
              tone={accent ? "accent" : "neutral"}
            />
          </g>
        )
      })}
    </Figure>
  )
}

/** A request, and the response that comes back. */
export function Exchange() {
  return (
    <Figure top={48} bottom={52}>
      <Slide from={project(-26, 0)} after={180}>
        <Slab at={project(-6, -21)} width={82} height={36} depth={8}>
          <Code x={-20} y={8} size={22}>
            GET
          </Code>
        </Slab>
      </Slide>
      <Slide from={project(26, 0)} after={870}>
        <Slab
          at={project(6, 21)}
          width={82}
          height={36}
          depth={8}
          tone="accent"
        >
          <g className="[&_text]:fill-blueprint-foreground">
            <Code x={-20} y={8} size={22}>
              200
            </Code>
          </g>
        </Slab>
      </Slide>
    </Figure>
  )
}
