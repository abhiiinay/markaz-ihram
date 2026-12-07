
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { logout, type Role } from '@/lib/api'
import { roleLabels, useMe } from '@/lib/auth'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import IdleTimeout from '@/components/IdleTimeout'

type NavItem = { to: string; label: string; roles: Role[]; end?: boolean }

const navItems: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', roles: ['admin', 'psychologist', 'teacher'], end: true },
  { to: '/staff', label: 'Staff', roles: ['admin'] },
  { to: '/counseling', label: 'Counseling', roles: ['admin', 'psychologist'] },
  { to: '/assessments', label: 'Assessments', roles: ['admin', 'teacher'] },
  { to: '/training', label: 'Training', roles: ['admin', 'teacher'] },
  { to: '/activity', label: 'Activity', roles: ['admin'] },
  { to: '/deleted', label: 'Deleted records', roles: ['admin'] },
  { to: '/settings', label: 'Settings', roles: ['admin'] },
]

/** Side menu on computers, bottom bar on phones. */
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
      <aside className="hidden w-56 shrink-0 flex-col gap-1 border-r p-4 md:flex">
        <p className="mb-4 px-3 font-semibold">Markaz IHRAM</p>
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'rounded-lg px-3 py-2 text-sm font-medium',
                isActive ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted',
              )
            }
          >
            {item.label}
          </NavLink>
        ))}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        <header className="flex items-center gap-3 border-b px-4 py-3">
          <p className="shrink-0 font-semibold whitespace-nowrap md:hidden">Markaz IHRAM</p>
           <Link to="/profile" className="ml-auto truncate text-sm text-muted-foreground hover:text-foreground hover:underline">
            {user.name} · {roleLabels[user.role]}
          </Link>
          <Button variant="outline" size="sm" onClick={() => signOut.mutate()} disabled={signOut.isPending}>
            Log out
          </Button>
        </header>
        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 flex border-t bg-background md:hidden">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'flex-1 py-4 text-center text-xs font-medium',
                isActive ? 'text-foreground' : 'text-muted-foreground',
              )
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
      <IdleTimeout />
    </div>
  )
}
