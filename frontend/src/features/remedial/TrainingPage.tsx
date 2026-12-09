import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowLeft, CheckCircle2, Download, Flag, Printer, Trash2 } from 'lucide-react'
import { useRouteKey, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate, todayInIndia } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import ConfirmDialog from '@/components/ConfirmDialog'
import FormField from '@/components/FormField'
import ReasonDialog from '@/components/ReasonDialog'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { completeTraining, deleteTraining, discontinueTraining, getTraining, reopenTraining, type Training } from './api'
import { SubjectPill, TrainingStatusPill } from './components'
import Diary from './Diary'
import NarrativeForm, { type FieldDef } from './NarrativeForm'
import SignaturePad, { type SignaturePadHandle } from './SignaturePad'
import Signatures, { textToSignatureBlob } from './Signatures'
import { isLanguage, subjectLabels } from './options'
import { downloadTrainingPdf } from './trainingPdf'

const registrationFields = (language: boolean): FieldDef[] => [
  { name: 'started_on', label: 'Date of admission', date: true },
  { name: 'diagnosis', label: 'Diagnosis', rows: 4 },
  { name: 'complaints_at_registration', label: 'Complaints presented at the time of registration', rows: 4 },
  { name: 'therapies_administered', label: 'Therapies administered', rows: 4 },
  { name: 'improvements', label: 'Improvements', rows: 4 },
  ...(language
    ? ([
        { name: 'baseline_reading', label: 'Reading (day of registration)' },
        { name: 'baseline_copying', label: 'Copying (day of registration)' },
        { name: 'baseline_writing', label: 'Writing (day of registration)' },
      ] as FieldDef[])
    : ([{ name: 'baseline_notes', label: 'Assessment on the day of registration', rows: 5 }] as FieldDef[])),
]

const closingFields = (language: boolean): FieldDef[] => [
  ...(language
    ? ([
        { name: 'final_reading', label: 'Reading (post-remedial report, last day)' },
        { name: 'final_copying', label: 'Copying (post-remedial report, last day)' },
        { name: 'final_writing', label: 'Writing (post-remedial report, last day)' },
      ] as FieldDef[])
    : ([{ name: 'final_notes', label: 'Post-remedial report on the last day', rows: 5 }] as FieldDef[])),
  { name: 'remarks', label: 'Remarks', rows: 4 },
  { name: 'parent_feedback', label: 'Feedback from the parent', rows: 4 },
]

