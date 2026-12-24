import {
  Block,
  BlockTop,
  BlockWalls,
  Footprint,
  PuzzlePlaceholder,
} from "@def9/ui/components/block"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import { File01Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons"

import { moduleIcons, moduleShapes } from "@/lib/modules"

import styles from "./modules.module.css"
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

const pieces = [
  { id: "admin", at: [0, -38], from: [0, -28] },
  { id: "organizations", at: [76, 0], from: [32, 0] },
  { id: "auth", at: [0, 38], from: [0, 28] },
  { id: "yours", at: [-76, 0], from: [-32, 0] },
] as const

/** Bring the four pieces together, drawing every wall before the tops. */
export function App() {
  return (
    <Figure bottom={50}>
      <Place at={[0, 0]} scale={0.5}>
        {(["walls", "top"] as const).map((part) =>
          pieces.map(({ id, at, from }, index) => (
            <Place key={part + id} at={at}>
              <Slide from={from} after={100 + 260 * index}>
                {id === "yours" ? (
                  <PuzzlePlaceholder tone="highlight" part={part} />
                ) : part === "walls" ? (
                  <BlockWalls shape={moduleShapes[id]} />
                ) : (
                  <BlockTop shape={moduleShapes[id]} icon={moduleIcons[id]} />
                )}
              </Slide>
            </Place>
          ))
        )}
      </Place>
    </Figure>
  )
}

/** The auth module descends down the guides until its base meets the footprint. */
export function Install() {
  return (
    <Figure top={44} bottom={54}>
      <g className={styles.guides}>
        <Place at={[0, 12]}>
          <Footprint shape={moduleShapes.auth} />
        </Place>
        <path
          d="M-76 -10V12M76 -10V12M0 28V50"
          strokeDasharray="3 4"
          className="stroke-sidebar-foreground"
          {...line}
        />
      </g>
      <Place at={[0, -2]}>
        <g className={styles.lower}>
          <Block
            icon={moduleIcons.auth}
            shape={moduleShapes.auth}
            tone="accent"
            depth={14}
          />
        </g>
      </Place>
    </Figure>
  )
}

/** The existing code stays put as the module drops onto the free space. */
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
        <g className={styles.guides}>
          <Footprint transform="translate(0 24)" />
        </g>
        <Slide from={[0, -54]} after={450}>
          <Block tone="accent" />
          <Rim after={900} />
        </Slide>
      </Place>
    </Figure>
  )
}

/** The pencil writes a line on the reader's dashed piece. */
export function OwnModule() {
  return (
    <Figure bottom={62}>
      <PuzzlePlaceholder tone="highlight" />
      <g className="text-blueprint-hover">
        <Flat>
          <path
            d="M-21 5.33H-5.33"
            className={styles.ink}
            pathLength={1}
            stroke="currentColor"
            strokeWidth={2}
          />
          <g className={styles.pencil}>
            <Icon
              icon={PencilEdit02Icon}
              x={-16}
              y={-16}
              width={32}
              height={32}
            />
          </g>
        </Flat>
      </g>
    </Figure>
  )
}

/** The reader's dashed piece slides onto the tab of organizations. */
export function JoinOrganizations() {
  return (
    <Figure top={42} bottom={56}>
      <Place at={[0, -2]} scale={0.58}>
        {(["walls", "top"] as const).map((part) => (
          <g key={part}>
            <Place at={[38, -19]}>
              {part === "walls" ? (
                <BlockWalls shape={moduleShapes.organizations} tone="accent" />
              ) : (
                <BlockTop
                  shape={moduleShapes.organizations}
                  icon={moduleIcons.organizations}
                  tone="accent"
                />
              )}
            </Place>
            <Place at={[-38, 19]}>
              <Slide from={[-32, 16]} after={300}>
                <PuzzlePlaceholder tone="highlight" part={part} />
              </Slide>
            </Place>
          </g>
        ))}
      </Place>
    </Figure>
  )
}

/** The tab and socket meet along the sheet's down-right axis. */
export function LockIn() {
  return (
    <Figure top={42} bottom={56}>
      <Place at={[0, -2]} scale={0.58}>
        {(["walls", "top"] as const).map((part) => (
          <g key={part}>
            <Place at={[-38, -19]}>
              <g className={styles.socket}>
                {part === "walls" ? <BlockWalls /> : <BlockTop />}
              </g>
            </Place>
            <Place at={[38, 19]}>
              <g className={styles.tab}>
                {part === "walls" ? (
                  <BlockWalls tone="accent" />
                ) : (
                  <BlockTop tone="accent" />
                )}
              </g>
            </Place>
          </g>
        ))}
      </Place>
    </Figure>
  )
}

