import { Icon, type IconData } from "@def9/ui/components/icon"
import {
  Home01Icon as BlocksIcon,
  Layout01Icon,
  Book02Icon,
  SourceCodeIcon,
  Settings02Icon,
  CheckListIcon,
  UserIcon,
  Copy01Icon,
  LibraryIcon,
  CommandLineIcon,
  PuzzleIcon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  SidebarLeftIcon,
  InformationCircleIcon,
  Alert02Icon,
  CheckmarkCircle02Icon,
} from "@hugeicons/core-free-icons"
import { Figure, Slide, Slab } from "./parts.tsx"

const icons: Record<string, IconData> = {
  registry: BlocksIcon,
  index: Layout01Icon,
  foundations: Book02Icon,
  "admin-kit": SourceCodeIcon,
  "task-editor": CheckListIcon,
  actions: Copy01Icon,
  inputs: CommandLineIcon,
  choices: CheckmarkCircle02Icon,
  priority: ArrowDown01Icon,
  status: Alert02Icon,
  records: LibraryIcon,
  identity: UserIcon,
  loading: Settings02Icon,
  dialogs: InformationCircleIcon,
  navigation: ArrowRight01Icon,
  sidebar: SidebarLeftIcon,
  brand: PuzzleIcon,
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
