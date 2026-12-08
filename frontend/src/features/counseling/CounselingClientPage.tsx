import { useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowLeft, CalendarClock, CheckCircle2, Download, Eye, Pencil, Plus, Printer, RotateCcw, Trash2, X } from 'lucide-react'
import { useRouteKey, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate, todayInIndia } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import ConfirmDialog from '@/components/ConfirmDialog'
import ReasonDialog from '@/components/ReasonDialog'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { deleteClient, getClient, listSessions, rescheduleFollowup, setClientStatus, type Client } from './api'
import { downloadCounselingPdf } from './counselingPdf'
import { addDays } from './followups'
import { FamilyTreeView } from './FamilyTree'
import { FollowupBadge, SessionsSection } from './Sessions'
import { caseHistorySections, caseStatusLabels, consentByLabels, genderLabels, maritalStatusLabels } from './options'

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm whitespace-pre-wrap">{children === null || children === '' ? '—' : children}</dd>
    </div>
  )
}

function ClientDetailsModal({ client: c, open, onClose }: { client: Client; open: boolean; onClose: () => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] animate-in fade-in-0" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <Dialog.Popup className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl outline-none animate-in fade-in-0 zoom-in-95">
            <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
              <div>
                <Dialog.Title className="text-lg font-semibold">{c.name}</Dialog.Title>
                <p className="text-sm text-muted-foreground">
                  {c.file_no} · {caseStatusLabels[c.status]} · Psychologist: {c.psychologist.name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link to={`/counseling/${c.id}/edit`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                  Edit
                </Link>
                <Dialog.Close render={<Button type="button" variant="ghost" size="icon" aria-label="Close details" />}>
                  <X className="size-4" />
                </Dialog.Close>
              </div>
            </div>

            <div className="space-y-5 overflow-y-auto p-5">
              <section className="space-y-3 rounded-lg border p-4">
                <h2 className="font-semibold">Personal details</h2>
                <dl className="grid gap-3 sm:grid-cols-3">
                  <Detail label="Date">{formatDate(c.enrolled_on)}</Detail>
                  <Detail label="Gender">{genderLabels[c.gender]}</Detail>
                  <Detail label="Age">{c.age}</Detail>
                  <Detail label="Informant name">{c.informant_name}</Detail>
                  <Detail label="Contact number">{c.phone}</Detail>
                  <Detail label="Marital status">{c.marital_status ? maritalStatusLabels[c.marital_status] : null}</Detail>
                  <div className="sm:col-span-3">
                    <Detail label="Residential address">{c.address}</Detail>
                  </div>
                  <Detail label="Religion">{c.religion}</Detail>
                  <Detail label="Education">{c.education}</Detail>
                  <Detail label="Occupation">{c.occupation}</Detail>
                </dl>
              </section>

              <section className="space-y-3 rounded-lg border p-4">
                <h2 className="font-semibold">Family</h2>
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Detail label="Income / month">{c.family_income === null ? null : `₹${c.family_income.toLocaleString('en-IN')}`}</Detail>
                  <Detail label="Family size">{c.family_size}</Detail>
                  <Detail label="Adults">{c.adults}</Detail>
                  <Detail label="Children">{c.children}</Detail>
                </dl>
              </section>

              {caseHistorySections.map((section) => (
                <section key={section.title} className="space-y-3 rounded-lg border p-4">
                  <h2 className="font-semibold">{section.title}</h2>
                  {'familyTree' in section && (
                    <FamilyTreeView tree={c.family_tree} clientName={c.name} clientGender={c.gender} maritalStatus={c.marital_status} />
                  )}
                  <dl className="space-y-3">
                    {section.fields.map((field) => (
                      <Detail key={field.name} label={field.label}>
                        {c[field.name]}
                      </Detail>
                    ))}
                    {section.title === 'Informant, diagnosis and plan' && <Detail label="Referred to">{c.referred_to}</Detail>}
                  </dl>
                </section>
              ))}

              <section className="space-y-2 rounded-lg border p-4">
                <h2 className="font-semibold">Consent</h2>
                <p className="text-sm">
                  Given by {consentByLabels[c.consent_by].toLowerCase()}, {c.consent_name}, on {formatDateTime(c.consent_at)}.
                </p>
              </section>
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** A client's counseling sessions, with their full enrolment details in a top modal. */
export default function CounselingClientPage() {
  const params = useParams()
  const canonicalSlugRef = useRef<string | null>(null)
  const id = useRouteKey(params.id, canonicalSlugRef)
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const me = useMe()
  const isAdmin = me.data?.role === 'admin'
  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null)
  const [error, setError] = useState<string | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [closingCase, setClosingCase] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [savingPdf, setSavingPdf] = useState(false)
  const [rescheduleOpen, setRescheduleOpen] = useState(() => searchParams.get('reschedule') === '1')
  const [followupDate, setFollowupDate] = useState('')
  const [followupReason, setFollowupReason] = useState('')
  const [followupError, setFollowupError] = useState<string | null>(null)

  const client = useQuery({
    queryKey: ['counseling', 'client', id],
    queryFn: () => getClient(id),
  })

  const canonicalSlug = client.data ? withSlug(client.data.id, client.data.file_no) : null
  canonicalSlugRef.current = canonicalSlug
  usePageTitle(client.data?.file_no)
  useCanonicalPath(canonicalSlug ? `/counseling/${canonicalSlug}` : null)

  const openReschedule = (currentNext: string | null) => {
    const today = todayInIndia()
    setFollowupDate(currentNext && currentNext >= today ? currentNext : addDays(today, 7))
    setFollowupReason('')
    setFollowupError(null)
    setRescheduleOpen(true)
  }

  const closeReschedule = () => {
    setRescheduleOpen(false)
    setFollowupError(null)
    if (searchParams.get('reschedule') === '1') {
      const next = new URLSearchParams(searchParams)
      next.delete('reschedule')
      setSearchParams(next, { replace: true })
    }
  }

  const rescheduleMutation = useMutation({
    mutationFn: (input: { next_followup_on: string; reason?: string }) => rescheduleFollowup(client.data?.id ?? Number(id), input),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['counseling', 'client', id], updated)
      await queryClient.invalidateQueries({ queryKey: ['counseling'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      closeReschedule()
      setError(null)
      setNotice(`Next follow-up moved to ${formatDate(updated.next_followup_on) ?? updated.next_followup_on}.`)
    },
    onError: (e) => {
      const fields = getFieldErrors(e)
      const first = fields ? Object.values(fields)[0]?.[0] : null
      setFollowupError(first ?? getErrorMessage(e))
    },
  })

  const statusMutation = useMutation({
    mutationFn: (status: 'active' | 'closed') => setClientStatus(client.data?.id ?? Number(id), status),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['counseling', 'client', id], updated)
      await queryClient.invalidateQueries({ queryKey: ['counseling'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setError(null)
      setNotice(updated.status === 'closed' ? 'Case closed.' : 'Case reopened.')
    },
    onError: (e) => setError(getErrorMessage(e)),
    onSettled: () => setClosingCase(false),
  })

  const deleteMutation = useMutation({
    mutationFn: (reason: string) => deleteClient(client.data?.id ?? Number(id), reason),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['counseling'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      navigate('/counseling', { state: { notice: 'Client deleted.' } })
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  if (client.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (client.isError) return <ErrorNotice>{getErrorMessage(client.error)}</ErrorNotice>

  const c = client.data

  const initials = c.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'C'

  const nextFollowupDate = c.next_followup_on ? new Date(`${c.next_followup_on}T00:00:00`) : null
  const followupMonth = nextFollowupDate ? nextFollowupDate.toLocaleDateString('en-US', { month: 'short' }).toUpperCase() : ''
  const followupDay = nextFollowupDate ? String(nextFollowupDate.getDate()) : ''
  const followupFull = nextFollowupDate
    ? nextFollowupDate.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
    : ''

  const handleDownloadPdf = async () => {
    setSavingPdf(true)
    try {
      const sessions = await queryClient.fetchQuery({
        queryKey: ['counseling', 'sessions', c.id],
        queryFn: () => listSessions(c.id),
      })
      downloadCounselingPdf(c, sessions)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSavingPdf(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/counseling" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Counseling clients
        </Link>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Download PDF"
            disabled={savingPdf}
            onClick={() => void handleDownloadPdf()}
          >
            <Download aria-hidden="true" />
            {savingPdf ? 'Saving…' : 'Save'}
          </Button>
          <Link to={`/counseling/${c.id}/print`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <Printer aria-hidden="true" />
            Print
          </Link>
        </div>
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <div className="grid items-start gap-6 lg:grid-cols-[290px_1fr]">
        <aside className="space-y-5">
          <div className="rounded-xl border bg-card p-5 shadow-xs space-y-4">
            <div className="flex items-start gap-3.5">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-base font-semibold text-primary">
                {initials}
              </span>
              <div className="min-w-0 space-y-1">
                <h1 className="text-lg font-semibold leading-tight tracking-tight">{c.name}</h1>
                <div>
                  <span
                    className={
                      c.status === 'active'
                        ? 'inline-block rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800'
                        : 'inline-block rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground'
                    }
                  >
                    {caseStatusLabels[c.status]}
                  </span>
                </div>
                <p className="font-mono text-xs text-muted-foreground">{c.file_no}</p>
                <p className="text-xs text-muted-foreground">Psychologist: {c.psychologist.name}</p>
              </div>
            </div>

            <Link
              to={`/counseling/${c.id}/sessions/new`}
              className={buttonVariants({ size: 'lg', className: 'w-full' })}
            >
              <Plus aria-hidden="true" />
              {c.sessions_count === 0 ? 'Write Day 1' : `Add Day ${c.sessions_count + 1}`}
            </Link>

            <div className="grid grid-cols-2 gap-2">
              <Link to={`/counseling/${c.id}/edit`} className={buttonVariants({ variant: 'outline', size: 'sm', className: 'w-full' })}>
                <Pencil aria-hidden="true" />
                Edit
              </Link>
              <Link to={`/counseling/${c.id}/print`} className={buttonVariants({ variant: 'outline', size: 'sm', className: 'w-full' })}>
                <Download aria-hidden="true" />
                Save as PDF
              </Link>
              <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setDetailsOpen(true)}>
                <Eye aria-hidden="true" />
                View details
              </Button>
              {c.status === 'active' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  disabled={statusMutation.isPending}
                  onClick={() => setClosingCase(true)}
                >
                  <CheckCircle2 aria-hidden="true" />
                  Close case
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  disabled={statusMutation.isPending}
                  onClick={() => statusMutation.mutate('active')}
                >
                  <RotateCcw aria-hidden="true" />
                  Reopen case
                </Button>
              )}
            </div>

            {isAdmin && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setDeleting(true)}
              >
                <Trash2 aria-hidden="true" />
                Delete
              </Button>
            )}
          </div>

          <div className="rounded-xl border bg-card p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-semibold">Next follow-up</h2>
            {c.status === 'active' && c.next_followup_on ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-muted/70 py-1.5 text-center">
                    <span className="text-[10px] font-semibold tracking-wider text-muted-foreground">{followupMonth}</span>
                    <span className="text-lg font-bold leading-tight">{followupDay}</span>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium leading-snug">{followupFull}</p>
                    <FollowupBadge next={c.next_followup_on} />
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => openReschedule(c.next_followup_on)}
                >
                  <CalendarClock aria-hidden="true" />
                  Reschedule
                </Button>
              </>
            ) : c.status === 'closed' ? (
              <p className="text-sm text-muted-foreground">Case closed</p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">No follow-up planned yet</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => openReschedule(null)}
                >
                  <CalendarClock aria-hidden="true" />
                  Reschedule
                </Button>
              </>
            )}
          </div>
        </aside>

        <div className="space-y-6">
          <div className="rounded-xl border bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 pb-4">
              <h2 className="text-sm font-semibold">Client details</h2>
              <button
                type="button"
                onClick={() => setDetailsOpen(true)}
                className="text-xs font-medium text-primary hover:underline"
              >
                Family tree and consent →
              </button>
            </div>
            <dl className="grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Enrolled</dt>
                <dd className="text-sm">{formatDate(c.enrolled_on)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Gender</dt>
                <dd className="text-sm">{genderLabels[c.gender]}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Age</dt>
                <dd className="text-sm">{c.age}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Phone</dt>
                <dd className="text-sm">{c.phone || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Consent</dt>
                <dd className="text-sm">
                  {consentByLabels[c.consent_by]}, {formatDate(c.consent_at.slice(0, 10))}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Sessions</dt>
                <dd className="text-sm">
                  {c.sessions_count}
                  {c.sessions_count > 0 && c.last_activity_on ? ` · last on ${formatDate(c.last_activity_on)}` : ''}
                </dd>
              </div>
            </dl>
            <div className="mt-4 border-t pt-4">
              <dt className="text-xs text-muted-foreground">Client&apos;s report</dt>
              <dd className="mt-1 text-sm whitespace-pre-wrap">{c.client_report || '—'}</dd>
            </div>
          </div>

          <SessionsSection client={c} />
        </div>
      </div>

      <ClientDetailsModal client={c} open={detailsOpen} onClose={() => setDetailsOpen(false)} />

      <ConfirmDialog
        open={closingCase}
        title="Close this case?"
        description="Any planned follow-up date will be cleared. You can reopen the case later if needed."
        confirmLabel="Close case"
        onConfirm={() => statusMutation.mutate('closed')}
        onClose={() => setClosingCase(false)}
      />

      <ReasonDialog
        open={deleting}
        title={`Delete ${c.file_no}?`}
        description="The client will be hidden from all lists, exports and search, and can be restored from Deleted records."
        confirmLabel="Delete"
        destructive
        pending={deleteMutation.isPending}
        error={deleteMutation.isError ? getErrorMessage(deleteMutation.error) : null}
        onConfirm={(reason) => deleteMutation.mutate(reason)}
        onClose={() => setDeleting(false)}
      />

      <Dialog.Root open={rescheduleOpen} onOpenChange={(next) => !next && closeReschedule()}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] animate-in fade-in-0" />
          <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <Dialog.Popup className="w-full max-w-sm space-y-4 rounded-xl border bg-background p-5 shadow-xl outline-none animate-in fade-in-0 zoom-in-95">
              <div className="space-y-1">
                <Dialog.Title className="text-lg font-semibold">Reschedule follow-up</Dialog.Title>
                <Dialog.Description className="text-sm text-muted-foreground">
                  Choose a new follow-up date for {c.name}.
                </Dialog.Description>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const today = todayInIndia()
                  if (!followupDate || followupDate < today) {
                    setFollowupError('Choose today or a future date.')
                    return
                  }
                  setFollowupError(null)
                  rescheduleMutation.mutate({
                    next_followup_on: followupDate,
                    ...(followupReason.trim() ? { reason: followupReason.trim() } : {}),
                  })
                }}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="reschedule-date">Next follow-up date</Label>
                  <Input
                    id="reschedule-date"
                    type="date"
                    min={todayInIndia()}
                    value={followupDate}
                    onChange={(e) => setFollowupDate(e.target.value)}
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['In 1 week', 7],
                        ['In 2 weeks', 14],
                        ['In 1 month', 30],
                      ] as const
                    ).map(([label, days]) => (
                      <Button
                        key={label}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setFollowupDate(addDays(todayInIndia(), days))}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reschedule-reason">Reason (optional)</Label>
                  <Textarea
                    id="reschedule-reason"
                    rows={2}
                    maxLength={255}
                    value={followupReason}
                    onChange={(e) => setFollowupReason(e.target.value)}
                    placeholder="e.g. Client requested Thursday"
                  />
                </div>
                {followupError && <p className="text-sm text-destructive">{followupError}</p>}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Dialog.Close render={<Button type="button" variant="outline" size="lg" />}>Cancel</Dialog.Close>
                  <Button type="submit" size="lg" disabled={rescheduleMutation.isPending}>
                    {rescheduleMutation.isPending ? 'Saving…' : 'Save'}
                  </Button>
                </div>
              </form>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
