// What a module needs to add screens to the admin. The admin app itself uses
// @def9/admin-kit/host, and nothing here may import a server.
export { ConfirmDialog } from "./confirm-dialog.tsx"
export {
  useModule,
  usePermission,
  useModuleId,
  useTenant,
  type TenantState,
} from "./context.ts"
export {
  defineAdmin,
  type AccountMenuProps,
  type ModuleAdmin,
  type SignInProps,
  type TenantSwitcherProps,
  type WidgetSlot,
} from "./define-admin.ts"
export { initials } from "./initials.ts"
export {
  ModuleLink,
  useModuleNavigate,
  useModuleParams,
  useModuleSearch,
} from "./navigation.tsx"
export {
  type SearchActionContext,
  type SearchActionRun,
  type SearchRow,
} from "./search.ts"
export { AdminPage, AdminPageSkeleton } from "./page.tsx"
export { PageTabs, type PageTab } from "./page-tabs.tsx"
export { submitErrors } from "./submit.ts"
export { TenantAvatar } from "./tenant-avatar.tsx"
export type { TenantBrand, TenantBrandContext } from "./tenant-brand.ts"
export { TextField } from "./text-field.tsx"
export { UnsavedChanges } from "./unsaved-changes.tsx"
export { useWebhookUrl } from "./webhook.ts"
export { Def9Error, isError } from "@def9/client"
