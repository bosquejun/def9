import { Icon, type IconData } from "@def9/ui/components/icon"
import {
  Home01Icon as BlocksIcon,
  Layout01Icon,
  Book02Icon,
  SourceCodeIcon,
  CheckListIcon,
  UserIcon,
  Cursor01Icon,
  MoreHorizontalIcon,
  TextIcon,
  TextFontIcon,
  TextAlignLeftIcon,
  LabelIcon,
  Tag01Icon,
  CheckmarkSquare02Icon,
  RadioButtonIcon,
  ToggleOnIcon,
  ArrowDown01Icon,
  Award01Icon,
  Table01Icon,
  Table02Icon,
  Alert02Icon,
  AlertCircleIcon,
  Notification01Icon,
  Loading03Icon,
  Square01Icon,
  DashboardSquare01Icon,
  InformationCircleIcon,
  Message01Icon,
  SidebarRightIcon,
  Link01Icon,
  Layers01Icon,
  WorkflowSquare01Icon,
  SidebarLeftIcon,
  BorderHorizontalIcon,
  SparklesIcon,
  LoginMethodIcon,
  Image01Icon,
  PuzzleIcon,
  TextBoldIcon,
  CubeIcon,
} from "@hugeicons/core-free-icons"
import { Figure, Slide, Slab } from "./parts.tsx"

const icons: Record<string, IconData> = {
  registry: BlocksIcon,
  index: Layout01Icon,
  foundations: Book02Icon,
  "admin-kit": SourceCodeIcon,
  "task-editor": CheckListIcon,
  actions: Cursor01Icon,
  "dropdown-menu": MoreHorizontalIcon,
  inputs: TextIcon,
  "labelled-input": TextFontIcon,
  textarea: TextAlignLeftIcon,
  label: LabelIcon,
  field: Tag01Icon,
  choices: CheckmarkSquare02Icon,
  "radio-group": RadioButtonIcon,
  switch: ToggleOnIcon,
  priority: ArrowDown01Icon,
  identity: UserIcon,
  badge: Award01Icon,
  table: Table01Icon,
  records: Table02Icon,
  status: Alert02Icon,
  "form-message": AlertCircleIcon,
  toast: Notification01Icon,
  loading: Loading03Icon,
  skeleton: Square01Icon,
  "empty-state": DashboardSquare01Icon,
  tooltip: InformationCircleIcon,
  dialogs: Message01Icon,
  sheet: SidebarRightIcon,
  navigation: Link01Icon,
  tabs: Layers01Icon,
  "step-guide": WorkflowSquare01Icon,
  sidebar: SidebarLeftIcon,
  separator: BorderHorizontalIcon,
  icon: SparklesIcon,
  "provider-mark": LoginMethodIcon,
  brand: Image01Icon,
  "logo-mark": PuzzleIcon,
  wordmark: TextBoldIcon,
  block: CubeIcon,
}
export function UiFigure({ page = "index" }: { page?: string }) {
  return (
    <Figure bottom={50} top={50}>
      <Slab at={[0, 10]} width={74} height={56} depth={6} />
      <Slide from={[0, -12]} after={100}>
        <Slab at={[0, -6]} width={74} height={56} depth={5} tone="accent">
          <g transform="translate(-16 -16)" className="text-primary-foreground">
            <Icon icon={icons[page] ?? Layout01Icon} size={32} />
          </g>
        </Slab>
      </Slide>
    </Figure>
  )
}
