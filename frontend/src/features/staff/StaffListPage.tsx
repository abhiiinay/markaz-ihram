import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getErrorMessage, type Role, type User } from '@/lib/api'
import { roleLabels, useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import Avatar from '@/components/Avatar'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { selectClass } from '@/components/FormField'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { listStaff, setStaffActive, type StaffFilters } from './api'

const roles = Object.keys(roleLabels) as Role[]

export default function StaffListPage() {
  const location = useLocation()
  const notice = (location.state as { notice?: string } | null)?.notice
  const me = useMe()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<StaffFilters>({ q: '', status: '', role: '', page: 1 })

  // Search as you type, after a short pause.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => (current.q === search.trim() ? current : { ...current, q: search.trim(), page: 1 }))
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const staff = useQuery({
    queryKey: ['staff', 'list', filters],
    queryFn: () => listStaff(filters),
    placeholderData: keepPreviousData,
  })

  const toggle = useMutation({
    mutationFn: ({ user, active }: { user: User; active: boolean }) => setStaffActive(user.id, active),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['staff'] }),
    onError: (e) => setError(getErrorMessage(e)),
  })

  function changeStatus(user: User) {
    setError(null)
    if (user.is_active) {
      const ok = window.confirm(`Deactivate ${user.name}? They will be signed out and cannot log in until you activate them again.`)
      if (!ok) return
    }
    toggle.mutate({ user, active: !user.is_active })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Staff</h1>
        <Link to="/staff/new" className={buttonVariants({ size: 'lg' })}>
          Add staff
        </Link>
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <Input
          type="search"
          placeholder="Search name, email or phone"
          aria-label="Search staff"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Status"
          className={selectClass}
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value as StaffFilters['status'], page: 1 }))}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <select
          aria-label="Role"
          className={selectClass}
          value={filters.role}
          onChange={(e) => setFilters((f) => ({ ...f, role: e.target.value as StaffFilters['role'], page: 1 }))}
        >
          <option value="">All roles</option>
          {roles.map((role) => (
            <option key={role} value={role}>
              {roleLabels[role]}
            </option>
          ))}
        </select>
      </div>

      {staff.isPending ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : staff.isError ? (
        <ErrorNotice>{getErrorMessage(staff.error)}</ErrorNotice>
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="hidden px-3 py-2 font-medium sm:table-cell">Role</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Phone</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Last login</th>
                  <th className="px-3 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {staff.data.data.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                      No staff match these filters.
                    </td>
                  </tr>
                )}
                {staff.data.data.map((user) => (
                  <tr key={user.id} className="border-t">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-3">
                        <Avatar name={user.name} photoUrl={user.photo_url} />
                        <div className="min-w-0">
                          <Link to={`/staff/${user.id}`} className="font-medium hover:underline">
                            {user.name}
                          </Link>
                          <div className="truncate text-xs text-muted-foreground">{user.email}</div>
                          <div className="text-xs text-muted-foreground sm:hidden">
                            {roleLabels[user.role]}
                            {user.designation && ` · ${user.designation}`}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-3 py-2 sm:table-cell">
                      {roleLabels[user.role]}
                      {user.designation && <div className="text-xs text-muted-foreground">{user.designation}</div>}
                    </td>
                    <td className="hidden px-3 py-2 md:table-cell">{user.phone ?? '—'}</td>
                    <td className="px-3 py-2">
                      <span
                        className={
                          user.is_active
                            ? 'rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800'
                            : 'rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground'
                        }
                      >
                        {user.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="hidden px-3 py-2 lg:table-cell">{formatDateTime(user.last_login_at) ?? 'Never'}</td>
                    <td className="px-3 py-2 text-right">
                      {user.id !== me.data?.id && (
                        <Button
                          size="sm"
                          variant={user.is_active ? 'destructive' : 'outline'}
                          disabled={toggle.isPending}
                          onClick={() => changeStatus(user)}
                        >
                          {user.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {staff.data.meta.total === 0
                ? 'No staff'
                : `${staff.data.meta.from}–${staff.data.meta.to} of ${staff.data.meta.total}`}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={filters.page <= 1}
                onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={filters.page >= staff.data.meta.last_page}
                onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
