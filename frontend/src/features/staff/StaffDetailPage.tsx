import { useState, type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Mail, Pencil, Phone } from 'lucide-react'
import { getErrorMessage } from '@/lib/api'
import { roleLabels, useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import Avatar from '@/components/Avatar'
import ConfirmDialog from '@/components/ConfirmDialog'
import StatusPill from '@/components/StatusPill'
import { Button, buttonVariants } from '@/components/ui/button'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { getStaff, sendStaffPasswordReset, setStaffActive } from './api'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  )
}

const empty = <span className="text-muted-foreground">Not added</span>

/** Everything about one staff member (/staff/:id). Editing is a separate page. */
export default function StaffDetailPage() {
  const id = Number(useParams().id)
  const location = useLocation()
  const state = location.state as { notice?: string; error?: string } | null
  const me = useMe()
  const queryClient = useQueryClient()
  const [notice, setNotice] = useState<string | null>(state?.notice ?? null)
  const [error, setError] = useState<string | null>(state?.error ?? null)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const staff = useQuery({ queryKey: ['staff', 'detail', id], queryFn: () => getStaff(id) })

  const toggleActive = useMutation({
    mutationFn: (active: boolean) => setStaffActive(id, active),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['staff', 'detail', id], updated)
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      setNotice(updated.is_active ? 'Account activated.' : 'Account deactivated. They have been signed out everywhere.')
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const resetLink = useMutation({
    mutationFn: () => sendStaffPasswordReset(id),
    onSuccess: (message) => setNotice(message),
    onError: (e) => setError(getErrorMessage(e)),
  })

  if (staff.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (staff.isError) return <ErrorNotice>{getErrorMessage(staff.error)}</ErrorNotice>

  const user = staff.data
  const isSelf = me.data?.id === user.id

  function changeStatus() {
    setNotice(null)
    setError(null)
    // Activating is harmless. Deactivating signs them out, so it asks first.
    if (user.is_active) return setConfirmOpen(true)
    toggleActive.mutate(true)
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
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
      <Link to="/staff" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Staff
      </Link>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <div className="flex flex-col items-center gap-4 rounded-xl border bg-card p-6 text-center sm:flex-row sm:text-left">
        <Avatar name={user.name} photoUrl={user.photo_url} className="size-24" textClass="text-3xl" />
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-2xl font-semibold">{user.name}</h1>
          <p className="text-muted-foreground">
            {roleLabels[user.role]}
            {user.designation && ` · ${user.designation}`}
          </p>
          <div className="pt-1">
            <StatusPill active={user.is_active} />
          </div>
        </div>
        <Link to={`/staff/${user.id}/edit`} className={buttonVariants({ size: 'lg' })}>
          <Pencil aria-hidden="true" />
          Edit
        </Link>
      </div>

      <Section title="Contact">
        <dl className="space-y-2">
          <Row label="Email">
            <span className="inline-flex items-center gap-2">
              <Mail className="size-3.5 text-muted-foreground" aria-hidden="true" />
              {user.email}
            </span>
          </Row>
          <Row label="Phone">
            {user.phone ? (
              <span className="inline-flex items-center gap-2">
                <Phone className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {user.phone}
              </span>
            ) : (
              empty
            )}
          </Row>
        </dl>
      </Section>

      <Section title="Professional details">
        <dl className="space-y-2">
          <Row label="Role">{roleLabels[user.role]}</Row>
          <Row label="Designation">{user.designation ?? empty}</Row>
          {user.role === 'psychologist' && <Row label="RCI CRR No">{user.rci_crr_no ?? empty}</Row>}
        </dl>
      </Section>

      <Section title="Qualifications">
        {user.qualifications.length === 0 ? (
          <p className="text-sm text-muted-foreground">None added.</p>
        ) : (
          <ul className="space-y-2">
            {user.qualifications.map((q, i) => (
              <li key={i} className="rounded-lg bg-muted/40 px-3 py-2 text-sm">
                <div className="font-medium">{q.degree}</div>
                <div className="text-muted-foreground">
                  {q.institution} · {q.year}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Work history">
        {user.work_history.length === 0 ? (
          <p className="text-sm text-muted-foreground">None added.</p>
        ) : (
          <ul className="space-y-2">
            {user.work_history.map((job, i) => (
              <li key={i} className="rounded-lg bg-muted/40 px-3 py-2 text-sm">
                <div className="font-medium">{job.role}</div>
                <div className="text-muted-foreground">
                  {job.organisation} · {job.from_year} – {job.to_year ?? 'Present'}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Languages">
        {user.languages.length === 0 ? (
          <p className="text-sm text-muted-foreground">None added.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {user.languages.map((language) => (
              <li key={language} className="rounded-full border px-3 py-1 text-sm">
                {language}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Account">
        <dl className="space-y-2">
          <Row label="Status">{user.is_active ? 'Active' : 'Inactive'}</Row>
          <Row label="Last login">{formatDateTime(user.last_login_at) ?? 'Never'}</Row>
          <Row label="Created">{formatDateTime(user.created_at) ?? '—'}</Row>
        </dl>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            disabled={resetLink.isPending}
            onClick={() => {
              setNotice(null)
              setError(null)
              resetLink.mutate()
            }}
          >
            Send password reset link
          </Button>
          {!isSelf && (
            <Button
              type="button"
              variant={user.is_active ? 'destructive' : 'outline'}
              disabled={toggleActive.isPending}
              onClick={changeStatus}
            >
              {user.is_active ? 'Deactivate' : 'Activate'}
            </Button>
          )}
        </div>
      </Section>
    </div>
  )
}
