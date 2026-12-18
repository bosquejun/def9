// For the app that shows the screens, such as @def9/admin.
export {
  FloatingAreaContext,
  ModuleAreaContext,
  ModuleIdContext,
  ModulesContext,
  PageTitleContext,
  type ModuleArea,
} from "./context.ts"
export {
  isModuleAdmin,
  type Load,
  type ModuleAdmin,
  type WidgetSlot,
} from "./define-admin.ts"
export { modulePath, settingsPath } from "./navigation.tsx"