/** One training record (/training/:id): the paper Training Record, filled in on screen. */
export default function TrainingPage() {
  const canonicalSlugRef = useRef<string | null>(null)
  const id = useRouteKey(useParams().id, canonicalSlugRef)
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const me = useMe()
  const isAdmin = me.data?.role === 'admin'
  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [acceptOpen, setAcceptOpen] = useState(false)
  const [adminSignerName, setAdminSignerName] = useState('')
  const [signMode, setSignMode] = useState<'type' | 'draw'>('type')
  const [signError, setSignError] = useState<string | null>(null)
  const adminPad = useRef<SignaturePadHandle>(null)
  const [discontinuing, setDiscontinuing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const recordKey = ['remedial', 'training-record', id]
  const query = useQuery({ queryKey: recordKey, queryFn: () => getTraining(id) })

  /** Keep the page in step with the server, and refresh the lists that show this record. */
  const changed = (training: Training) => {
    queryClient.setQueryData(recordKey, training)
    void queryClient.invalidateQueries({
      queryKey: ['remedial'],
      predicate: (q) => q.queryKey[1] !== 'training-record',
    })
  }

  const complete = useMutation({
    mutationFn: (payload?: { signer_name: string; signature: Blob }) => completeTraining(query.data?.id ?? Number(id), payload),
    onSuccess: (training) => {
      changed(training)
      setAcceptOpen(false)
      setSignError(null)
      setNotice(
        training.status === 'review'
          ? 'Submitted for admin review. Waiting for the admin to accept and sign.'
          : 'Training completed. The diary and reports are now locked.',
      )
    },
    onError: (e) => {
      if (acceptOpen) setSignError(getErrorMessage(e))
      else setError(getErrorMessage(e))
    },
    onSettled: () => setConfirming(false),
  })

  const openAdminAccept = () => {
    setAdminSignerName(me.data?.name ?? '')
    setSignMode('type')
    setSignError(null)
    setAcceptOpen(true)
  }

  const submitAdminAccept = async () => {
    setSignError(null)
    const trimmed = adminSignerName.trim()
    if (!trimmed) return setSignError('Enter your name to sign.')
    const signature = signMode === 'type' ? await textToSignatureBlob(trimmed) : await adminPad.current?.toBlob()
    if (!signature) return setSignError('Draw the signature in the box first.')
    complete.mutate({ signer_name: trimmed, signature })
  }

  const reopen = useMutation({
    mutationFn: () => reopenTraining(query.data?.id ?? Number(id)),
    onSuccess: (training) => {
      changed(training)
      setNotice('Training reopened.')
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const discontinue = useMutation({
    mutationFn: (reason: string) => discontinueTraining(query.data?.id ?? Number(id), reason),
    onSuccess: (training) => {
      changed(training)
      setDiscontinuing(false)
      setNotice('Training discontinued.')
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: (reason: string) => deleteTraining(query.data?.id ?? Number(id), reason),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['remedial'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      navigate('/training', { state: { notice: 'Training record deleted.' } })
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const canonicalSlug = query.data ? withSlug(query.data.id, `${query.data.student.reg_no}-${query.data.subject}`) : null
  canonicalSlugRef.current = canonicalSlug
  usePageTitle(query.data ? `${query.data.student.reg_no} · ${subjectLabels[query.data.subject]}` : null)
  useCanonicalPath(canonicalSlug ? `/training/${canonicalSlug}` : null)

  if (query.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (query.isError) return <ErrorNotice>{getErrorMessage(query.error)}</ErrorNotice>

  const training = query.data
  const isReview = training.status === 'review'
  const isCompleted = training.status === 'completed'
  const isDiscontinued = training.status === 'discontinued'
  const readOnly = isReview || isCompleted || isDiscontinued
  const language = isLanguage(training.subject)

  const initials =
    training.student.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'S'

  const today = todayInIndia()
  const diaryCount = training.days.length
  const lastEntryDate = diaryCount > 0 ? training.days[diaryCount - 1].entry_date : null
  const writtenToday = training.days.some((d) => d.entry_date === today)
  const registrationSaved = Boolean(
    training.diagnosis ||
      training.complaints_at_registration ||
      training.therapies_administered ||
      training.improvements ||
      training.baseline_reading ||
      training.baseline_copying ||
      training.baseline_writing ||
      training.baseline_notes,
  )
  const summarySaved = Boolean(
    training.final_reading ||
      training.final_copying ||
      training.final_writing ||
      training.final_notes ||
      training.remarks ||
      training.parent_feedback,
  )
  const signedCount = Number(Boolean(training.signatures.remediator)) + Number(Boolean(training.signatures.parent))

  const tocItems = [
    { id: 'section-registration', step: 1, label: 'Registration', status: registrationSaved ? 'Saved' : 'Not started' },
    { id: 'section-diary', step: 2, label: 'Therapeutic diary', status: `${diaryCount} ${diaryCount === 1 ? 'day' : 'days'}` },
    { id: 'section-summary', step: 3, label: 'Summary and final report', status: summarySaved ? 'Saved' : 'Not started' },
    { id: 'section-signatures', step: 4, label: 'Signatures', status: `${signedCount} of 2` },
    ...(!readOnly ? [{ id: 'section-finish', step: 5, label: 'Finish the training', status: '' }] : []),
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/training" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Training
        </Link>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" aria-label="Download PDF" onClick={() => downloadTrainingPdf(training)}>
            <Download aria-hidden="true" />
            Save
          </Button>
          <Link to={`/training/${training.id}/print`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <Printer aria-hidden="true" />
            Print
          </Link>
        </div>
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <div className="grid items-start gap-6 lg:grid-cols-[290px_1fr]">
        <aside className="space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
          <div className="space-y-4 rounded-xl border bg-card p-5 shadow-xs">
            <div className="flex items-center gap-3.5">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-base font-semibold text-primary">
                {initials}
              </span>
              <div className="min-w-0 space-y-1.5">
                <h1 className="text-lg font-semibold leading-tight tracking-tight">{training.student.name}</h1>
                <div className="flex flex-wrap items-center gap-1.5">
                  <SubjectPill subject={training.subject} />
                  <TrainingStatusPill status={training.status} />
                </div>
              </div>
            </div>

            <dl className="space-y-1.5 border-t pt-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Reg. No</dt>
                <dd className="font-mono font-medium text-foreground">{training.student.reg_no}</dd>
              </div>
              {training.teacher && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Teacher</dt>
                  <dd className="text-right font-medium text-foreground">{training.teacher.name}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Started</dt>
                <dd className="text-right font-medium text-foreground">{formatDate(training.started_on)}</dd>
              </div>
              {training.completed_at && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Completed</dt>
                  <dd className="text-right font-medium text-foreground">{formatDateTime(training.completed_at)}</dd>
                </div>
              )}
            </dl>

            <div className="border-t pt-3">
              <Link to={`/assessments/${training.assessment_id}`} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                View the assessment <span aria-hidden="true">→</span>
              </Link>
            </div>

            <div className={isAdmin ? 'grid grid-cols-2 gap-2' : ''}>
              <Link
                to={`/training/${training.id}/print`}
                className={cn(buttonVariants({ variant: 'outline', size: 'sm', className: 'w-full' }))}
              >
                <Download aria-hidden="true" />
                Save as PDF
              </Link>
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
          </div>

          <div className="rounded-xl border bg-card p-5 shadow-xs space-y-2.5">
            <h2 className="text-sm font-semibold">Today</h2>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {diaryCount > 0 ? (
                  <>
                    {diaryCount} {diaryCount === 1 ? 'diary day' : 'diary days'} · last entry{' '}
                    {lastEntryDate === today ? 'today' : formatDate(lastEntryDate)}
                  </>
                ) : (
                  'No diary entries yet'
                )}
              </p>
              {writtenToday && (
                <span className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-primary">
                  Written today
                </span>
              )}
            </div>
          </div>

          <div className="rounded-xl border bg-card p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-semibold">On this page</h2>
            <nav aria-label="On this page" className="space-y-1">
              {tocItems.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-muted/60"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                        item.step <= 2 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {item.step}
                    </span>
                    <span className="truncate font-medium text-foreground">{item.label}</span>
                  </span>
                  {item.status && <span className="shrink-0 text-muted-foreground">{item.status}</span>}
                </a>
              ))}
            </nav>
          </div>
        </aside>

        <div className="space-y-6">
          {isReview && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              <span>
                {isAdmin
                  ? 'Submitted for review. Accept with your signature to complete, or reopen for changes.'
                  : 'Submitted for admin review. Waiting for the admin to accept and sign.'}
              </span>
              {isAdmin && (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" disabled={complete.isPending || reopen.isPending} onClick={openAdminAccept}>
                    Accept & complete
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={reopen.isPending} onClick={() => { setError(null); reopen.mutate() }}>
                    Reopen
                  </Button>
                </div>
              )}
            </div>
          )}

          {isCompleted && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900">
              <span>
                This training is completed, so the diary and reports cannot be changed.
                {training.signatures.chief_remediator && ` Approved by ${training.signatures.chief_remediator.signer_name}.`}
                {!isAdmin && ' The admin can reopen it.'}
              </span>
              {isAdmin && (
                <Button type="button" variant="outline" size="sm" disabled={reopen.isPending} onClick={() => { setError(null); reopen.mutate() }}>
                  Reopen
                </Button>
              )}
            </div>
          )}

          {isDiscontinued && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted p-3 text-sm text-foreground">
              <span>
                Discontinued on {formatDateTime(training.discontinued_at) ?? '—'} · Reason: {training.discontinued_reason ?? '—'}
              </span>
              {isAdmin && (
                <Button type="button" variant="outline" size="sm" disabled={reopen.isPending} onClick={() => { setError(null); reopen.mutate() }}>
                  Reopen
                </Button>
              )}
            </div>
          )}

          <div id="section-registration">
            <NarrativeForm
              training={training}
              title="Registration"
              hint="The assessment on the day of registration starts as a copy of the assessment's findings."
              fields={registrationFields(language)}
              readOnly={readOnly}
              onSaved={changed}
            />
          </div>

          <div id="section-diary">
            <Diary training={training} readOnly={readOnly} onChange={changed} />
          </div>

          <div id="section-summary">
            <NarrativeForm
              training={training}
              title="Summary and final report"
              fields={closingFields(language)}
              readOnly={readOnly}
              onSaved={changed}
            />
          </div>

          <div id="section-signatures">
            <Signatures training={training} isAdmin={isAdmin} onChange={changed} />
          </div>

          {!readOnly && (
            <section id="section-finish" className="space-y-3 rounded-xl border border-dashed bg-card p-5">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">Finish the training</h2>
                <p className="text-sm text-muted-foreground">
                  Needs at least one diary day and the post-remedial report. Completing locks the diary and reports; only the admin can reopen them.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="lg"
                  disabled={complete.isPending}
                  onClick={() => {
                    setError(null)
                    if (isAdmin) openAdminAccept()
                    else setConfirming(true)
                  }}
                >
                  <CheckCircle2 aria-hidden="true" />
                  Complete training
                </Button>
                <Button type="button" variant="outline" size="lg" onClick={() => { setError(null); setDiscontinuing(true) }}>
                  <Flag aria-hidden="true" />
                  Discontinue
                </Button>
              </div>
            </section>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Submit for admin review?"
        description="The diary and reports will be locked while the admin reviews and signs off to complete the training."
        confirmLabel="Submit for review"
        onConfirm={() => complete.mutate(undefined)}
        onClose={() => setConfirming(false)}
      />

      <Dialog.Root open={acceptOpen} onOpenChange={(next) => !next && !complete.isPending && setAcceptOpen(false)}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] animate-in fade-in-0" />
          <Dialog.Viewport className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
            <Dialog.Popup className="w-full max-w-md space-y-4 rounded-xl border bg-background p-5 shadow-xl outline-none animate-in fade-in-0 zoom-in-95">
              <div className="space-y-1">
                <Dialog.Title className="text-lg font-semibold">Accept & complete training</Dialog.Title>
                <Dialog.Description className="text-sm text-muted-foreground">
                  Sign as admin to approve and complete this training record.
                </Dialog.Description>
              </div>
              {signError && <ErrorNotice>{signError}</ErrorNotice>}
              <FormField label="Admin name" htmlFor="admin-accept-signer">
                <Input
                  id="admin-accept-signer"
                  value={adminSignerName}
                  onChange={(e) => setAdminSignerName(e.target.value)}
                />
              </FormField>
              <div className="flex gap-1.5" role="group" aria-label="Admin signature method">
                <button
                  type="button"
                  onClick={() => setSignMode('type')}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                    signMode === 'type' ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  Type name
                </button>
                <button
                  type="button"
                  onClick={() => setSignMode('draw')}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                    signMode === 'draw' ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  Draw
                </button>
              </div>
              {signMode === 'type' ? (
                <div className="flex min-h-20 items-center justify-center rounded-lg border bg-white px-4 py-3 text-center">
                  <span className={cn('font-serif text-2xl italic', adminSignerName.trim() ? 'text-slate-900' : 'text-muted-foreground/50')}>
                    {adminSignerName.trim() || 'Typed signature preview'}
                  </span>
                </div>
              ) : (
                <SignaturePad ref={adminPad} label="Admin signature" />
              )}
              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" size="lg" disabled={complete.isPending} onClick={() => setAcceptOpen(false)}>
                  Cancel
                </Button>
                <Button type="button" size="lg" disabled={complete.isPending} onClick={() => void submitAdminAccept()}>
                  {complete.isPending ? 'Completing…' : 'Accept & complete'}
                </Button>
              </div>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>

      <ReasonDialog
        open={discontinuing}
        title="Discontinue this training?"
        description="The training will be locked and removed from the active list. Only the admin can reopen it."
        confirmLabel="Discontinue"
        pending={discontinue.isPending}
        error={discontinue.isError ? getErrorMessage(discontinue.error) : null}
        onConfirm={(reason) => discontinue.mutate(reason)}
        onClose={() => setDiscontinuing(false)}
      />

      <ReasonDialog
        open={deleting}
        title={`Delete ${training.student.reg_no}?`}
        description="This training record will be hidden from all lists and can be restored from Deleted records."
        confirmLabel="Delete"
        destructive
        pending={remove.isPending}
        error={remove.isError ? getErrorMessage(remove.error) : null}
        onConfirm={(reason) => remove.mutate(reason)}
        onClose={() => setDeleting(false)}
      />
    </div>
  )
}
