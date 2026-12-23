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
import { permissions } from "./permissions.ts"
import {
  Organization,
  OrganizationSummary,
  organizationName,
} from "./schemas.ts"

export const organizations = defineContract({
  permissions,
  errors: {
    LAST_OWNER: sharedErrors.LAST_OWNER,
    SIGN_IN_REQUIRED: sharedErrors.SIGN_IN_REQUIRED,
    DEFAULT_UNAVAILABLE: error({
      kind: "conflict",
      message:
        "The default organization already has members or no longer exists.",
    }),
    CREATE_DISABLED: error({
      kind: "forbidden",
      message: "This app doesn't let people create organizations.",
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
      input: z.object({ name: organizationName }),
      output: Organization,
      errors: ["CREATE_DISABLED", "SIGN_IN_REQUIRED"],
    }),
    adoptDefault: mutation({
      path: "/default/adopt",
      auth: permissions.organizations.adopt,
      label: "Adopt default organization",
      description:
        "Take ownership of the unassigned default organization, including existing single-tenant data.",
      input: z.object({ name: organizationName }),
      output: Organization,
      errors: ["DEFAULT_UNAVAILABLE", "SIGN_IN_REQUIRED"],
    }),
    browseOrganizations: query({
      path: "/all",
      auth: permissions.organizations.enter,
      paginate: true,
      label: "Browse Organizations",
      input: z.object({ search: searchInput }),
      description: "Every organization in the app, by name, for staff.",
      output: z.array(OrganizationSummary),
    }),
    getOrganization: query({
      path: "/current",
      tenant: "required",
      label: "Get Organization",
      description: "The organization the Def9-Tenant header names.",
      input: z.object({}),
      output: Organization,
    }),
    renameOrganization: mutation({
      path: "/current",
      method: "PATCH",
      tenant: "required",
      auth: permissions.organization.manage,
      label: "Rename Organization",
      description: "Changes the current organization's name.",
      input: z.object({ name: organizationName }),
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
