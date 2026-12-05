import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, Pencil, Phone } from 'lucide-react'
import { getErrorMessage, type Role, type User } from '@/lib/api'
import { roleLabels, useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import ConfirmDialog from '@/components/ConfirmDialog'
import StatusPill from '@/components/StatusPill'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { getStaffCounts, listStaff, setStaffActive, type StaffFilters } from './api'

const roles = Object.keys(roleLabels) as Role[]

/** A filter chip with a headcount, such as "Active 8". Pressing it again clears the filter. */
function CountPill({
  label,
  count,
  selected,
  onClick,
}: {
  label: string
  count: number | undefined
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors',
        selected
          ? 'border-primary bg-primary text-primary-foreground'
          : 'bg-background text-foreground hover:bg-muted',
      )}
    >
      {label}
      <span
        className={cn(
          'min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs tabular-nums',
          selected ? 'bg-primary-foreground/20' : 'bg-muted text-muted-foreground',
        )}
      >
        {count ?? '–'}
      </span>
    </button>
  )
}

export default function StaffListPage() {
  const location = useLocation()
  const notice = (location.state as { notice?: string } | null)?.notice
  const me = useMe()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  // The person the admin is about to deactivate; the modal is open while this is set.
  const [deactivating, setDeactivating] = useState<User | null>(null)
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

  const counts = useQuery({ queryKey: ['staff', 'counts'], queryFn: getStaffCounts })

  const toggle = useMutation({
    mutationFn: ({ user, active }: { user: User; active: boolean }) => setStaffActive(user.id, active),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['staff'] }),
    onError: (e) => setError(getErrorMessage(e)),
  })

  function changeStatus(user: User) {
    setError(null)
    // Activating is harmless. Deactivating signs them out, so it asks first.
    if (user.is_active) return setDeactivating(user)
    toggle.mutate({ user, active: true })
  }

  const setStatus = (status: StaffFilters['status']) =>
    setFilters((f) => ({ ...f, status: f.status === status ? '' : status, page: 1 }))
  const setRole = (role: StaffFilters['role']) =>
    setFilters((f) => ({ ...f, role: f.role === role ? '' : role, page: 1 }))

  return (
    <div className="space-y-4">
      <ConfirmDialog
        open={deactivating !== null}
        title={`Deactivate ${deactivating?.name ?? ''}?`}
        description="They will be signed out everywhere and cannot log in until you activate them again. Their records stay."
        confirmLabel="Deactivate"
        destructive
        onClose={() => setDeactivating(null)}
        onConfirm={() => {
          if (deactivating) toggle.mutate({ user: deactivating, active: false })
          setDeactivating(null)
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Staff</h1>
        <Link to="/staff/new" className={buttonVariants({ size: 'lg' })}>
          Add staff
        </Link>
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <div className="space-y-2" aria-label="Staff counts" role="group">
        <div className="flex flex-wrap gap-2">
          <CountPill
            label="All staff"
            count={counts.data?.total}
            selected={filters.status === '' && filters.role === ''}
            onClick={() => setFilters((f) => ({ ...f, status: '', role: '', page: 1 }))}
          />
          <CountPill
            label="Active"
            count={counts.data?.active}
            selected={filters.status === 'active'}
            onClick={() => setStatus('active')}
          />
          <CountPill
            label="Inactive"
            count={counts.data?.inactive}
            selected={filters.status === 'inactive'}
            onClick={() => setStatus('inactive')}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {roles.map((role) => (
            <CountPill
              key={role}
              label={roleLabels[role]}
              count={counts.data?.roles[role]}
              selected={filters.role === role}
              onClick={() => setRole(role)}
            />
          ))}
        </div>
      </div>

      <Input
        type="search"
        placeholder="Search name, email or phone"
        aria-label="Search staff"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {staff.isPending ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : staff.isError ? (
        <ErrorNotice>{getErrorMessage(staff.error)}</ErrorNotice>
      ) : (
        <>
          {staff.data.data.length === 0 ? (
            <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
              No staff match these filters.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {staff.data.data.map((user) => (
                <li key={user.id}>
                  <StaffCard
                    user={user}
                    isSelf={user.id === me.data?.id}
                    busy={toggle.isPending}
                    onToggle={() => changeStatus(user)}
                  />
                </li>
              ))}
            </ul>
          )}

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

/**
 * One staff member. The whole card opens their details: the name is the link,
 * stretched over the card, and the buttons sit above it so they work on their own.
 */
function StaffCard({
  user,
  isSelf,
  busy,
  onToggle,
}: {
  user: User
  isSelf: boolean
  busy: boolean
  onToggle: () => void
}) {
  return (
    <article
      className={cn(
        'relative flex h-full flex-col gap-3 rounded-xl border bg-card p-4 transition-shadow hover:shadow-md focus-within:ring-2 focus-within:ring-ring/50',
        !user.is_active && 'bg-muted/30',
      )}
    >
      <div className="flex items-start gap-3">
        <Avatar
          name={user.name}
          photoUrl={user.photo_url}
          className={cn('size-14', !user.is_active && 'opacity-60')}
          textClass="text-base"
        />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold leading-tight">
            <Link
              to={`/staff/${user.id}`}
              className="outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']"
            >
              {user.name}
            </Link>
          </h2>
          <p className="truncate text-sm text-muted-foreground">{roleLabels[user.role]}</p>
          {user.designation && <p className="truncate text-xs text-muted-foreground">{user.designation}</p>}
        </div>
        <StatusPill active={user.is_active} />
      </div>

      <dl className="space-y-1 text-sm">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Mail className="size-3.5 shrink-0" aria-hidden="true" />
          <dt className="sr-only">Email</dt>
          <dd className="truncate">{user.email}</dd>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground">
          <Phone className="size-3.5 shrink-0" aria-hidden="true" />
          <dt className="sr-only">Phone</dt>
          <dd>{user.phone ?? '—'}</dd>
        </div>
      </dl>

      <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
        <span className="min-w-0 truncate text-xs text-muted-foreground">
          Last login: {formatDateTime(user.last_login_at) ?? 'Never'}
        </span>
        <div className="relative z-10 flex shrink-0 gap-2">
          <Link
            to={`/staff/${user.id}/edit`}
            aria-label={`Edit ${user.name}`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <Pencil aria-hidden="true" />
            Edit
          </Link>
          {!isSelf && (
            <Button
              size="sm"
              variant={user.is_active ? 'destructive' : 'outline'}
              disabled={busy}
              aria-label={`${user.is_active ? 'Deactivate' : 'Activate'} ${user.name}`}
              onClick={onToggle}
            >
              {user.is_active ? 'Deactivate' : 'Activate'}
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}
