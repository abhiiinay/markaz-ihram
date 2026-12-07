import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate, } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { Button } from '@/components/ui/button'
import ConfirmDialog from '@/components/ConfirmDialog'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { completeTraining, getTraining, reopenTraining, type Training } from './api'
import { SubjectPill, TrainingStatusPill } from './components'
import Diary from './Diary'
import NarrativeForm, { type FieldDef } from './NarrativeForm'
import Signatures from './Signatures'
import { isLanguage } from './options'

const registrationFields = (language: boolean): FieldDef[] => [
  { name: 'started_on', label: 'Date of admission', date: true },
  { name: 'diagnosis', label: 'Diagnosis', rows: 4 },
  { name: 'complaints_at_registration', label: 'Complaints presented at the time of registration', rows: 4 },
  ...(language
    ? ([
        { name: 'baseline_reading', label: 'Reading (day of registration)' },
        { name: 'baseline_copying', label: 'Copying (day of registration)' },
        { name: 'baseline_writing', label: 'Writing (day of registration)' },
      ] as FieldDef[])
    : ([{ name: 'baseline_notes', label: 'Assessment on the day of registration', rows: 5 }] as FieldDef[])),
]

const closingFields = (language: boolean): FieldDef[] => [
  { name: 'therapies_administered', label: 'Therapies administered', rows: 4 },
  { name: 'improvements', label: 'Improvements', rows: 4 },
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
  const id = Number(useParams().id)
  const location = useLocation()
  const queryClient = useQueryClient()
  const me = useMe()
  const isAdmin = me.data?.role === 'admin'
  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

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
    mutationFn: () => completeTraining(id),
    onSuccess: (training) => {
      changed(training)
      setNotice('Training completed. The diary and reports are now locked.')
    },
    onError: (e) => setError(getErrorMessage(e)),
    onSettled: () => setConfirming(false),
  })

  const reopen = useMutation({
    mutationFn: () => reopenTraining(id),
    onSuccess: (training) => {
      changed(training)
      setNotice('Training reopened.')
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  if (query.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (query.isError) return <ErrorNotice>{getErrorMessage(query.error)}</ErrorNotice>

  const training = query.data
  const readOnly = training.status === 'completed'
  const language = isLanguage(training.subject)

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/training" className="text-sm text-muted-foreground hover:underline">
        ← Training
      </Link>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <section className="space-y-2 rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">{training.student.name}</h1>
          <SubjectPill subject={training.subject} />
          <TrainingStatusPill status={training.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {training.student.reg_no}
          {training.teacher && ` · Teacher: ${training.teacher.name}`} · Started {formatDate(training.started_on)}
          {training.completed_at && ` · Completed ${formatDateTime(training.completed_at)}`}
        </p>
        <Link to={`/assessments/${training.assessment_id}`} className="text-sm underline">
          View the assessment
        </Link>
      </section>

      {readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900">
          <span>This training is completed, so the diary and reports cannot be changed.{!isAdmin && ' The admin can reopen it.'}</span>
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
          <Button type="button" size="lg" disabled={complete.isPending} onClick={() => { setError(null); setConfirming(true) }}>
            Complete training
          </Button>
        </section>
      )}

      <ConfirmDialog
        open={confirming}
        title="Complete this training?"
        description="The diary and reports will be locked. Only the admin can reopen them."
        confirmLabel="Complete training"
        onConfirm={() => complete.mutate()}
        onClose={() => setConfirming(false)}
      />
    </div>
  )
}