/** The extension comes down in front of a module, stops a call and says why. */
export function Extension() {
  return (
    <Figure top={40} bottom={54}>
      <Place at={[30, -14]} scale={0.6}>
        <Block
          icon={moduleIcons.organizations}
          shape={moduleShapes.organizations}
        />
      </Place>
      <Slide from={[0, -24]} after={200}>
        <Place at={[-7, -11]}>
          <Slab width={52} height={5} depth={30} tone="accent" />
          {/* The side that faces the call, drawn upright. */}
          <g transform="translate(-28.5 -11.75) matrix(1 .5 0 1 0 0)">
            {[32, 20].map((width, index) => (
              <rect
                key={width}
                x={8}
                y={9 + index * 8}
                width={width}
                height={4}
                className={cn("fill-blueprint-foreground", motion.write)}
                style={{ animationDelay: `${1600 + index * 200}ms` }}
              />
            ))}
          </g>
        </Place>
      </Slide>
      <path
        d="M-70 50.5L-27 29"
        fill="none"
        pathLength={1}
        className={cn("stroke-sidebar-foreground", motion.trace)}
        // The same motion as the call, so the line stays right behind it.
        style={{
          animationDelay: "750ms",
          animationDuration: "950ms",
          animationTimingFunction: "var(--settle)",
        }}
        {...line}
      />
      <Slide from={[-43, 21.5]} after={750}>
        <Disc at={[-27, 24]} radius={10} depth={5} />
      </Slide>
    </Figure>
  )
}

/** The contract opens out to show the layers that come from it. */
export function Contract() {
  return (
    <Figure top={56} bottom={66}>
      <Place at={[0, 19]}>
        <g className={styles.base}>
          <Block depth={8} />
        </g>
      </Place>
      <Block depth={8} />
      <Place at={[0, -19]}>
        <g className={styles.contract}>
          <Block icon={File01Icon} tone="accent" depth={8} />
        </g>
      </Place>
    </Figure>
  )
}

/** The copy is edited line by line. The module beside it is swapped whole. */
export function CopyOrModule() {
  return (
    <Figure top={44} bottom={44}>
      <Slab at={[-33, 4]} width={44} height={44} depth={8}>
        {[28, 20, 32, 16, 24].map((width, index) => (
          <Row
            key={width}
            x={-16}
            y={-18 + index * 8}
            width={width}
            after={150 + index * 260}
          />
        ))}
      </Slab>
      <Place at={[45, 0]} scale={0.4}>
        <Slide from={[0, -54]} after={1100}>
          <Block tone="accent" />
          <Rim after={1500} />
        </Slide>
      </Place>
    </Figure>
  )
}

/** A library goes into the reader's code. The modules join up beside it. */
export function LibraryOrModules() {
  return (
    <Figure top={44} bottom={44}>
      <Slab at={[-41, 2]} width={36} height={36} depth={8}>
        <Row x={-13} y={-13} width={26} />
        <Row x={-13} y={-5} width={10} />
        <Row x={-13} y={3} width={6} />
        <Row x={-13} y={11} width={10} />
      </Slab>
      <Slide from={[0, -26]} after={250}>
        <Disc at={[-35, 0]} radius={13} depth={8} />
      </Slide>
      <Place at={[24, 0]} scale={0.34}>
        {(["walls", "top"] as const).map((part) =>
          pieces.map(({ id, at, from }, index) =>
            id === "yours" ? null : (
              <Place key={part + id} at={at}>
                <Slide from={from} after={900 + 260 * index}>
                  {part === "walls" ? (
                    <BlockWalls
                      shape={moduleShapes[id]}
                      tone={id === "auth" ? "accent" : "neutral"}
                    />
                  ) : (
                    <BlockTop
                      shape={moduleShapes[id]}
                      icon={moduleIcons[id]}
                      tone={id === "auth" ? "accent" : "neutral"}
                    />
                  )}
                </Slide>
              </Place>
            )
          )
        )}
      </Place>
    </Figure>
  )
}

/**
 * One app has its database, server and pages made for it. Beside it, the module
 * stands under a dashed sheet: the pages are the reader's to choose.
 */
export function WholeAppOrServer() {
  return (
    <Figure top={52} bottom={46}>
      <Place at={[-39, 0]}>
        <Disc at={[0, 24]} radius={26} depth={8} />
        <Slide from={[0, -10]} after={250}>
          <Slab at={[0, 2]} width={36} height={36} depth={8} />
        </Slide>
        <Slide from={[0, -14]} after={600}>
          <Slab at={[0, -22]} width={36} height={36} depth={4}>
            <Row x={-13} y={-13} width={26} />
            <Row x={-13} y={-4} width={12} />
            <Row x={-13} y={4} width={16} />
          </Slab>
        </Slide>
      </Place>
      <Place at={[39, 8]}>
        <Place at={[0, 0]} scale={0.46}>
          <Block tone="accent" />
        </Place>
        <Slide from={[0, -14]} after={1100}>
          <Place at={[0, -34]}>
            <Flat>
              <rect
                x={-18}
                y={-18}
                width={36}
                height={36}
                strokeDasharray="3 4"
                className="fill-blueprint-muted/30 stroke-sidebar-foreground"
                {...line}
              />
            </Flat>
          </Place>
        </Slide>
      </Place>
    </Figure>
  )
}

/** Empty places fan out behind the one module that's available. */
export function Planned() {
  return (
    <Figure top={44} bottom={50}>
      <Place at={[0, 0]} scale={0.44}>
        {(
          [
            [-100, 0],
            [0, -50],
            [100, 0],
          ] as const
        ).map(([x, y], index) => (
          <Place key={x} at={[x, y]}>
            <Slide from={[-x / 2, (50 - y) / 2]} after={260 + index * 320}>
              <Footprint />
            </Slide>
          </Place>
        ))}
        <Place at={[0, 50]}>
          <Block />
        </Place>
      </Place>
    </Figure>
  )
}
