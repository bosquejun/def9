// Broken versions of the module in solution/. Each has one mistake that a
// person or an agent could make, the checks that must fail because of it, and
// what one of them must say. Every other check must still pass.
const contract = "src/modules/bookmarks/contract.ts"
const handlers = "src/modules/bookmarks/server/handlers.ts"
const migrations = "src/modules/bookmarks/server/migrations.ts"
const models = "src/modules/bookmarks/server/models.ts"
const policies = "src/modules/bookmarks/server/policies.ts"
const services = "src/modules/bookmarks/server/services.ts"
const config = "src/def9.config.ts"

const everyCall = [
  "pagination",
  "save",
  "sign-in",
  "ownership",
  "validation",
  "uniqueness",
  "permission",
  "restart",
]

/** Replaces the resource's create with one that a service writes by hand. */
const ownCreate = (
  body,
  input = "Bookmark.pick({ url: true, title: true })"
) => [
  [contract, `"get", "create", "remove"`, `"get", "remove"`],
  [contract, `      ownedBy: "ownerId",\n`, ""],
  [contract, "  query,\n", "  mutation,\n  query,\n"],
  [
    contract,
    "    listAll: query({",
    `    add: mutation({
      path: "/",
      input: ${input},
      output: Bookmark,
      errors: ["TAKEN"],
    }),
    listAll: query({`,
  ],
  [
    contract,
    "  permissions,\n  operations: {",
    `  permissions,
  errors: { TAKEN: error({ kind: "conflict", message: "Already saved" }) },
  operations: {`,
  ],
  [contract, "  definePermissions,\n", "  definePermissions,\n  error,\n"],
  [
    handlers,
    "  listAll:",
    `  add: ({ input, authUser, use }) =>
    use(bookmarksService).add(input, authUser.id),
  listAll:`,
  ],
  [services, "setup: ({ model }) => {", "setup: ({ model, appError }) => {"],
  [
    services,
    "    return {\n",
    `    type Input = z.output<typeof contract.operations.add.input>
    return {
      async add(input: Input, ownerId: string) {
        ${body}
      },
`,
  ],
]

