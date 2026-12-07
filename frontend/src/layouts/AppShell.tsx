import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Bell,
  BookOpen,
  ChevronDown,
  ClipboardList,
  Clock,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Search,
  SlidersHorizontal,
  Trash2,
  User as UserIcon,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { api, logout, type Role } from '@/lib/api'
import { roleLabels, useMe } from '@/lib/auth'
import { cn } from '@/lib/utils'
import { getDashboard } from '@/features/dashboard/api'
import Avatar from '@/components/Avatar'
import BrandLogo from '@/components/BrandLogo'
import { Button } from '@/components/ui/button'
import IdleTimeout from '@/components/IdleTimeout'

type NavItem = {
  to: string
  label: string
  /** A shorter name for the phone's bottom bar, where space is tight. */
  shortLabel?: string
  icon: LucideIcon
  roles: Role[]
  end?: boolean
}

const navItems: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'psychologist', 'teacher'], end: true },
  { to: '/staff', label: 'Staff', icon: Users, roles: ['admin'] },
  { to: '/counseling', label: 'Counseling', shortLabel: 'Counsel', icon: MessageSquare, roles: ['admin', 'psychologist'] },
  { to: '/assessments', label: 'Assessments', shortLabel: 'Assess', icon: ClipboardList, roles: ['admin', 'teacher'] },
  { to: '/training', label: 'Training', icon: BookOpen, roles: ['admin', 'teacher'] },
  { to: '/activity', label: 'Activity', icon: Activity, roles: ['admin'] },
  { to: '/deleted', label: 'Deleted records', shortLabel: 'Deleted', icon: Trash2, roles: ['admin'] },
  { to: '/settings', label: 'Settings', icon: SlidersHorizontal, roles: ['admin'] },
]

const istFormatter = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Kolkata',
})

function IndiaClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-3 py-1.5 text-xs font-medium text-muted-foreground">
      <Clock className="size-3.5 text-foreground/70" aria-hidden="true" />
      {istFormatter.format(now)} IST
    </span>
  )
}

type SearchHit = {
  type: 'staff' | 'counseling' | 'assessment' | 'training'
  id: number
  title: string
  subtitle: string
  to: string
}

const searchTypeLabels: Record<SearchHit['type'], string> = {
  staff: 'Staff',
  counseling: 'Counseling',
  assessment: 'Assessment',
  training: 'Training',
}

const searchPlaceholders: Record<Role, string> = {
  admin: 'Search clients, students, training, staff…',
  psychologist: 'Search my clients by name, phone or Reg. No…',
  teacher: 'Search my students & training…',
}

