import { Block, PuzzlePlaceholder } from "@def9/ui/components/block"
import { Icon } from "@def9/ui/components/icon"
import { UserIcon } from "@hugeicons/core-free-icons"

import { moduleIcons, moduleShapes, type ModuleId } from "@/lib/modules"

import styles from "./module-pages.module.css"
import motion from "./motion.module.css"
import {
  Disc,
  Figure,
  Flat,
  line,
  Place,
  Rim,
  Row,
  Slab,
  Slide,
} from "./parts.tsx"

function ModuleBlock({ id }: { id: ModuleId }) {
  return <Block icon={moduleIcons[id]} shape={moduleShapes[id]} tone="accent" />
}

/** The shield closes and the key turns inside it. */
export function Auth() {
  return (
    <Figure bottom={62}>
      <g className={styles.shield}>
        <ModuleBlock id="auth" />
        <Rim shape={moduleShapes.auth} after={100} />
      </g>
    </Figure>
  )
}

/** The frame, toolbar, and sidebar of the admin layout. */
export function Admin() {
  return (
    <Figure bottom={62}>
      <g className={styles.layout}>
        <ModuleBlock id="admin" />
      </g>
    </Figure>
  )
}

/** The module's screen opens in front, with navigation on the left. */
export function Screens() {
  return (
    <Figure top={54} bottom={48}>
      <Place at={[0, -20]} scale={0.86}>
        <ModuleBlock id="admin" />
      </Place>
      <Slide from={[0, 18]} after={200}>
        <Slab at={[0, 19]} width={62} height={36} depth={5}>
          <path d="M-14 -18V18" className="stroke-input-outline" {...line} />
          <Row x={-26} y={-12} width={8} accent after={550} />
          <Row x={-26} y={-3} width={8} after={620} />
          <Row x={-8} y={-12} width={32} after={820} />
          <Row x={-8} y={-2} width={26} after={970} />
          <Row x={-8} y={8} width={18} after={1120} />
        </Slab>
      </Slide>
    </Figure>
  )
}

/** The reader's dashed piece gets a screen, with a switch at each record. */
export function AdminPanel() {
  return (
    <Figure top={54} bottom={52}>
      <Place at={[0, 12]} scale={0.8}>
        <PuzzlePlaceholder tone="highlight" />
      </Place>
      <Slide from={[0, 18]} after={200}>
        <Slab at={[0, -18]} width={58} height={44} depth={5}>
          {[-14, -2, 10].map((y, index) => (
            <g key={y}>
              <Row x={-23} y={y} width={26} after={620 + index * 150} />
              <rect
                x={12}
                y={y - 1}
                width={12}
                height={6}
                rx={3}
                className={
                  index ? "fill-input-outline" : "fill-blueprint-solid"
                }
              />
              <circle
                cx={index ? 15 : 21}
                cy={y + 2}
                r={2}
                className="fill-blueprint-foreground"
              />
            </g>
          ))}
        </Slab>
      </Slide>
    </Figure>
  )
}

/** The two wings of the building rise, then the windows light up. */
export function Organizations() {
  return (
    <Figure bottom={62}>
      <g className={styles.building}>
        <ModuleBlock id="organizations" />
      </g>
    </Figure>
  )
}

/** Two existing members, then one more joins the organization. */
export function Members() {
  const members = [
    [-56, 23],
    [56, 23],
    [0, 48],
  ] as const
  return (
    <Figure top={44} bottom={62}>
      <g fill="none" className="stroke-input-outline">
        {members.map(([x, y], i) => (
          <path
            key={x}
            d={`M0 -5L${x} ${y}`}
            pathLength={1}
            className={motion.trace}
            style={{ animationDelay: `${i * 410}ms` }}
            {...line}
          />
        ))}
      </g>
      <Place at={[0, -20]} scale={0.6}>
        <ModuleBlock id="organizations" />
      </Place>
      {members.map((at, i) => (
        <Place key={at[0]} at={at}>
          <Slide from={[0, -10]} after={340 + i * 410}>
            <Disc at={[0, 0]} radius={15} depth={5} />
            <Flat>
              <Icon
                icon={UserIcon}
                x={-8}
                y={-8}
                width={16}
                height={16}
                className={at[0] ? "text-foreground" : "text-blueprint-hover"}
              />
            </Flat>
          </Slide>
        </Place>
      ))}
    </Figure>
  )
}

/** Each tenant keeps its own records. The two stacks pull apart in sync. */
export function Tenants() {
  return (
    <Figure top={48} bottom={50}>
      <Place at={[0, -22]} scale={0.64}>
        <ModuleBlock id="organizations" />
      </Place>
      {[-1, 1].map((side) => (
        <Place key={side} at={[side * 36, 13]}>
          <g className={side < 0 ? styles.left : styles.right}>
            {[20, 10, 0].map((y) => (
              <Disc key={y} at={[0, y]} radius={25} depth={8} />
            ))}
          </g>
        </Place>
      ))}
    </Figure>
  )
}

/** Existing tables slide under the first organization. */
export function Adopt() {
  return (
    <Figure top={50} bottom={60}>
      {[22, 11, 0].map((y, index) => (
        <Slide key={y} from={[-26, -13]} after={100 + index * 280}>
          <Slab at={[0, y]} width={60} height={60} depth={7} />
        </Slide>
      ))}
      <Place at={[0, -18]} scale={0.75}>
        <g className={styles.adopt}>
          <ModuleBlock id="organizations" />
        </g>
      </Place>
    </Figure>
  )
}
