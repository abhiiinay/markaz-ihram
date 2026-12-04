import { Navigate, Outlet } from 'react-router'
import type { Role } from '@/lib/api'
import { homeFor, useMe } from '@/lib/auth'

/**
 * Shows the nested routes only to a logged-in user, and only to the given roles.
 * The API checks every request too; this guard only decides what to show.
 */
export default function RequireAuth({ roles }: { roles?: Role[] }) {
  const me = useMe()

  if (me.isPending) return <p className="p-6 text-muted-foreground">Loading…</p>
  if (me.isError) return <Navigate to="/login" replace />
  if (roles && !roles.includes(me.data.role)) return <Navigate to={homeFor[me.data.role]} replace />

  return <Outlet />
}
