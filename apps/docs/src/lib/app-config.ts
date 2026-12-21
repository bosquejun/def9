/** What `def9 create` puts in every new app, newest import first. */
const starter = [
  { binding: "auth", from: "@def9/auth" },
  { binding: "{ fastify }", from: "@def9/fastify" },
  { binding: "{ sqlite }", from: "@def9/sqlite" },
  { binding: "{ defineConfig }", from: "def9" },
]

/** The imports of an app's config after `def9 add` ran for each module. */
export function configImports(added: readonly string[]) {
  return [
    ...added.map((id) => ({ binding: id, from: `@def9/${id}` })).reverse(),
    ...starter,
  ]
}

/** The whole file, which a test compares with what the CLI writes. */
export function configText(added: readonly string[]) {
  const imports = configImports(added).map(
    ({ binding, from }) => `import ${binding} from "${from}"`
  )
  const modules = ["auth", ...added].map((id) => `${id}()`).join(", ")
  return `${imports.join("\n")}

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  modules: [${modules}],
})
`
}
