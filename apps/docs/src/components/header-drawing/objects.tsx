import {
  Code,
  Disc,
  Figure,
  line,
  Place,
  project,
  Row,
  Slab,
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
          def9
        </Code>
        <rect
          x={24}
          y={-2}
          width={9}
          height={17}
          className="fill-blueprint-solid"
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
      <Slab at={project(24, 12)} width={40} height={34} depth={6}>
        <rect
          x={-20}
          y={-17}
          width={40}
          height={12}
          className="fill-blueprint-solid"
        />
        <rect
          x={-15}
          y={-13}
          width={22}
          height={4}
          className="fill-blueprint-foreground"
        />
        <Row x={-15} y={-1} width={28} />
        <Row x={-15} y={9} width={18} />
      </Slab>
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
        <path
          d="M-25 -22V22H-19M-25 -14H-19M-13 -10V10H-7M-13 -2H-7"
          fill="none"
          className="stroke-input-outline"
          {...line}
        />
        {rows.map(({ indent, width, accent }, index) => (
          <Row
            key={index}
            x={-29 + indent * 12}
            y={-28 + index * 12}
            width={width}
            accent={accent}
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
        <Row x={-26} y={-9} width={46} accent />
        <Row x={-26} y={2} width={34} accent />
        <Code x={-39} y={22} size={14}>
          {"}"}
        </Code>
      </Slab>
    </Figure>
  )
}

/** A database. */
export function Database() {
  return (
    <Figure top={48} bottom={52}>
      <Disc at={[0, 16]} radius={56} depth={16} />
      <Disc at={[0, -3]} radius={56} depth={16} />
      <Disc at={[0, -22]} radius={56} depth={16} tone="accent" />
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
                  className={
                    y === 1
                      ? "stroke-blueprint-foreground"
                      : "stroke-foreground"
                  }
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
      <Slab at={project(-35, 0)} width={24} height={48} depth={10} />
      <Slab at={project(-3, 0)} width={24} height={48} depth={10} />
      <Slab at={project(36, 0)} width={38} height={48} depth={10} tone="accent">
        <g
          fill="none"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-blueprint-foreground"
        >
          <circle r={12} />
          <path d="M0 -7V0L5 3" />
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
              <rect
                x={8}
                y={y - 2}
                width={34}
                height={4}
                className="fill-input-outline"
              />
              <circle
                cx={66}
                cy={y}
                r={3}
                className={
                  index ? "fill-input-outline" : "fill-blueprint-hover"
                }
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
    { y: -20, x: 14 },
    { y: 0, x: -16, accent: true },
    { y: 20, x: 22 },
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
      {sliders.map(({ x, y, accent }) => {
        const [left, top] = project(x, y)
        return (
          <Disc
            key={y}
            at={[left, top - 7]}
            radius={10}
            depth={7}
            tone={accent ? "accent" : "neutral"}
          />
        )
      })}
    </Figure>
  )
}

/** A request, and the response that comes back. */
export function Exchange() {
  return (
    <Figure top={48} bottom={52}>
      <Slab at={project(-6, -21)} width={82} height={36} depth={8}>
        <Code x={-20} y={8} size={22}>
          GET
        </Code>
      </Slab>
      <Slab at={project(6, 21)} width={82} height={36} depth={8} tone="accent">
        <g className="[&_text]:fill-blueprint-foreground">
          <Code x={-20} y={8} size={22}>
            200
          </Code>
        </g>
      </Slab>
    </Figure>
  )
}
