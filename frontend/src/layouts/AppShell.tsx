import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Dialog } from '@base-ui/react/dialog'
import { Bell, ChevronDown, Clock, LogOut, Menu, Search, User as UserIcon, X } from 'lucide-react'
import { api, logout, type Role, type User } from '@/lib/api'
import { roleLabels, useMe } from '@/lib/auth'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import BrandLogo from '@/components/BrandLogo'
import { Button } from '@/components/ui/button'
import IdleTimeout from '@/components/IdleTimeout'
import { bottomItems, isItemActive, sideItems } from './nav'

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
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-accent-foreground">
      <Clock className="size-3.5 text-primary" aria-hidden="true" />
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
    <div ref={containerRef} className="relative w-full max-w-lg">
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
          className="h-11 w-full rounded-xl border bg-muted/40 pr-3 pl-9 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:bg-background focus:ring-2 focus:ring-ring"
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

type NotificationItem = {
  id: string
  title: string
  subtitle: string
  to: string
  at: string | null
  tone: 'default' | 'warning' | 'danger' | 'success'
}

const toneDotClass: Record<NotificationItem['tone'], string> = {
  default: 'bg-primary',
  warning: 'bg-amber-500',
  danger: 'bg-red-600',
  success: 'bg-green-600',
}

function readSeenIds(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key)
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set()
  } catch {
    return new Set()
  }
}

function NotificationBell() {
  const me = useMe()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const storageKey = `markaz_notifications_seen_${me.data?.id ?? 'anon'}`
  const [seenIds, setSeenIds] = useState<Set<string>>(() => readSeenIds(storageKey))

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const notifications = useQuery({
    queryKey: ['notifications', me.data?.id],
    queryFn: async () => (await api.get<{ items: NotificationItem[] }>('/api/notifications')).data.items,
    enabled: Boolean(me.data?.id),
    staleTime: 30_000,
    refetchInterval: 60_000,
  })

  const items = notifications.data ?? []
  const unreadCount = items.filter((item) => !seenIds.has(item.id)).length

  const markAllRead = () => {
    const next = new Set(seenIds)
    for (const item of items) next.add(item.id)
    setSeenIds(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(next).slice(-100)))
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="relative inline-flex size-11 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Bell className="size-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-xl border bg-popover shadow-lg">
          <div className="flex items-center justify-between border-b px-3.5 py-2.5">
            <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Notifications
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs font-medium text-primary hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>
          {notifications.isPending ? (
            <p className="px-3.5 py-4 text-sm text-muted-foreground">Loading…</p>
          ) : items.length === 0 ? (
            <p className="px-3.5 py-4 text-sm text-muted-foreground">All caught up. No notifications right now.</p>
          ) : (
            <div className="max-h-96 divide-y overflow-y-auto">
              {items.map((item) => {
                const unread = !seenIds.has(item.id)
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    onClick={() => {
                      const next = new Set(seenIds)
                      next.add(item.id)
                      setSeenIds(next)
                      try {
                        localStorage.setItem(storageKey, JSON.stringify(Array.from(next).slice(-100)))
                      } catch {
                        // Ignore storage errors.
                      }
                      setOpen(false)
                    }}
                    className={cn(
                      'flex items-start gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-muted/60',
                      unread && 'bg-accent/30',
                    )}
                  >
                    <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', toneDotClass[item.tone])} aria-hidden="true" />
                    <div className="min-w-0">
                      <p className={cn('text-sm text-foreground', unread ? 'font-semibold' : 'font-medium')}>{item.title}</p>
                      <p className="text-xs text-muted-foreground">{item.subtitle}</p>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * The menu: brand, the links for the user's role (grouped for the admin), and
 * their profile and Log out. The sidebar on computers, a slide-in panel on phones.
 */
function SidebarNav({
  user,
  pathname,
  onNavigate,
  onClose,
  onSignOut,
  signingOut,
}: {
  user: User
  pathname: string
  onNavigate?: () => void
  onClose?: boolean
  onSignOut: () => void
  signingOut: boolean
}) {
  const items = sideItems(user.role)

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2.5">
        <Link
          to="/dashboard"
          onClick={onNavigate}
          className={cn(
            'block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
            onClose ? 'w-44' : 'w-full',
          )}
        >
          <BrandLogo wide className="w-full" />
        </Link>
        {onClose && (
          <Dialog.Close
            aria-label="Close menu"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
          >
            <X className="size-5" aria-hidden="true" />
          </Dialog.Close>
        )}
      </div>

      {user.role === 'admin' ? (
        <div className="space-y-3.5 pb-3.5">
          {items
            .filter((item) => !item.section && item.to === '/dashboard')
            .map((item) => (
              <NavLink
                key={item.to}
                onClick={onNavigate}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-10 items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                    isItemActive(item, isActive, pathname)
                      ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                      : 'hover:bg-white/10 hover:text-white',
                  )
                }
              >
                <item.icon className="size-[18px]" aria-hidden="true" />
                {item.label}
              </NavLink>
            ))}
          {items
            .reduce<{ section: string; entries: typeof items }[]>((groups, item) => {
              if (item.to === '/dashboard') return groups
              if (item.section) {
                groups.push({ section: item.section, entries: [item] })
              } else if (groups.length > 0) {
                groups[groups.length - 1].entries.push(item)
              }
              return groups
            }, [])
            .map((group) => (
              <div
                key={group.section}
                className="space-y-0.5 rounded-xl border border-white/10 bg-white/[0.04] p-1.5"
              >
                <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-semibold tracking-wider text-sidebar-foreground/60 uppercase">
                  {group.section}
                </div>
                {group.entries.map((item) => (
                  <NavLink
                    key={item.to}
                    onClick={onNavigate}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-9 items-center gap-3 rounded-[9px] px-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                        isItemActive(item, isActive, pathname)
                          ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                          : 'hover:bg-white/10 hover:text-white',
                      )
                    }
                  >
                    <item.icon className="size-[17px]" aria-hidden="true" />
                    {item.label}
                  </NavLink>
                ))}
              </div>
            ))}
        </div>
      ) : (
        items.map((item) => (
          <NavLink
            key={item.to}
            onClick={onNavigate}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                isItemActive(item, isActive, pathname)
                  ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                  : 'hover:bg-white/10 hover:text-white',
              )
            }
          >
            <item.icon className="size-[18px]" aria-hidden="true" />
            {item.label}
          </NavLink>
        ))
      )}

      <div className="mt-auto space-y-2 border-t border-sidebar-border px-2 pt-3.5">
        <Link to="/profile" onClick={onNavigate} className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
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
          onClick={onSignOut}
          disabled={signingOut}
        >
          <LogOut aria-hidden="true" />
          Log out
        </Button>
      </div>
    </>
  )
}

