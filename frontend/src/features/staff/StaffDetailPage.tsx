import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Ban, Calendar, KeyRound, Mail, MapPin, Pencil, Phone, Power, Trash2, User as UserIcon } from 'lucide-react'
import { useCanonicalSlug, useRouteKey, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage } from '@/lib/api'
import { roleLabels, staffGenderLabels, useMe } from '@/lib/auth'
import { calculateAge, formatDate } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import ConfirmDialog from '@/components/ConfirmDialog'
import StatusPill from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { deleteStaff, getStaff, sendStaffPasswordReset, setStaffActive, type StaffWorkload } from './api'

function WorkloadTile({ label, value, tone = 'default' }: { label: string; value: number; tone?: 'default' | 'primary' | 'danger' }) {
  return (
    <div className="rounded-lg bg-muted/45 p-3.5">
      <p
        className={cn(
          'text-2xl font-bold tabular-nums',
          tone === 'primary' && value > 0 && 'text-primary',
          tone === 'danger' && value > 0 && 'text-red-700',
        )}
      >
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

function WorkloadCard({ workload }: { workload: StaffWorkload }) {
  const lastDate = workload.role === 'teacher' ? workload.last_diary_entry_on : workload.last_session_on
  const lastLabel = workload.role === 'teacher' ? 'Last diary entry' : 'Last session'

  return (
    <section className="space-y-4 rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Workload</h2>
        <span className="text-xs text-muted-foreground">
          {lastLabel}: {lastDate ? formatDate(lastDate) : 'none yet'}
        </span>
      </div>
      {workload.role === 'teacher' ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <WorkloadTile label="Students" value={workload.students} />
          <WorkloadTile label="In training" value={workload.in_training} />
          <WorkloadTile label="Waiting to start" value={workload.waiting_to_start} tone="primary" />
          <WorkloadTile label="Completed this month" value={workload.completed_this_month} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <WorkloadTile label="Active clients" value={workload.active_clients} />
          <WorkloadTile label="Overdue follow-ups" value={workload.overdue_followups} tone="danger" />
          <WorkloadTile label="Sessions this month" value={workload.sessions_this_month} />
          <WorkloadTile label="Closed cases" value={workload.closed_cases} />
        </div>
      )}
    </section>
  )
}

/** Everything about one staff member (/staff/:id). Editing is a separate page. */
export default function StaffDetailPage() {
  const params = useParams()
  const canonicalSlugRef = useRef<string | null>(null)
  const id = useRouteKey(params.id, canonicalSlugRef)
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as { notice?: string; error?: string } | null
  const me = useMe()
  const queryClient = useQueryClient()
  const [notice, setNotice] = useState<string | null>(state?.notice ?? null)
  const [error, setError] = useState<string | null>(state?.error ?? null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const staff = useQuery({ queryKey: ['staff', 'detail', id], queryFn: () => getStaff(id) })
  const slug = staff.data ? (staff.data.slug ?? withSlug(staff.data.id, staff.data.name)) : null
  useCanonicalSlug(canonicalSlugRef, slug)
  usePageTitle(staff.data?.name)
  useCanonicalPath(slug ? `/staff/${slug}` : null)

  const toggleActive = useMutation({
    mutationFn: (active: boolean) => setStaffActive(staff.data?.id ?? Number(id), active),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['staff', 'detail', id], (prev: typeof staff.data) =>
        prev ? { ...prev, ...updated } : updated,
      )
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      setNotice(updated.is_active ? 'Account activated.' : 'Account deactivated. They have been signed out everywhere.')
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const resetLink = useMutation({
    mutationFn: () => sendStaffPasswordReset(staff.data?.id ?? Number(id)),
    onSuccess: (message) => setNotice(message),
    onError: (e) => setError(getErrorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: () => deleteStaff(staff.data?.id ?? Number(id)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      navigate('/staff', { state: { notice: `Deleted ${staff.data?.name ?? 'staff account'}.` } })
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  if (staff.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (staff.isError) return <ErrorNotice>{getErrorMessage(staff.error)}</ErrorNotice>

  const user = staff.data
  const isSelf = me.data?.id === user.id
  const activity = user.recent_activity ?? []

  function changeStatus() {
    setNotice(null)
    setError(null)
    if (user.is_active) return setConfirmOpen(true)
    toggleActive.mutate(true)
  }

  return (
    <div className="space-y-5">
      <ConfirmDialog
        open={confirmOpen}
        title={`Deactivate ${user.name}?`}
        description="They will be signed out everywhere and cannot log in until you activate them again. Their records stay."
        confirmLabel="Deactivate"
        destructive
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false)
          toggleActive.mutate(false)
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        title={`Delete ${user.name}?`}
        description="This moves their staff account to Deleted records. You can restore it later."
        confirmLabel="Delete"
        destructive
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false)
          remove.mutate()
        }}
      />

      <Link to="/staff" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Staff
      </Link>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <div className="grid items-start gap-6 lg:grid-cols-[290px_1fr]">
        {/* Left sidebar column */}
        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-6 shadow-xs">
            <div className="flex flex-col items-center text-center">
              <Avatar name={user.name} photoUrl={user.photo_url} className="size-24" textClass="text-3xl" />
              <h1 className="mt-4 text-xl font-semibold">{user.name}</h1>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {user.designation || roleLabels[user.role]}
              </p>
              <div className="mt-2.5">
                <StatusPill active={user.is_active} />
              </div>
              <Link
                to={`/staff/${user.slug ?? withSlug(user.id, user.name)}/edit`}
                className={cn(buttonVariants({ size: 'lg' }), 'mt-4 w-full')}
              >
                <Pencil aria-hidden="true" />
                Edit profile
              </Link>
            </div>

            <dl className="mt-5 space-y-3 border-t pt-4 text-sm">
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Email</dt>
                  <dd className="break-all font-medium">{user.email}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Phone</dt>
                  <dd className="font-medium tabular-nums">{user.phone ?? '—'}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <UserIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Gender</dt>
                  <dd className="font-medium">{user.gender ? staffGenderLabels[user.gender] : '—'}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Calendar className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Date of birth</dt>
                  <dd className="font-medium">
                    {user.dob
                      ? `${formatDate(user.dob)}${calculateAge(user.dob) !== null ? ` (${calculateAge(user.dob)} yrs)` : ''}`
                      : '—'}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Address</dt>
                  <dd className="whitespace-pre-line font-medium">{user.address ?? '—'}</dd>
                </div>
              </div>
            </dl>
          </div>

          <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
            <h2 className="font-semibold">Account</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Last login</dt>
                <dd className="text-right font-medium">{formatDateTime(user.last_login_at) ?? 'Never'}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Created</dt>
                <dd className="text-right font-medium">{formatDateTime(user.created_at) ?? '—'}</dd>
              </div>
            </dl>
            <div className="flex flex-col gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={resetLink.isPending}
                onClick={() => {
                  setNotice(null)
                  setError(null)
                  resetLink.mutate()
                }}
              >
                <KeyRound aria-hidden="true" />
                Send password reset link
              </Button>
              {!isSelf && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    className={cn(
                      'w-full',
                      user.is_active && 'border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800',
                    )}
                    disabled={toggleActive.isPending || remove.isPending}
                    onClick={changeStatus}
                  >
                    {user.is_active ? <Ban aria-hidden="true" /> : <Power aria-hidden="true" />}
                    {user.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                    disabled={toggleActive.isPending || remove.isPending}
                    onClick={() => {
                      setNotice(null)
                      setError(null)
                      setDeleteOpen(true)
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                    Delete
                  </Button>
                </>
              )}
            </div>
          </section>
        </div>

        {/* Right content column */}
        <div className="space-y-4">
          {user.workload && <WorkloadCard workload={user.workload} />}

          <div className="grid gap-4 md:grid-cols-2">
            <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
              <h2 className="font-semibold">Professional details</h2>
              <dl className="space-y-2.5 text-sm">
                <div className="grid grid-cols-[7rem_1fr] gap-2">
                  <dt className="text-muted-foreground">Role</dt>
                  <dd className="font-medium">{roleLabels[user.role]}</dd>
                </div>
                <div className="grid grid-cols-[7rem_1fr] gap-2">
                  <dt className="text-muted-foreground">Designation</dt>
                  <dd className="font-medium">{user.designation ?? '—'}</dd>
                </div>
                {user.role === 'psychologist' && (
                  <div className="grid grid-cols-[7rem_1fr] gap-2">
                    <dt className="text-muted-foreground">RCI CRR No.</dt>
                    <dd className="font-medium">{user.rci_crr_no ?? '—'}</dd>
                  </div>
                )}
              </dl>
            </section>

            <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
              <h2 className="font-semibold">Languages</h2>
              {user.languages.length === 0 ? (
                <p className="text-sm text-muted-foreground">None recorded.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {user.languages.map((lang) => (
                    <span key={lang} className="rounded-full border bg-muted/30 px-3 py-1 text-xs font-medium">
                      {lang}
                    </span>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
              <h2 className="font-semibold">Qualifications</h2>
              {user.qualifications.length === 0 ? (
                <p className="text-sm text-muted-foreground">None recorded.</p>
              ) : (
                <ul className="space-y-2.5">
                  {user.qualifications.map((q, index) => (
                    <li key={index} className="rounded-lg bg-muted/40 p-3 text-sm">
                      <p className="font-medium">{q.degree}</p>
                      <p className="text-xs text-muted-foreground">
                        {q.institution}
                        {q.year !== null && ` · ${q.year}`}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
              <h2 className="font-semibold">Work history</h2>
              {user.work_history.length === 0 ? (
                <p className="text-sm text-muted-foreground">None recorded.</p>
              ) : (
                <ul className="space-y-2.5">
                  {user.work_history.map((job, index) => (
                    <li key={index} className="rounded-lg bg-muted/40 p-3 text-sm">
                      <p className="font-medium">{job.role}</p>
                      <p className="text-xs text-muted-foreground">
                        {job.organisation} · {job.from_year} – {job.to_year ?? 'Present'}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Recent activity</h2>
              <Link to="/activity" className="text-xs font-medium text-primary hover:underline">
                Full activity log →
              </Link>
            </div>
            {activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recent activity yet.</p>
            ) : (
              <ul className="space-y-3">
                {activity.map((line) => (
                  <li key={line.id} className="flex items-start gap-2.5 text-sm">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">{formatDateTime(line.at)}</p>
                      <p className="text-foreground">{line.summary}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
