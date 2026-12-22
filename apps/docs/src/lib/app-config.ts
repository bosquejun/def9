/** What `def9 create` puts in every new app, newest import first. */
const starter = [
  { binding: "auth", from: "@def9/auth" },
  { binding: "{ defineConfig }", from: "@def9/core" },
  { binding: "{ fastify }", from: "@def9/fastify" },
  { binding: "{ sqlite }", from: "@def9/sqlite" },
]

/** Where `def9 create` puts the config. */
export const configFile = "src/def9.config.ts"

/** The imports of an app's config after `def9 add` ran for each module. */
function configImports(added: readonly string[]) {
  return [
    ...added.map((id) => ({ binding: id, from: `@def9/${id}` })).reverse(),
    ...starter,
  ]
}

const importLine = ({ binding, from }: { binding: string; from: string }) =>
  `import ${binding} from "${from}"`

const modulesLine = (added: readonly string[]) =>
  `modules: [${["auth", ...added].map((id) => `${id}()`).join(", ")}],`

/** The whole file, which a test compares with what the CLI writes. */
export function configText(added: readonly string[]) {
  return `${configImports(added).map(importLine).join("\n")}

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  ${modulesLine(added)}
})
`
}

/**
 * What the last `def9 add` changed in the file. Before any, the lines that
 * `def9 create` writes for auth.
 */
export function configChange(added: readonly string[]) {
  const [newest] = configImports(added)
  return [
    ...(newest ? [{ sign: "+", line: importLine(newest) }] : []),
    ...(added.length
      ? [{ sign: "-", line: modulesLine(added.slice(0, -1)) }]
      : []),
    { sign: "+", line: modulesLine(added) },
  ]
}
