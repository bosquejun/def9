import { z } from "zod"

/** An organization ID, as a caller sends it in a path or the Def9-Tenant header. */
export const organizationId = z.string().min(1).max(64)

/**
 * The ID of a role from the auth module, such as rol_8fK2…. A member holds it
 * inside their organization only.
 */
export const roleId = z
  .string()
  .regex(/^rol_[A-Za-z0-9_-]+$/, "Choose a role")
  .describe("The auth role the member holds inside the organization.")

export const organizationName = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(100, "Use at most 100 characters")

/** The organization's name in addresses, such as acme-inc. */
export const organizationSlug = z
  .string()
  .describe(
    "Made from the name, and unique. It stays when the organization is renamed. The Def9-Tenant header takes it as well as the ID."
  )

/** An organization the caller belongs to. */
export const Organization = z.object({
  id: organizationId.describe(
    "Send it in the Def9-Tenant header to act in the organization."
  ),
  slug: organizationSlug,
  name: z.string(),
  roleId: z
    .string()
    .nullable()
    .describe(
      "The role the caller holds in the organization, or null for staff who opened it without belonging to it."
    ),
  createdAt: z.iso.datetime(),
})

/** An organization as staff see it in the list of every one. */
export const OrganizationSummary = z.object({
  id: organizationId,
  slug: organizationSlug,
  name: z.string(),
  createdAt: z.iso.datetime(),
})

/** Someone who belongs to the current organization. */
export const Member = z.object({
  id: z.string().describe("The member's user ID."),
  email: z.string().nullable(),
  name: z.string().nullable(),
  roleId: z.string(),
  joinedAt: z.iso.datetime(),
})

/** A link that lets one person join the current organization. */
export const Invite = z.object({
  id: z.string(),
  roleId: z.string().describe("The role the person gets on joining."),
  createdBy: z.string().describe("The user ID of the member who made it."),
  expiresAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
})
