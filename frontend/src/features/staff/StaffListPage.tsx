import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Clock, LayoutGrid, List, Mail, MessageSquare, Pencil, Phone, Plus, Search, Trash2, UserX, Users } from 'lucide-react'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage, type User } from '@/lib/api'
import { roleLabels, staffGenderLabels, useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { withSlug } from '@/lib/slug'
import Avatar from '@/components/Avatar'
import ConfirmDialog from '@/components/ConfirmDialog'
import StatusPill from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Input } from '@/components/ui/input'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { deleteStaff, getStaffCounts, listStaff, setStaffActive, type StaffFilters } from './api'

/** Summary KPI card acting as a quick filter for the staff list. */
function CountCard({
  icon,
  count,
  label,
  subtext,
  selected,
  onClick,
}: {
  icon: React.ReactNode
  count: number | undefined
  label: string
  subtext: string
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3.5 rounded-xl border bg-card px-4 py-3.5 text-left shadow-xs transition-colors',
        selected ? 'border-primary ring-1 ring-primary/20' : 'hover:border-primary/40',
      )}
    >
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-lg',
          selected ? 'bg-accent text-primary' : 'bg-muted/60 text-muted-foreground',
        )}
      >
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-xl font-bold leading-tight tabular-nums">{count ?? '–'}</span>
        <span className="block truncate text-xs font-semibold text-foreground">{label}</span>
        <span className="block truncate text-[11px] text-muted-foreground">{subtext}</span>
      </span>
    </button>
  )
}

