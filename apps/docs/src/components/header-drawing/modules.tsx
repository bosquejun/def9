import {
  Block,
  BlockTop,
  BlockWalls,
  Footprint,
  PuzzlePlaceholder,
} from "@def9/ui/components/block"
import { Icon } from "@def9/ui/components/icon"
import { File01Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons"

import { moduleIcons, moduleShapes, type ModuleId } from "@/lib/modules"

import { Figure, Flat, line, Place, Row, Slab } from "./parts.tsx"

/** A module's own block. */
export function ModuleBlock({ id }: { id: ModuleId }) {
  return (
    <Figure bottom={62}>
      <Block icon={moduleIcons[id]} shape={moduleShapes[id]} tone="accent" />
    </Figure>
  )
}

const installed = [
  { id: "admin", at: [0, -38] },
  { id: "organizations", at: [76, 0] },
  { id: "auth", at: [0, 38] },
] as const

/** Three installed modules and one of the reader's own, closed into one app. */
export function App() {
  return (
    <Figure bottom={50}>
      <Place at={[0, 0]} scale={0.5}>
        {installed.slice(0, 1).map(({ id, at }) => (
          <Place key={id} at={at}>
            <BlockWalls shape={moduleShapes[id]} />
          </Place>
        ))}
        <Place at={[-76, 0]}>
          <PuzzlePlaceholder tone="highlight" part="walls" />
        </Place>
        {installed.slice(1).map(({ id, at }) => (
          <Place key={id} at={at}>
            <BlockWalls shape={moduleShapes[id]} />
          </Place>
        ))}
        <Place at={[-76, 0]}>
          <PuzzlePlaceholder tone="highlight" part="top" />
        </Place>
        {installed.map(({ id, at }) => (
          <Place key={id} at={at}>
            <BlockTop shape={moduleShapes[id]} icon={moduleIcons[id]} />
          </Place>
        ))}
      </Place>
    </Figure>
  )
}

/** The auth module, which a new app starts with, coming down onto its place. */
export function Install() {
  return (
    <Figure top={52} bottom={62}>
      <Place at={[0, 22]}>
        <Footprint shape={moduleShapes.auth} />
      </Place>
      <path
        d="M-76 0V22M76 0V22M0 38V60"
        strokeDasharray="3 4"
        className="stroke-sidebar-foreground"
        {...line}
      />
      <Place at={[0, -14]}>
        <Block
          icon={moduleIcons.auth}
          shape={moduleShapes.auth}
          tone="accent"
          depth={14}
        />
      </Place>
    </Figure>
  )
}

/** Code that's already there, with a block set down on it. */
export function ExistingProject() {
  return (
    <Figure top={46} bottom={48}>
      <Slab width={92} height={60} depth={10}>
        <Row x={-38} y={-22} width={30} />
        <Row x={-32} y={-12} width={22} />
        <Row x={-32} y={-2} width={26} />
        <Row x={-32} y={8} width={16} />
        <Row x={-38} y={18} width={24} />
      </Slab>
      <Place at={[22, -2]} scale={0.45}>
        <Block tone="accent" />
      </Place>
    </Figure>
  )
}

/** The dashed piece for a module the reader writes. */
export function OwnModule() {
  return (
    <Figure bottom={62}>
      <PuzzlePlaceholder tone="highlight" />
      <g className="text-blueprint-hover">
        <Flat>
          <Icon
            icon={PencilEdit02Icon}
            x={-16}
            y={-16}
            width={32}
            height={32}
          />
        </Flat>
      </g>
    </Figure>
  )
}

/** A module about to lock into the one beside it. */
export function LockIn() {
  return (
    <Figure top={42} bottom={56}>
      <Place at={[-28, -16]} scale={0.58}>
        <BlockWalls />
        <Place at={[98, 49]}>
          <BlockWalls tone="accent" />
        </Place>
        <BlockTop />
        <Place at={[98, 49]}>
          <BlockTop tone="accent" />
        </Place>
      </Place>
    </Figure>
  )
}

/** The contract, on top of the layers that come from it. */
export function Contract() {
  return (
    <Figure top={56} bottom={66}>
      {[19, 0].map((y) => (
        <Place key={y} at={[0, y]}>
          <Block depth={8} />
        </Place>
      ))}
      <Place at={[0, -19]}>
        <Block icon={File01Icon} tone="accent" depth={8} />
      </Place>
    </Figure>
  )
}

/** One module that works, and room for the ones that don't exist yet. */
export function Planned() {
  return (
    <Figure top={44} bottom={50}>
      <Place at={[0, 0]} scale={0.44}>
        {(
          [
            [0, -50],
            [-100, 0],
            [100, 0],
          ] as const
        ).map((at) => (
          <Place key={at.join()} at={at}>
            <Footprint />
          </Place>
        ))}
        <Place at={[0, 50]}>
          <Block />
        </Place>
      </Place>
    </Figure>
  )
}
