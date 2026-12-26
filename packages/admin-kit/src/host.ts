// For the app that shows the screens, such as @def9/admin.
export {
  GrantsContext,
  type Grants,
  FloatingAreaContext,
  ModuleAreaContext,
  ModuleIdContext,
  ModulesContext,
  PageTitleContext,
  TenantContext,
  type ModuleArea,
  type TenantState,
} from "./context.ts"
export {
  isModuleAdmin,
  type Load,
  type ModuleAdmin,
  type WidgetSlot,
} from "./define-admin.ts"
export {
  searchRowSchema,
  type SearchAction,
  type SearchActionRun,
  type SearchRecords,
} from "./search.ts"
export { modulePath, settingsPath } from "./navigation.tsx"
export { tenantBrandSchema, type TenantBrand } from "./tenant-brand.ts"