export default function StaffListPage() {
  usePageTitle('Staff')
  const location = useLocation()
  const notice = (location.state as { notice?: string } | null)?.notice
  const me = useMe()
  const queryClient = useQueryClient()
  const [noticeMessage, setNoticeMessage] = useState<string | null>(notice ?? null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  // The person the admin is about to deactivate; the modal is open while this is set.
  const [deactivating, setDeactivating] = useState<User | null>(null)
  const [deleting, setDeleting] = useState<User | null>(null)
  const [filters, setFilters] = useState<StaffFilters>({ q: '', status: '', role: '', page: 1 })
  const [sortBy, setSortBy] = useState<'name_asc' | 'name_desc' | 'role'>('name_asc')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')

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

  const remove = useMutation({
    mutationFn: (user: User) => deleteStaff(user.id),
    onSuccess: async (_data, user) => {
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setError(null)
      setNoticeMessage(`Deleted ${user.name}.`)
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  function changeStatus(user: User) {
    setError(null)
    // Activating is harmless. Deactivating signs them out, so it asks first.
    if (user.is_active) return setDeactivating(user)
    toggle.mutate({ user, active: true })
  }

  const sortedUsers = [...(staff.data?.data ?? [])].sort((a, b) => {
    if (sortBy === 'name_desc') return b.name.localeCompare(a.name)
    if (sortBy === 'role') return roleLabels[a.role].localeCompare(roleLabels[b.role]) || a.name.localeCompare(b.name)
    return a.name.localeCompare(b.name)
  })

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
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.name ?? ''}?`}
        description="This moves their staff account to Deleted records. You can restore it later."
        confirmLabel="Delete"
        destructive
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting)
          setDeleting(null)
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
            <Users className="size-[22px]" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Staff</h1>
            <p className="text-sm text-muted-foreground">Psychologists, teachers, and portal accounts</p>
          </div>
        </div>
        <Link to="/staff/new" className={buttonVariants({ size: 'lg' })}>
          <Plus aria-hidden="true" />
          Add staff
        </Link>
      </div>

      {noticeMessage && <SuccessNotice>{noticeMessage}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Staff counts" role="group">
        <CountCard
          icon={<Users className="size-5" aria-hidden="true" />}
          count={counts.data?.total}
          label="All staff"
          subtext={`${counts.data?.active ?? 0} active · ${counts.data?.inactive ?? 0} inactive`}
          selected={filters.role === '' && filters.status === ''}
          onClick={() => setFilters((f) => ({ ...f, role: '', status: '', page: 1 }))}
        />
        <CountCard
          icon={<MessageSquare className="size-5" aria-hidden="true" />}
          count={counts.data?.roles.psychologist}
          label="Counseling psychologists"
          subtext="Psychologists"
          selected={filters.role === 'psychologist'}
          onClick={() =>
            setFilters((f) => ({
              ...f,
              role: f.role === 'psychologist' ? '' : 'psychologist',
              status: '',
              page: 1,
            }))
          }
        />
        <CountCard
          icon={<BookOpen className="size-5" aria-hidden="true" />}
          count={counts.data?.roles.teacher}
          label="Remedial teachers"
          subtext="Teachers"
          selected={filters.role === 'teacher'}
          onClick={() =>
            setFilters((f) => ({
              ...f,
              role: f.role === 'teacher' ? '' : 'teacher',
              status: '',
              page: 1,
            }))
          }
        />
        <CountCard
          icon={<UserX className="size-5" aria-hidden="true" />}
          count={counts.data?.inactive}
          label="Inactive"
          subtext={counts.data?.inactive === 0 ? 'Nobody deactivated' : 'Deactivated accounts'}
          selected={filters.status === 'inactive' && filters.role === ''}
          onClick={() =>
            setFilters((f) => ({
              ...f,
              status: f.status === 'inactive' ? '' : 'inactive',
              role: '',
              page: 1,
            }))
          }
        />
      </div>

      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border bg-card p-3 shadow-xs">
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              placeholder="Search name, email or phone"
              aria-label="Search staff"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-sm">
            <span className="text-muted-foreground">Status</span>
            <select
              aria-label="Status"
              className="bg-transparent font-medium outline-none"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value as StaffFilters['status'], page: 1 }))}
            >
              <option value="">All ({counts.data?.total ?? '–'})</option>
              <option value="active">Active ({counts.data?.active ?? '–'})</option>
              <option value="inactive">Inactive ({counts.data?.inactive ?? '–'})</option>
            </select>
          </label>

          <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-sm">
            <span className="text-muted-foreground">Sort</span>
            <select
              aria-label="Sort"
              className="bg-transparent font-medium outline-none"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            >
              <option value="name_asc">Name A–Z</option>
              <option value="name_desc">Name Z–A</option>
              <option value="role">Role</option>
            </select>
          </label>

          <div className="inline-flex items-center rounded-lg border bg-background p-0.5" role="group" aria-label="View mode">
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              className={cn(
                'inline-flex size-8 items-center justify-center rounded-md transition-colors',
                viewMode === 'grid' ? 'bg-accent text-primary' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <LayoutGrid className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={cn(
                'inline-flex size-8 items-center justify-center rounded-md transition-colors',
                viewMode === 'list' ? 'bg-accent text-primary' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <List className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

      {staff.isPending ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : staff.isError ? (
        <ErrorNotice>{getErrorMessage(staff.error)}</ErrorNotice>
      ) : (
        <>
          {sortedUsers.length === 0 ? (
            <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
              No staff match these filters.
            </p>
          ) : viewMode === 'grid' ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(14.5rem,1fr))] gap-4">
              {sortedUsers.map((user) => (
                <li key={user.id}>
                  <StaffCard
                    user={user}
                    isSelf={user.id === me.data?.id}
                    busy={toggle.isPending || remove.isPending}
                    onToggle={() => changeStatus(user)}
                    onDelete={() => {
                      setError(null)
                      setDeleting(user)
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <div className="divide-y rounded-xl border bg-card shadow-xs">
              {sortedUsers.map((user) => {
                const isSelf = user.id === me.data?.id
                return (
                  <div key={user.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={user.name} photoUrl={user.photo_url} className="size-10" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/staff/${user.slug ?? withSlug(user.id, user.name)}`}
                            className="font-medium hover:text-primary hover:underline"
                          >
                            {user.name}
                          </Link>
                          <StatusPill active={user.is_active} />
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {roleLabels[user.role]}
                          {user.designation ? ` · ${user.designation}` : ''} · {user.email}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Link
                        to={`/staff/${user.slug ?? withSlug(user.id, user.name)}/edit`}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        <Pencil aria-hidden="true" />
                        Edit
                      </Link>
                      {!isSelf && (
                        <>
                          <Button
                            type="button"
                            variant={user.is_active ? 'destructive' : 'outline'}
                            size="sm"
                            disabled={toggle.isPending || remove.isPending}
                            onClick={() => changeStatus(user)}
                          >
                            {user.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            disabled={toggle.isPending || remove.isPending}
                            aria-label={`Delete ${user.name}`}
                            onClick={() => {
                              setError(null)
                              setDeleting(user)
                            }}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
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
 * One staff member, as a narrow, tall card: photo on top, then who they are,
 * how to reach them, and the actions. The whole card opens their details: the
 * name is the link, stretched over the card; the buttons sit above it.
 */
function StaffCard({
  user,
  isSelf,
  busy,
  onToggle,
  onDelete,
}: {
  user: User
  isSelf: boolean
  busy: boolean
  onToggle: () => void
  onDelete: () => void
}) {
  return (
    <article
      className={cn(
        'relative flex h-full min-h-[22rem] flex-col rounded-xl border bg-card transition-shadow hover:shadow-md focus-within:ring-2 focus-within:ring-ring/50',
        !user.is_active && 'bg-muted/30',
      )}
    >
      <div className="absolute top-3 right-3">
        <StatusPill active={user.is_active} />
      </div>

      <div className="flex flex-col items-center gap-1 px-4 pt-7 pb-4 text-center">
        <Avatar
          name={user.name}
          photoUrl={user.photo_url}
          className={cn('mb-2 size-20', !user.is_active && 'opacity-60')}
          textClass="text-2xl"
        />
        <h2 className="w-full truncate font-semibold leading-tight">
          <Link
            to={`/staff/${user.slug ?? withSlug(user.id, user.name)}`}
            className="outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']"
          >
            {user.name}
          </Link>
        </h2>
        <p className="w-full truncate text-sm text-muted-foreground">{roleLabels[user.role]}</p>
        {user.designation && <p className="w-full truncate text-xs text-muted-foreground">{user.designation}</p>}
        {user.gender && (
          <span className="mt-1 rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground">
            {staffGenderLabels[user.gender]}
          </span>
        )}
      </div>

      <dl className="space-y-1.5 border-t px-4 py-3 text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <Mail className="size-3.5 shrink-0" aria-hidden="true" />
          <dt className="sr-only">Email</dt>
          <dd className="truncate">{user.email}</dd>
        </div>
        <div className="flex items-center gap-2">
          <Phone className="size-3.5 shrink-0" aria-hidden="true" />
          <dt className="sr-only">Phone</dt>
          <dd>{user.phone ?? '—'}</dd>
        </div>
        <div className="flex items-center gap-2">
          <Clock className="size-3.5 shrink-0" aria-hidden="true" />
          <dt className="sr-only">Last login</dt>
          <dd className="truncate text-xs">Last login: {formatDateTime(user.last_login_at) ?? 'Never'}</dd>
        </div>
      </dl>

      <div className="relative z-10 mt-auto flex gap-2 border-t p-3">
        <Link
          to={`/staff/${user.slug ?? withSlug(user.id, user.name)}/edit`}
          aria-label={`Edit ${user.name}`}
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'flex-1')}
        >
          <Pencil aria-hidden="true" />
          Edit
        </Link>
        {!isSelf && (
          <>
            <Button
              size="sm"
              className="flex-1"
              variant={user.is_active ? 'destructive' : 'outline'}
              disabled={busy}
              aria-label={`${user.is_active ? 'Deactivate' : 'Activate'} ${user.name}`}
              onClick={onToggle}
            >
              {user.is_active ? 'Deactivate' : 'Activate'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              aria-label={`Delete ${user.name}`}
              title={`Delete ${user.name}`}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          </>
        )}
      </div>
    </article>
  )
}
