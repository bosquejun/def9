import type { Tenant } from "@def9/core"

import { rolesModel } from "../models.ts"
import { tenantIdOf } from "../tenant.ts"
import type { AuthHandlers } from "../types.ts"
import { roleEditorService, type RoleEditor } from "./editor.ts"
import { rolesPolicy } from "./policy.ts"
import { rolesService } from "./service.ts"

const editorOf = ({
  tenant,
  canGrantRoles,
  grantedPermissions,
}: Omit<RoleEditor, "tenantId"> & {
  tenant: Tenant | undefined
}): RoleEditor => ({
  tenantId: tenantIdOf(tenant),
  canGrantRoles,
  grantedPermissions,
})

export const roleHandlers: AuthHandlers = {
  roles: { model: rolesModel, policy: rolesPolicy },
  createRole: ({ input, tenant, use }) =>
    use(roleEditorService).create(input.name, tenantIdOf(tenant)),
  renameRole: ({ input, use, ...caller }) =>
    use(roleEditorService).rename(input.id, input.name, editorOf(caller)),
  listRoleNames: ({ use }) => use(rolesService).listNames(),
  listRoleChoices: ({ use, input, canGrantRoles, tenant }) =>
    use(rolesService).listChoices(canGrantRoles, {
      ids: input.ids,
      tenantId: tenantIdOf(tenant),
    }),
  listPermissions: ({ use, ...caller }) =>
    use(roleEditorService).listPermissions(editorOf(caller)),
  getRolePermissions: ({ input, tenant, use }) =>
    use(roleEditorService).getPermissions(input.id, tenantIdOf(tenant)),
  setRolePermissions: ({ input, use, ...caller }) =>
    use(roleEditorService).setPermissions(
      input.id,
      input.permissions,
      editorOf(caller)
    ),
  listRoleMembers: ({ input, use }) =>
    use(rolesService).listMembers(input.id, input.pagination),
  listUserRoles: ({ input, use }) => use(rolesService).listUserRoles(input.id),
  async assignRole({ input, use }) {
    await use(rolesService).assignRole(input.userId, input.roleId)
    return { success: true }
  },
  async removeRole({ input, use }) {
    await use(rolesService).removeRole(input.userId, input.roleId)
    return { success: true }
  },
}