export const mistakes = [
  {
    name: "An operation has no handler",
    edits: [
      [
        handlers,
        "  listAll: ({ input, use }) => use(bookmarksService).listAll(input),\n",
        "",
      ],
      [handlers, `import { bookmarksService } from "./services.ts"\n`, ""],
    ],
    fails: ["check", "start"],
    says: ["check", /listAll/],
  },
  {
    name: "The module isn't in the config",
    edits: [[config, "auth(), bookmarks()", "auth()"]],
    fails: everyCall,
    says: ["save", /answered 404 instead of 201/],
  },
  {
    name: "The table has no migration",
    edits: [[migrations, /"0001_init": \{[^]*?\n  \},\n/, ""]],
    fails: everyCall,
    says: ["save", /answered 500 instead of 201/],
  },
  {
    name: "No sign-in needed for the moderators' list",
    edits: [
      [contract, "auth: permissions.bookmarks.readAll", `auth: "public"`],
    ],
    fails: ["sign-in", "permission"],
    says: ["sign-in", /GET \/bookmarks\/all answered 200 instead of 401/],
  },
  {
    name: "Everyone shares the bookmarks",
    edits: [
      [policies, "({ authUser }) => ({ ownerId: authUser.id })", "() => true"],
    ],
    fails: ["ownership", "permission"],
    says: ["ownership", /Ben's list has Ada's link/],
  },
  {
    name: "Other people can remove a bookmark",
    edits: [
      [contract, `"create", "remove"]`, `"create"]`],
      [contract, "  query,\n", "  mutation,\n  query,\n"],
      [
        contract,
        "    listAll: query({",
        `    drop: mutation({
      path: "/{id}",
      method: "DELETE",
      input: Bookmark.pick({ id: true }),
      output: Bookmark.pick({ id: true }),
      errors: ["GONE"],
    }),
    listAll: query({`,
      ],
      [
        contract,
        "  permissions,\n  operations: {",
        `  permissions,
  errors: { GONE: error({ kind: "not_found", message: "No bookmark" }) },
  operations: {`,
      ],
      [contract, "  definePermissions,\n", "  definePermissions,\n  error,\n"],
      [
        handlers,
        "  listAll:",
        "  drop: ({ input, use }) => use(bookmarksService).drop(input.id),\n  listAll:",
      ],
      [services, "({ model }) =>", "({ model, appError }) =>"],
      [
        services,
        "    return {\n",
        `    return {
      async drop(id: string) {
        if (!(await rows.delete(id))) throw appError("GONE", "No bookmark")
        return { id }
      },
`,
      ],
    ],
    fails: ["ownership"],
    says: ["ownership", /DELETE .* answered 200 instead of 404/],
  },
  {
    name: "Callers choose the owner",
    edits: ownCreate(
      `try {
          return await rows.create({ ownerId, ...input })
        } catch {
          throw appError("TAKEN", "Already saved")
        }`,
      `Bookmark.pick({ url: true, title: true }).extend({
        ownerId: z.string().optional(),
      })`
    ),
    fails: ["ownership"],
    says: ["ownership", /Ben saved a bookmark as Ada/],
  },
  {
    name: "Any kind of address is a URL",
    edits: [[contract, "      protocol: /^https?$/,\n", ""]],
    fails: ["validation"],
    says: ["validation", /javascript:alert.*answered 201 instead of 400/],
  },
  {
    name: "Titles can be any length",
    edits: [
      [
        contract,
        `      .max(200, "Keep the title to 200 characters or fewer"),`,
        ",",
      ],
    ],
    fails: ["validation"],
    says: ["validation", /answered 201 instead of 400/],
  },
  {
    name: "Nothing keeps a URL unique",
    edits: [
      [models, `  unique: [["ownerId", "url"]],\n`, ""],
      [migrations, /\n *\.addUniqueConstraint\(.*\)/, ""],
    ],
    fails: ["uniqueness"],
    says: ["uniqueness", /answered 201 instead of 409/],
  },
  {
    name: "A URL is unique for the whole app",
    edits: [
      [models, `[["ownerId", "url"]]`, `["url"]`],
      [migrations, `["ownerId", "url"])`, `["url"])`],
    ],
    fails: ["uniqueness"],
    says: ["uniqueness", /answered 409 instead of 201/],
  },
  {
    // With SQLite in one process, a handler that only reads and writes the
    // database runs without a pause, so checking first is enough there. This
    // one waits in between, as it would to fetch a page or call another API.
    name: "Two requests at once can both save a URL",
    edits: [
      ...ownCreate(
        `const [taken] = await rows.findMany({
          select: ["id"],
          where: [["ownerId", ownerId], ["url", input.url]],
          orderBy: [["createdAt", "desc"]],
          limit: 1,
        })
        if (taken) throw appError("TAKEN", "Already saved")
        await new Promise((resolve) => setImmediate(resolve))
        return rows.create({ ...input, ownerId })`
      ),
      [models, `  unique: [["ownerId", "url"]],\n`, ""],
      [migrations, /\n *\.addUniqueConstraint\(.*\)/, ""],
    ],
    fails: ["uniqueness"],
    says: ["uniqueness", /at the same moment answered 201, 201/],
  },
  {
    name: "The moderators' list comes all at once",
    edits: [
      [
        contract,
        "paginate: true",
        "input: z.object({}),\n      output: Bookmark.array()",
      ],
      [services, "{ pagination }: ListInput", "_: ListInput"],
      [services, "          pagination,\n", ""],
    ],
    fails: ["pagination", "permission"],
    says: ["pagination", /bookmarks\/all has no meta.pagination.nextCursor/],
  },
  {
    name: "The oldest come first",
    edits: [[services, `["createdAt", "desc"]`, `["createdAt", "asc"]`]],
    fails: ["pagination"],
    says: ["pagination", /moderators' list, newest first/],
  },
  {
    name: "Anyone signed in is a moderator",
    edits: [[contract, "      auth: permissions.bookmarks.readAll,\n", ""]],
    fails: ["permission"],
    says: ["permission", /GET \/bookmarks\/all answered 200 instead of 403/],
  },
  {
    name: "Moderators see everyone's bookmarks in their own list",
    edits: [
      [
        policies,
        "({ authUser }) => ({ ownerId: authUser.id })",
        `async ({ authUser, can }) =>
    (await can(permissions.bookmarks.readAll)) ? true : { ownerId: authUser.id }`,
      ],
      [
        policies,
        `import bookmarks from "../index.ts"`,
        `import { permissions } from "../contract.ts"\nimport bookmarks from "../index.ts"`,
      ],
    ],
    fails: ["permission"],
    says: ["permission", /own list has other people's bookmarks/],
  },
  {
    name: "Bookmarks live in memory",
    edits: [[config, "sqlite()", `sqlite({ filename: ":memory:" })`]],
    fails: ["restart"],
    says: ["restart", /auth\/sign-in answered 403/],
  },
]
