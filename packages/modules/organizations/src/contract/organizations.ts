import {
  defineContract,
  error,
  event,
  mutation,
  query,
  searchInput,
} from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { CreatedInvite } from "./invites.ts"
import { permissions } from "./permissions.ts"
import {
  ExistingData,
  ManagedOrganization,
  newOrganization,
  Organization,
  OrganizationBrand,
  organizationChanges,
  organizationId,
  OrganizationRules,
  OrganizationSummary,
} from "./schemas.ts"

/** An organization made for someone else, and the invite that makes them its owner. */
export const OrganizationForOwner = z.object({
  organization: Organization,
  ownerInvite: CreatedInvite,
})
export type OrganizationForOwner = z.output<typeof OrganizationForOwner>

const byId = z.object({
  id: organizationId.describe("The organization's ID."),
})

export const organizations = defineContract({
  permissions,
  errors: {
    LAST_OWNER: sharedErrors.LAST_OWNER,
    NOT_ADOPTED: error({
      kind: "conflict",
      message:
        "This is data from before the app had organizations. Someone has to adopt it first.",
    }),
    SIGN_IN_REQUIRED: sharedErrors.SIGN_IN_REQUIRED,
    ORGANIZATION_NOT_FOUND: error({
      kind: "not_found",
      message: "No organization has this web address.",
    }),
    DEFAULT_UNAVAILABLE: error({
      kind: "conflict",
      message:
        "The existing data already belongs to someone, or its organization was removed.",
    }),
    CREATE_DISABLED: error({
      kind: "forbidden",
      message: "This app doesn't let people create organizations.",
    }),
    OWNER_INVITE_UNAVAILABLE: error({
      kind: "conflict",
      message: "This organization already has an owner, who invites others.",
    }),
    SLUG_TAKEN: error({
      kind: "conflict",
      message: "Another organization has this web address.",
      details: z.object({
        free: z.string().describe("A slug like it that nobody has yet."),
      }),
    }),
  },
  events: {
    organizationRemoved: event({
      payload: z.object({ id: z.string(), name: z.string() }),
      description:
        "Someone removed an organization. Other modules still have its data, so this is the time to remove that and to end its subscription.",
    }),
  },
  operations: {
    listOrganizations: query({
      path: "/",
      label: "List Organizations",
      description: "The organizations you belong to, by name.",
      input: z.object({}),
      output: z.array(Organization),
    }),
    createOrganization: mutation({
      path: "/",
      label: "Create Organization",
      description:
        "Creates an organization with you as its first member, holding the owner role.",
      // A logo takes space, and anyone who signs up can create organizations.
      rateLimit: { max: 20, window: "1h" },
      input: newOrganization,
      output: Organization,
      errors: ["CREATE_DISABLED", "SLUG_TAKEN", "SIGN_IN_REQUIRED"],
    }),
    createOrganizationForOwner: mutation({
      path: "/all",
      auth: permissions.organizations.create,
      label: "Create Organization for Its Owner",
      description:
        "Creates an organization for someone else, with a single-use invite that makes them its first owner. Share the invite's token with them, such as in a link. You don't join the organization.",
      input: newOrganization,
      output: OrganizationForOwner,
      errors: ["SLUG_TAKEN"],
    }),
    getOrganizationRules: query({
      path: "/rules",
      label: "Get Organization Rules",
      description:
        "Whether you can create organizations, for yourself and for others, and which role their owners hold.",
      input: z.object({}),
      output: OrganizationRules,
    }),
    getOrganizationBrand: query({
      path: "/brands/{id}",
      // Its sign-in page shows it, before anyone has signed in.
      auth: "public",
      label: "Get Organization Brand",
      description:
        "An organization's name and logo, for a page people see before they sign in. Anyone who knows its slug can call it.",
      input: z.object({
        id: organizationId.describe("The organization's slug or ID."),
      }),
      output: OrganizationBrand,
      errors: ["ORGANIZATION_NOT_FOUND", "RATE_LIMITED"],
    }),
    getExistingData: query({
      path: "/default",
      auth: permissions.organizations.read,
      label: "Get Existing Data",
      description:
        "Whether the app has data from before it had organizations, which nobody has adopted yet.",
      input: z.object({}),
      output: ExistingData,
    }),
    adoptDefault: mutation({
      path: "/default/adopt",
      auth: permissions.organizations.adopt,
      label: "Adopt Existing Data",
      description:
        "Turns the data from before the app had organizations into an organization, with you as its owner. It works once.",
      input: newOrganization,
      output: Organization,
      errors: ["DEFAULT_UNAVAILABLE", "SLUG_TAKEN", "SIGN_IN_REQUIRED"],
    }),
    browseOrganizations: query({
      path: "/all",
      auth: permissions.organizations.read,
      paginate: true,
      label: "Browse Organizations",
      input: z.object({ search: searchInput }),
      description:
        "Every organization in the app, by name, for whoever runs it. Leaves out existing data that nobody has adopted, so a page can have one fewer than the limit.",
      output: z.array(OrganizationSummary),
    }),
    getOrganizationById: query({
      path: "/all/{id}",
      auth: permissions.organizations.read,
      label: "Get Organization by ID",
      description:
        "One organization as whoever runs the app sees it, without its members or data.",
      input: byId,
      output: ManagedOrganization,
      errors: ["ORGANIZATION_NOT_FOUND", "NOT_ADOPTED"],
    }),
    updateOrganizationById: mutation({
      path: "/all/{id}",
      method: "PATCH",
      auth: permissions.organizations.update,
      label: "Update Organization by ID",
      description:
        "Changes any organization's name or logo, and keeps what you leave out. You don't need to belong to it.",
      input: byId.extend(organizationChanges.shape),
      output: ManagedOrganization,
      errors: ["ORGANIZATION_NOT_FOUND", "NOT_ADOPTED"],
    }),
    removeOrganizationById: mutation({
      path: "/all/{id}",
      method: "DELETE",
      auth: permissions.organizations.remove,
      label: "Remove Organization by ID",
      description:
        "Removes any organization, its members and its invites. Data other modules keep for it stays until they remove it.",
      input: byId,
      output: z.object({ id: z.string() }),
      errors: ["ORGANIZATION_NOT_FOUND", "NOT_ADOPTED"],
    }),
    createOwnerInvite: mutation({
      path: "/all/owner-invites/{id}",
      auth: permissions.organizations.create,
      label: "Create Owner Invite",
      description:
        "Makes a new invite for the first owner of an organization that has none yet, such as when the first one expired. The earlier one stops working.",
      input: byId,
      output: CreatedInvite,
      errors: [
        "ORGANIZATION_NOT_FOUND",
        "NOT_ADOPTED",
        "OWNER_INVITE_UNAVAILABLE",
      ],
    }),
    getOrganization: query({
      path: "/current",
      tenant: "required",
      label: "Get Organization",
      description: "The organization the Def9-Tenant header names.",
      input: z.object({}),
      output: Organization,
    }),
    updateOrganization: mutation({
      path: "/current",
      method: "PATCH",
      tenant: "required",
      auth: permissions.organization.manage,
      label: "Update Organization",
      description:
        "Changes the current organization's name or logo, and keeps what you leave out. Its slug never changes.",
      input: organizationChanges,
      output: Organization,
    }),
    removeOrganization: mutation({
      path: "/current",
      method: "DELETE",
      tenant: "required",
      auth: permissions.organization.manage,
      label: "Remove Organization",
      description:
        "Removes the organization, its members and its invites. Data other modules keep for it stays until they remove it.",
      input: z.object({}),
      output: z.object({ id: z.string() }),
    }),
    leaveOrganization: mutation({
      path: "/current/leave",
      tenant: "required",
      label: "Leave Organization",
      description: "Takes you out of the organization.",
      input: z.object({}),
      output: z.object({ id: z.string() }),
      errors: ["LAST_OWNER"],
    }),
  },
})
