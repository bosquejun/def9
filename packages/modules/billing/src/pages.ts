import { z } from "zod"

const localPath = z
  .string()
  .regex(/^\/(?!\/)[a-zA-Z0-9_./-]*$/)
  .refine((path) => new URL(path, "https://local.test").pathname === path)
const workspacePath = z
  .string()
  .refine(
    (value) =>
      value.split("/").filter((part) => part === ":organizationId").length ===
        1 &&
      localPath.safeParse(value.replace(":organizationId", "org")).success
  )
  .optional()
export const pagesSchema = z.union([
  z.literal(false),
  z
    .strictObject({
      continueTo: localPath.default("/"),
      organizationContinueTo: workspacePath,
    })
    .prefault({}),
])

const color = z.string().regex(/^#[a-f0-9]{6}$/i)
export const appearanceSchema = z
  .object({
    title: z.string().default("Def9"),
    branding: z
      .object({
        logo: localPath.optional(),
        logoDark: localPath.optional(),
        favicon: localPath.optional(),
        colors: z.object({ primary: color, foreground: color }).optional(),
      })
      .optional(),
  })
  .prefault({})
export const settingsSchema = z.object({
  continueTo: localPath,
  organizationContinueTo: workspacePath,
  appearance: appearanceSchema,
})

export const returnPaths = [
  "return",
  "success",
  "failed",
  "canceled",
  "pending",
  "error",
  "test-return",
] as const
