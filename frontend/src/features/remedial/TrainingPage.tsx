import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowLeft, Download, Trash2 } from 'lucide-react'
import { parseId, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate } from '@/lib/dates'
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
  const id = parseId(useParams().id)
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
    mutationFn: (payload?: { signer_name: string; signature: Blob }) => completeTraining(id, payload),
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
    mutationFn: () => reopenTraining(id),
    onSuccess: (training) => {
      changed(training)
      setNotice('Training reopened.')
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const discontinue = useMutation({
    mutationFn: (reason: string) => discontinueTraining(id, reason),
    onSuccess: (training) => {
      changed(training)
      setDiscontinuing(false)
      setNotice('Training discontinued.')
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: (reason: string) => deleteTraining(id, reason),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['remedial'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      navigate('/training', { state: { notice: 'Training record deleted.' } })
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  usePageTitle(query.data ? `${query.data.student.name} · ${subjectLabels[query.data.subject]}` : null)
  useCanonicalPath(query.data ? `/training/${withSlug(id, query.data.student.reg_no)}` : null)

  if (query.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (query.isError) return <ErrorNotice>{getErrorMessage(query.error)}</ErrorNotice>

  const training = query.data
  const isReview = training.status === 'review'
  const isCompleted = training.status === 'completed'
  const isDiscontinued = training.status === 'discontinued'
  const readOnly = isReview || isCompleted || isDiscontinued
  const language = isLanguage(training.subject)

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to="/training" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Training
      </Link>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border bg-card p-5 shadow-xs">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{training.student.name}</h1>
            <SubjectPill subject={training.subject} />
            <TrainingStatusPill status={training.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            <span className="font-mono text-xs">{training.student.reg_no}</span>
            {training.teacher && ` · Teacher: ${training.teacher.name}`} · Started {formatDate(training.started_on)}
            {training.completed_at && ` · Completed ${formatDateTime(training.completed_at)}`}
          </p>
          <Link to={`/assessments/${training.assessment_id}`} className="inline-block text-sm text-primary hover:underline">
            View the assessment
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/training/${training.id}/print`} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            <Download aria-hidden="true" />
            Save as PDF
          </Link>
          {isAdmin && (
            <Button type="button" variant="destructive" size="lg" onClick={() => setDeleting(true)}>
              <Trash2 aria-hidden="true" />
              Delete
            </Button>
          )}
        </div>
      </section>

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

      <NarrativeForm
        training={training}
        title="Registration"
        hint="The assessment on the day of registration starts as a copy of the assessment's findings."
        fields={registrationFields(language)}
        readOnly={readOnly}
        onSaved={changed}
      />

      <Diary training={training} readOnly={readOnly} onChange={changed} />

      <NarrativeForm
        training={training}
        title="Summary and final report"
        fields={closingFields(language)}
        readOnly={readOnly}
        onSaved={changed}
      />

      <Signatures training={training} isAdmin={isAdmin} onChange={changed} />

      {!readOnly && (
        <section className="space-y-2 rounded-xl border border-dashed p-4 sm:p-5">
          <h2 className="font-semibold">Finish the training</h2>
          <p className="text-sm text-muted-foreground">
            Needs at least one diary day and the post-remedial report. Completing locks the diary and reports; only the admin can reopen them.
          </p>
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
              Complete training
            </Button>
            <Button type="button" variant="outline" size="lg" onClick={() => { setError(null); setDiscontinuing(true) }}>
              Discontinue
            </Button>
          </div>
        </section>
      )}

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
