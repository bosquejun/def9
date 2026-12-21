import { rolesModel } from "../models.ts"
import type { AuthHandlers } from "../types.ts"
import { rolesPolicy } from "./policy.ts"
import { rolesService } from "./service.ts"

export const roleHandlers: AuthHandlers = {
  roles: { model: rolesModel, policy: rolesPolicy },
  createRole: ({ input, use }) => use(rolesService).create(input.name),
  renameRole: ({ input, use }) =>
    use(rolesService).rename(input.id, input.name),
  listRoleNames: ({ use }) => use(rolesService).listNames(),
  listRoleChoices: ({ use, input, canGrantRoles }) =>
    use(rolesService).listChoices(canGrantRoles, input.ids),
  listPermissions: ({ use }) => use(rolesService).listPermissions(),
  getRolePermissions: ({ input, use }) =>
    use(rolesService).getPermissions(input.id),
  setRolePermissions: ({ input, use }) =>
    use(rolesService).setPermissions(input.id, input.permissions),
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
