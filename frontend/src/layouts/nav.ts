import {
  Activity,
  BookOpen,
  CircleCheckBig,
  ClipboardList,
  LayoutDashboard,
  MessageSquare,
  SlidersHorizontal,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { Role } from '@/lib/api'

export type NavItem = {
  to: string
  label: string
  /** A shorter name for the phone's bottom bar, where space is tight. */
  shortLabel?: string
  icon: LucideIcon
  roles: Role[]
  end?: boolean
  /** Addresses under this item that belong to another item, so only that one is highlighted. */
  excludes?: string[]
  /** If set, the phone's bottom bar shows this item only to these roles (the side menu shows it to all `roles`). */
  mobileRoles?: Role[]
  /** Group heading shown above this item in the admin desktop sidebar. */
  section?: string
}

export const navItems: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'psychologist', 'teacher'], end: true },
  { to: '/staff', label: 'Staff', icon: Users, roles: ['admin'], section: 'Team' },
  { to: '/counseling', label: 'Counseling', shortLabel: 'Counsel', icon: MessageSquare, roles: ['admin', 'psychologist'], excludes: ['/counseling/completed'], section: 'Counseling' },
  // Clients whose counseling has finished. The admin's phone bar is already full, so it shows this one on computers only.
  { to: '/counseling/completed', label: 'Completed', icon: CircleCheckBig, roles: ['admin', 'psychologist'], mobileRoles: ['psychologist'] },
  { to: '/assessments', label: 'Assessments', shortLabel: 'Assess', icon: ClipboardList, roles: ['admin', 'teacher'], section: 'Remedial' },
  { to: '/training', label: 'Training', icon: BookOpen, roles: ['admin', 'teacher'], excludes: ['/training/completed'] },
  // Students whose training has finished. The admin's phone bar is already full, so it shows this one on computers only.
  { to: '/training/completed', label: 'Completed', icon: CircleCheckBig, roles: ['admin', 'teacher'], mobileRoles: ['teacher'] },
  { to: '/activity', label: 'Activity', icon: Activity, roles: ['admin'], section: 'System' },
  { to: '/deleted', label: 'Deleted records', shortLabel: 'Deleted', icon: Trash2, roles: ['admin'] },
  { to: '/settings', label: 'Settings', icon: SlidersHorizontal, roles: ['admin'] },
]

/** The side menu on computers. */
export const sideItems = (role: Role): NavItem[] => navItems.filter((item) => item.roles.includes(role))

/** The bottom bar on phones. */
export const bottomItems = (role: Role): NavItem[] =>
  sideItems(role).filter((item) => !item.mobileRoles || item.mobileRoles.includes(role))

/** Whether an item is the highlighted one: the link matches, and the address is not another item's own. */
export function isItemActive(item: NavItem, linkMatches: boolean, pathname: string): boolean {
  if (!linkMatches) return false
  return !item.excludes?.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}
