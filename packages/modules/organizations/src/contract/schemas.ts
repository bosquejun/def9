import { defaultTenantId } from "@def9/core"
import { z } from "zod"

import { maxSlugLength } from "./slug.ts"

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
    "Names the organization in addresses, and is unique. It stays when the organization is renamed. The Def9-Tenant header takes it as well as the ID."
  )

/** A slug that someone picks for a new organization. */
const newSlug = z
  .string()
  .max(maxSlugLength, `Use at most ${maxSlugLength} characters`)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Use lowercase letters, digits and single hyphens"
  )
  // It would name the organization that has this as its ID.
  .refine((slug) => slug !== defaultTenantId, "This web address is reserved")
  .describe(
    "Names the organization in addresses, such as acme-inc. Made from the name when you leave it out. It can't change later."
  )

/**
 * A logo that someone picks: at most 32 KB, which base64 makes a third longer.
 * Each kind of image has to start the way its files do. SVG isn't one of them,
 * because it can hold scripts.
 */
export const newLogo = z
  .string()
  .max(43_715, "Use an image of at most 32 KB")
  .regex(
    /^data:image\/(?:png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/|webp;base64,UklGR[A-Za-z0-9+/]{7}RUJQ)[A-Za-z0-9+/]*={0,2}$/,
    "Use a PNG, JPEG or WebP image"
  )
  .describe(
    "A PNG, JPEG or WebP image of at most 32 KB, as a data: URL. A square one looks best."
  )

/** What a new organization is recognized by. */
export const newOrganization = z.object({
  name: organizationName,
  slug: newSlug.optional(),
  logo: newLogo.nullable().optional(),
})
export type NewOrganization = z.output<typeof newOrganization>

/** An organization the caller belongs to. */
export const Organization = z.object({
  id: organizationId.describe(
    "Send it in the Def9-Tenant header to act in the organization."
  ),
  slug: organizationSlug,
  name: z.string(),
  logo: z
    .string()
    .nullable()
    .describe("A small image as a data: URL, to show in an img, or null."),
  roleId: z
    .string()
    .nullable()
    .describe(
      "The role the caller holds in the organization, or null when they don't belong to it."
    ),
  createdAt: z.iso.datetime(),
})
export type Organization = z.output<typeof Organization>

/** What people recognize an organization by. Anyone may see it. */
export const OrganizationBrand = Organization.pick({
  slug: true,
  name: true,
  logo: true,
})

/** An organization in the list of every one, for whoever runs the app, without its logo. */
export const OrganizationSummary = z.object({
  id: organizationId,
  slug: organizationSlug,
  name: z.string(),
  hasOwner: z
    .boolean()
    .describe(
      "Whether someone owns it. One created for someone else has no owner until they join."
    ),
  createdAt: z.iso.datetime(),
})

/** An organization as whoever runs the app manages it, from outside. */
export const ManagedOrganization = OrganizationSummary.extend({
  logo: Organization.shape.logo,
})
export type ManagedOrganization = z.output<typeof ManagedOrganization>

/** What can change about an organization. What is left out stays. */
export const organizationChanges = z.object({
  name: organizationName.optional(),
  logo: newLogo
    .nullable()
    .optional()
    .describe("The new logo, or null to go back to none."),
})

/** Data from before the app had organizations. */
export const ExistingData = z.object({
  waiting: z
    .boolean()
    .describe(
      "Whether the app has such data and nobody has adopted it. Until then, its organization has the ID default."
    ),
})

/** What the caller can create, and the role that owners hold. */
export const OrganizationRules = z.object({
  ownerRoleId: z
    .string()
    .describe(
      "The role that owners hold. Each organization always keeps a member with it."
    ),
  canCreate: z
    .boolean()
    .describe("Whether you can create an organization and be its first owner."),
  canCreateForOthers: z
    .boolean()
    .describe(
      "Whether you can create an organization for someone else, who becomes its first owner."
    ),
})

/** Someone who belongs to the current organization. */
export const Member = z.object({
  id: z.string().describe("The member's user ID."),
  email: z.string().nullable(),
  name: z.string().nullable(),
  roleId: z.string(),
  joinedAt: z.iso.datetime(),
})

/** A link that lets one person join an organization. */
export const Invite = z.object({
  id: z.string(),
  roleId: z.string().describe("The role the person gets on joining."),
  createdBy: z.string().describe("The user ID of the member who made it."),
  expiresAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
})