/** Navy side menu on computers; on phones a navy top bar with a menu button, and a bottom bar. */
export default function AppShell() {
  const me = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const signOut = useMutation({
    mutationFn: logout,
    onSettled: () => {
      queryClient.clear()
      navigate('/login', { replace: true })
    },
  })

  const user = me.data
  if (!user) return null
  const bottom = bottomItems(user.role)

  return (
    <div className="min-h-svh md:flex">
      <aside className="sticky top-0 hidden h-svh w-62 shrink-0 flex-col gap-1 overflow-y-auto bg-sidebar p-3.5 text-sidebar-foreground md:flex print:hidden">
        <SidebarNav user={user} pathname={pathname} onSignOut={() => signOut.mutate()} signingOut={signOut.isPending} />
      </aside>

      {/* Phones: the same menu slides in from the left. */}
      <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/40 animate-in fade-in-0 md:hidden" />
          <Dialog.Popup className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col gap-1 overflow-y-auto bg-sidebar p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] text-sidebar-foreground shadow-2xl outline-none animate-in slide-in-from-left duration-200 md:hidden">
            <Dialog.Title className="sr-only">Menu</Dialog.Title>
            <SidebarNav
              user={user}
              pathname={pathname}
              onClose
              onNavigate={() => setMenuOpen(false)}
              onSignOut={() => {
                setMenuOpen(false)
                signOut.mutate()
              }}
              signingOut={signOut.isPending}
            />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0 print:pb-0">
        <header className="flex items-center gap-3 bg-sidebar px-3 py-2.5 text-sidebar-foreground md:hidden print:hidden">
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
            className="flex size-10 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
          >
            <Menu className="size-6" aria-hidden="true" />
          </button>
          <Link to="/dashboard" className="flex min-w-0 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
            <BrandLogo wide className="h-9 w-auto px-2 py-1" />
          </Link>
          <Link to="/profile" aria-label="Your profile" className="ml-auto shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
            <Avatar name={user.name} photoUrl={user.photo_url} className="size-9" textClass="text-sm" />
          </Link>
        </header>
        <header className="hidden items-center justify-between gap-4 border-b bg-card px-8 py-3 md:flex print:hidden">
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
        <main className="flex-1 p-4 md:p-8 print:p-0">
          <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
        {bottom.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            aria-label={item.label}
            className={({ isActive }) =>
              cn(
                'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] font-medium',
                isItemActive(item, isActive, pathname) ? 'text-primary' : 'text-muted-foreground',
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
