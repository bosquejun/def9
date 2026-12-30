import { Block } from "@def9/ui/components/block"

import { moduleIcons, moduleShapes } from "@/lib/modules"

import motion from "./motion.module.css"
import { Disc, Figure, line, Place, Row, Slab, Slide } from "./parts.tsx"

function AuthBlock() {
  return (
    <Block icon={moduleIcons.auth} shape={moduleShapes.auth} tone="accent" />
  )
}

/** One pass from elsewhere, with the person on it, goes in with each request. */
export function TokenSignIn() {
  return (
    <Figure top={50} bottom={56}>
      <path
        d="M0 30L0 -6"
        pathLength={1}
        fill="none"
        className={`stroke-blueprint-hover ${motion.trace}`}
        style={{ animationDelay: "760ms" }}
        {...line}
      />
      <Place at={[0, -22]} scale={0.66}>
        <AuthBlock />
      </Place>
      <Slide from={[0, 18]} after={160}>
        <Slab at={[0, 28]} width={54} height={30} depth={5}>
          <circle cx={-16} cy={0} r={6} className="fill-blueprint-solid" />
          <Row x={-5} y={-8} width={24} after={480} />
          <Row x={-5} y={0} width={16} after={580} />
          <Row x={-5} y={8} width={20} accent after={700} />
        </Slab>
      </Slide>
    </Figure>
  )
}

/** Any of several services can stand behind the same block. */
export function OtherServices() {
  const services = [
    [-46, 14],
    [0, 36],
    [46, 14],
  ] as const
  return (
    <Figure top={50} bottom={50}>
      <g fill="none" className="stroke-blueprint-hover">
        {services.map(([x, y], index) => (
          <path
            key={x}
            d={`M${x} ${y}L0 -8`}
            pathLength={1}
            className={motion.trace}
            style={{ animationDelay: `${800 + index * 220}ms` }}
            {...line}
          />
        ))}
      </g>
      <Place at={[0, -22]} scale={0.62}>
        <AuthBlock />
      </Place>
      {services.map((at, index) => (
        <Slide key={at[0]} from={[0, 14]} after={120 + index * 220}>
          <Disc
            at={at}
            radius={15}
            depth={6}
            tone={index === 1 ? "accent" : "neutral"}
          />
        </Slide>
      ))}
    </Figure>
  )
}
