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
export { modulePath, settingsPath } from "./navigation.tsx"