function GlobalSearch({ role }: { role: Role }) {
  const [text, setText] = useState('')
  const [debounced, setDebounced] = useState('')
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(text.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [text])

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [])

  const results = useQuery({
    queryKey: ['global-search', debounced],
    queryFn: async () => {
      const { data } = await api.get<{ data: SearchHit[] }>('/api/search', { params: { q: debounced } })
      return data.data
    },
    enabled: debounced.length >= 2,
  })

  const showDropdown = open && debounced.length >= 2

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          aria-label="Global search"
          value={text}
          placeholder={searchPlaceholders[role]}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false)
          }}
          onChange={(e) => {
            setText(e.target.value)
            setOpen(true)
          }}
          className="h-9 w-full rounded-full border bg-muted/40 pr-3 pl-9 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:bg-background focus:ring-2 focus:ring-ring"
        />
      </div>

      {showDropdown && (
        <div className="absolute left-0 z-30 mt-2 w-full overflow-hidden rounded-xl border bg-popover shadow-lg">
          {results.isPending ? (
            <p className="px-3.5 py-3 text-sm text-muted-foreground">Searching…</p>
          ) : results.data && results.data.length > 0 ? (
            <div className="max-h-80 divide-y overflow-y-auto">
              {results.data.map((hit) => (
                <Link
                  key={`${hit.type}-${hit.id}`}
                  to={hit.to}
                  onClick={() => {
                    setOpen(false)
                    setText('')
                  }}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-muted/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{hit.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{hit.subtitle}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {searchTypeLabels[hit.type]}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="px-3.5 py-3 text-sm text-muted-foreground">No matching records found.</p>
          )}
        </div>
      )}
    </div>
  )
}

function NotificationBell() {
  const [open, setOpen] = useState(false)
  const dashboard = useQuery({
    queryKey: ['dashboard'],
    queryFn: getDashboard,
    staleTime: 30_000,
  })

  const data = dashboard.data
  const alerts: { id: string; title: string; subtitle: string; to: string }[] = []

  if (data?.role === 'admin') {
    if (data.followups.overdue_count > 0) {
      alerts.push({
        id: 'overdue',
        title: `${data.followups.overdue_count} overdue follow-up${data.followups.overdue_count === 1 ? '' : 's'}`,
        subtitle: 'Counseling clients needing follow-up',
        to: '/counseling',
      })
    }
    if (data.training.needs_attention_count > 0) {
      alerts.push({
        id: 'attention',
        title: `${data.training.needs_attention_count} training record${data.training.needs_attention_count === 1 ? '' : 's'} need attention`,
        subtitle: 'Missed diary entries for working days',
        to: '/training',
      })
    }
  } else if (data?.role === 'psychologist') {
    if (data.followups.overdue.length > 0) {
      alerts.push({
        id: 'overdue',
        title: `${data.followups.overdue.length} overdue follow-up${data.followups.overdue.length === 1 ? '' : 's'}`,
        subtitle: 'View or reschedule on Dashboard',
        to: '/dashboard',
      })
    }
    if (data.followups.today.length > 0) {
      alerts.push({
        id: 'today',
        title: `${data.followups.today.length} follow-up${data.followups.today.length === 1 ? '' : 's'} due today`,
        subtitle: 'Scheduled for today',
        to: '/dashboard',
      })
    }
  } else if (data?.role === 'teacher') {
    if (data.counts.needs_attention > 0) {
      alerts.push({
        id: 'attention',
        title: `${data.counts.needs_attention} training record${data.counts.needs_attention === 1 ? '' : 's'} need attention`,
        subtitle: 'No diary entry for working days',
        to: '/dashboard',
      })
    }
    if (data.counts.waiting_for_training > 0) {
      alerts.push({
        id: 'waiting',
        title: `${data.counts.waiting_for_training} subject${data.counts.waiting_for_training === 1 ? '' : 's'} waiting to start`,
        subtitle: 'Ready to start remedial training',
        to: '/training',
      })
    }
  }

  return (
    <div
      className="relative"
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label="Notifications"
        onClick={() => setOpen((prev) => !prev)}
        className="relative inline-flex size-9 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Bell className="size-4" aria-hidden="true" />
        {alerts.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
            {alerts.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-72 overflow-hidden rounded-xl border bg-popover shadow-lg">
          <div className="border-b px-3.5 py-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Notifications
          </div>
          {alerts.length === 0 ? (
            <p className="px-3.5 py-4 text-sm text-muted-foreground">All caught up. No alerts right now.</p>
          ) : (
            <div className="divide-y">
              {alerts.map((alert) => (
                <Link
                  key={alert.id}
                  to={alert.to}
                  onClick={() => setOpen(false)}
                  className="block px-3.5 py-2.5 transition-colors hover:bg-muted/60"
                >
                  <p className="text-sm font-medium text-foreground">{alert.title}</p>
                  <p className="text-xs text-muted-foreground">{alert.subtitle}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Navy side menu on computers; a navy top bar and a bottom bar on phones. */
export default function AppShell() {
  const me = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const signOut = useMutation({
    mutationFn: logout,
    onSettled: () => {
      queryClient.clear()
      navigate('/login', { replace: true })
    },
  })

  const user = me.data
  if (!user) return null
  const items = navItems.filter((item) => item.roles.includes(user.role))

  return (
    <div className="min-h-svh md:flex">
      <aside className="sticky top-0 hidden h-svh w-62 shrink-0 flex-col gap-1 overflow-y-auto bg-sidebar p-3.5 text-sidebar-foreground md:flex">
        <Link to="/dashboard" className="mb-4 flex items-center gap-3 rounded-lg px-2 py-1 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <BrandLogo size={44} />
          <span>
            <span className="block font-bold text-white">Markaz IHRAM</span>
            <span className="block text-xs">Programme portal</span>
          </span>
        </Link>

        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                isActive ? 'bg-sidebar-primary text-sidebar-primary-foreground' : 'hover:bg-white/10 hover:text-white',
              )
            }
          >
            <item.icon className="size-[18px]" aria-hidden="true" />
            {item.label}
          </NavLink>
        ))}

        <div className="mt-auto space-y-2 border-t border-sidebar-border px-2 pt-3.5">
          <Link to="/profile" className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
            <Avatar name={user.name} photoUrl={user.photo_url} className="size-10" textClass="text-sm" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-white">{user.name}</span>
              <span className="block truncate text-xs">{roleLabels[user.role]}</span>
            </span>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-sidebar-foreground hover:bg-white/10 hover:text-white"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending}
          >
            <LogOut aria-hidden="true" />
            Log out
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        <header className="flex items-center gap-3 bg-sidebar px-4 py-2.5 text-sidebar-foreground md:hidden">
          <BrandLogo size={36} />
          <p className="font-bold whitespace-nowrap text-white">Markaz IHRAM</p>
          <Link to="/profile" aria-label="Your profile" className="ml-auto rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
            <Avatar name={user.name} photoUrl={user.photo_url} className="size-9" textClass="text-sm" />
          </Link>
          <Button
            variant="ghost"
            size="sm"
            className="text-sidebar-foreground hover:bg-white/10 hover:text-white"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending}
          >
            Log out
          </Button>
        </header>
        <header className="hidden items-center justify-between gap-4 border-b bg-card px-8 py-2.5 md:flex">
          <GlobalSearch role={user.role} />
          <div className="flex items-center gap-3">
            <IndiaClock />
            <NotificationBell />

          <div className="group relative">
            <button
              type="button"
              className="flex items-center gap-2 rounded-full border bg-background py-1 pr-3 pl-1.5 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Avatar name={user.name} photoUrl={user.photo_url} className="size-7" textClass="text-xs" />
              <span className="leading-tight">
                <span className="block text-sm font-medium text-foreground">{user.name}</span>
                <span className="block text-[11px] text-muted-foreground">{roleLabels[user.role]}</span>
              </span>
              <ChevronDown className="size-3.5 text-muted-foreground transition-transform group-hover:rotate-180" aria-hidden="true" />
            </button>

            <div className="invisible absolute right-0 z-30 w-44 pt-2 opacity-0 transition-all group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
              <div className="overflow-hidden rounded-xl border bg-popover p-1 shadow-lg">
                <Link
                  to="/profile"
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted"
                >
                  <UserIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                  Profile
                </Link>
                <button
                  type="button"
                  onClick={() => signOut.mutate()}
                  disabled={signOut.isPending}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  Log out
                </button>
              </div>
            </div>
          </div>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            aria-label={item.label}
            className={({ isActive }) =>
              cn(
                'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] font-medium',
                isActive ? 'text-primary' : 'text-muted-foreground',
              )
            }
          >
            <item.icon className="size-5" aria-hidden="true" />
            <span className="max-w-full truncate">{item.shortLabel ?? item.label}</span>
          </NavLink>
        ))}
      </nav>
      <IdleTimeout />
    </div>
  )
}
