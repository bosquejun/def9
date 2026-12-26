// What a package says about itself in its package.json, and what the directory
// keeps about it in the directory/ folder at the root of the repository.
import type { IconData } from "@def9/ui/components/icon"
import * as hugeicons from "@hugeicons/core-free-icons"
import { z } from "zod"

/** The keyword of every package in the directory. */
export const keyword = "def9"

/** The keyword of each type of package, which is what the job looks for. */
export const typeKeywords = {
  module: "def9-module",
  adapter: "def9-adapter",
} as const

export type PackageType = keyof typeof typeKeywords

/**
 * A sentence that ends up in MDX, which runs what it finds in braces and tags.
 * It comes from strangers, so nothing that MDX or Markdown reads gets through,
 * and no hidden character that shows a reviewer something else.
 */
const sentence = z
  .string()
  .regex(
    /^[^\p{C}\p{Zl}\p{Zp}<>{}[\]`*_\\|#~]+$/u,
    "Use plain text, without Markdown or code"
  )
  .regex(/^\p{Lu}.*\.$/u, "Write a sentence, from a capital to a period")

export const address = z
  .url({ protocol: /^https$/, error: "Use an address that starts with https" })
  .regex(/^[\w:/.@%#?=&~+-]+$/, "Encode the special characters in this address")

const packageId = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/, "Use the id of a module, such as audit-log")

/** Every free icon by name, such as Mail01Icon. Each has other names as well. */
export const icons = new Map<string, IconData>(
  Object.entries(hugeicons).filter(([name]) => name.endsWith("Icon"))
)

const code = (text: string) => `\`${text}\``
const or = new Intl.ListFormat("en-GB", { type: "disjunction" })

/** What a module can be for. The cards go in this order, like the sidebar. */
export const categorySchema = z.enum([
  "identity",
  "payments",
  "administration",
  "other",
])

/** What an adapter connects an app to. These cards go after the modules. */
export const connectionSchema = z.enum(["server", "database", "cache"])

export type Category = z.infer<typeof categorySchema | typeof connectionSchema>

/** Every category, in the order of the cards. */
export const categories: Category[] = [
  ...categorySchema.options,
  ...connectionSchema.options,
]

/** A name that people read, so it can't have markup or hidden characters. */
const label = z
  .string()
  .max(30)
  .regex(
    /^[\p{L}\p{N}][\p{L}\p{N} .'&+-]+$/u,
    "Use letters, numbers and spaces, or any of . ' & + -"
  )

const icon = z.string().refine((name) => icons.has(name), {
  error: "Use the name of a free Hugeicons icon, such as Mail01Icon",
})

const places = z
  .array(
    z
      .string()
      .regex(
        /^[\w-]+(?:\.[\w-]+){1,2}$/,
        "Name a module and its operation, such as organizations.createInvite"
      )
  )
  .default([])

/** The `def9` field of a package.json, which says what the package is. */
export const blockSchema = z.object({
  type: z
    .enum(["module", "adapter"])
    .describe(
      "What it is: `module`, also for an extension, or `adapter` for a server, database or cache"
    ),
  id: packageId.describe(
    "The `id` in its `defineModule()`, or a short name for an adapter. No two packages in the directory share one"
  ),
  category: z
    .string()
    .optional()
    .describe(
      `What it's for: ${or.format(categorySchema.options.map(code))}. For an adapter, what it connects to: ${or.format(connectionSchema.options.map(code))}`
    ),
  extends: places.describe(
    "The operations an extension adds to, such as `organizations.createInvite`"
  ),
  needs: z
    .array(packageId)
    .default([])
    .describe("Other modules it can't work without, by `id`"),
  icon: icon
    .optional()
    .describe(
      "What's drawn on its piece: a [free Hugeicons icon](https://hugeicons.com/icons), by its name in `@hugeicons/core-free-icons`, such as `Mail01Icon`. Without one, the piece is plain"
    ),
})

/** What each of Def9's own packages says in its package.json. */
export const ownSchema = z
  .object({
    name: z.string(),
    keywords: z.array(z.string()),
    description: sentence,
    repository: z.object({ directory: z.string() }),
  })
  .and(
    z.union([
      z.object({
        def9: blockSchema.extend({
          type: z.literal("module"),
          category: categorySchema,
        }),
      }),
      z.object({
        def9: blockSchema.extend({
          type: z.literal("adapter"),
          category: connectionSchema,
        }),
      }),
    ])
  )
  .refine(
    ({ keywords, def9 }) =>
      keywords.includes(keyword) && keywords.includes(typeKeywords[def9.type]),
    { error: "Add both Def9 keywords", path: ["keywords"] }
  )

export type OwnManifest = z.infer<typeof ownSchema>

/** A name on npm of a package that Def9 doesn't publish. */
export const packageName = z
  .string()
  .regex(/^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/, "Use its name on npm")
  .refine((name) => !name.startsWith("@def9/"), {
    error: "Only Def9 publishes packages under @def9",
  })

/** Why a package that has a file isn't in the directory. */
const hiddenSchema = z.enum(["harmful", "spam", "impersonation", "request"])

/** What one file in directory/ says. Its path is the package's name on npm. */
export const listingSchema = z
  .strictObject({
    type: z.enum(["module", "adapter"]),
    id: packageId,
    name: label,
    author: label
      // Written in any way, such as DEF9, Def 9 or full-width letters.
      .refine((name) => !/def[^\p{L}\p{N}]*9/iu.test(name.normalize("NFKC")), {
        error: "Only Def9's own packages can say they're by Def9",
      }),
    description: sentence.min(20).max(120),
    category: z.enum([...categorySchema.options, ...connectionSchema.options]),
    icon: icon.optional(),
    source: address,
    docs: address.optional(),
    extends: places,
    needs: z.array(packageId).default([]),
    hidden: hiddenSchema.optional(),
  })
  .refine(
    ({ type, category }) =>
      (type === "adapter" ? connectionSchema : categorySchema).safeParse(
        category
      ).success,
    {
      error: `Use ${or.format(categorySchema.options)} for a module, and ${or.format(connectionSchema.options)} for an adapter`,
      path: ["category"],
    }
  )

/** A package from another author, with its name on npm. */
export type Listing = z.infer<typeof listingSchema> & { package: string }

/** The package.json that the site shows to authors. No such package exists. */
export const examplePackage = {
  name: "def9-allowed-domains",
  description: "Only lets people with your company's email sign up",
  author: "Your name",
  license: "MIT",
  repository: "github:you/def9-allowed-domains",
  keywords: [keyword, typeKeywords.module],
  peerDependencies: { "@def9/core": "^0.2.0", "@def9/auth": "^0.2.0" },
  def9: {
    type: "module",
    id: "allowed-domains",
    category: "identity",
    extends: ["auth.signUp"],
    icon: "MailValidation01Icon",
  },
}
