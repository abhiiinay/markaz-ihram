import { useCallback, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Pencil } from 'lucide-react'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { genderLabels } from '@/features/counseling/options'
import { Button } from '@/components/ui/button'
import ConfirmDialog from '@/components/ConfirmDialog'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { completeTraining, getTraining, reopenTraining, type Training } from './api'
import { SubjectPill, TrainingStatusPill } from './components'
import Diary from './Diary'
import NarrativeForm, { AdmissionDate, Answer } from './NarrativeForm'
import { Banner, BarHeading, ColonRow, CoverRow, LabelledBox, PaperPage, RoundBox, UnderlinedHeading } from './paper'
import { SignatureLine } from './Signatures'
import { isLanguage, subjectLabels } from './options'

/**
 * One training record (/training/:id), laid out like the paper Training Record,
 * page by page and in the same order:
 * cover · details and demographic data · summary · assessment on the day of
 * registration · therapeutic diary · post remedial report · remarks and
 * signatures · feedback.
 *
 * The admin opens it read-only, with Edit at the top. A teacher opens it ready
 * to fill in, and can switch to the read-only view too.
 */
export default function TrainingPage() {
  const id = Number(useParams().id)
  const location = useLocation()
  const queryClient = useQueryClient()
  const me = useMe()
  const isAdmin = me.data?.role === 'admin'
  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  // null: the default for the role (the admin views, a teacher edits).
  const [editChoice, setEditChoice] = useState<boolean | null>(null)
  const [unsaved, setUnsaved] = useState<string[]>([])
  const [leaving, setLeaving] = useState(false)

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

  const onDirtyChange = useCallback((title: string, dirty: boolean) => {
    setUnsaved((current) => {
      const has = current.includes(title)
      if (dirty === has) return current
      return dirty ? [...current, title] : current.filter((t) => t !== title)
    })
  }, [])

  const complete = useMutation({
    mutationFn: () => completeTraining(id),
    onSuccess: (training) => {
      changed(training)
      setEditChoice(false)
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
  const student = training.student
  const readOnly = training.status === 'completed'
  const editing = !readOnly && (editChoice ?? !isAdmin)
  const language = isLanguage(training.subject)
  const consultant = training.teacher?.name ?? '—'

  const stopEditing = () => (unsaved.length > 0 ? setLeaving(true) : setEditChoice(false))
  const editToggle = editing ? (
    <Button type="button" variant="outline" size="lg" onClick={stopEditing}>
      <Check aria-hidden="true" />
      Done editing
    </Button>
  ) : (
    !readOnly && (
      <Button
        type="button"
        size="lg"
        onClick={() => {
          setNotice(null)
          setEditChoice(true)
        }}
      >
        <Pencil aria-hidden="true" />
        Edit
      </Button>
    )
  )

  const formProps = { training, editing, onSaved: changed, onDirtyChange }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/training" className="text-sm text-muted-foreground hover:underline">
        ← Training
      </Link>

      <h1 className="sr-only">
        Training record: {student.name}, {subjectLabels[training.subject]}
      </h1>

      {/* Above the record: where it stands, and Edit. */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3 sm:p-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{student.reg_no}</span>
            <SubjectPill subject={training.subject} />
            <TrainingStatusPill status={training.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            Started {formatDate(training.started_on)}
            {training.completed_at && ` · Completed ${formatDateTime(training.completed_at)}`} ·{' '}
            <Link to={`/assessments/${training.assessment_id}`} className="underline">
              View the assessment
            </Link>
          </p>
        </div>
        {editToggle}
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      {editing && (
        <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
          Editing. Each page has its own Save button. Press <strong>Done editing</strong> at the top when you have finished.
        </p>
      )}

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

      {/* 01 · Cover */}
      <PaperPage page="01" label="Training Record">
        <Banner>Training Record</Banner>
        <dl className="mx-auto max-w-md space-y-1.5">
          <CoverRow label="Name">{student.name}</CoverRow>
          <CoverRow label="Language">{subjectLabels[training.subject]}</CoverRow>
        </dl>
      </PaperPage>

      {/* 02 · Name, consultant, admission, diagnosis; demographic data from the assessment */}
      <PaperPage page="02" label="Details">
        <NarrativeForm {...formProps} title="Details" names={['started_on', 'diagnosis']}>
          <RoundBox>
            <dl className="space-y-1.5">
              <ColonRow label="Name">{student.name}</ColonRow>
              <ColonRow label="Consultant">{consultant}</ColonRow>
              <ColonRow label="Date of Admission">
                <AdmissionDate training={training} />
              </ColonRow>
            </dl>
          </RoundBox>
          <RoundBox className="space-y-2">
            <p className="text-base">Diagnosis :</p>
            <Answer training={training} name="diagnosis" label="Diagnosis" plain />
          </RoundBox>
        </NarrativeForm>

        <div className="space-y-3">
          <UnderlinedHeading>Demographic Data</UnderlinedHeading>
          <dl className="space-y-1.5">
            <ColonRow label="Gender">{genderLabels[student.gender]}</ColonRow>
            <ColonRow label="Age">{student.age}</ColonRow>
            <ColonRow label="Education">{student.education ?? '—'}</ColonRow>
            <ColonRow label="Place">{student.place ?? '—'}</ColonRow>
            <ColonRow label="Father/Guardian">{student.guardian_name}</ColonRow>
            <ColonRow label="Address">{student.address ?? '—'}</ColonRow>
            <ColonRow label="Phone">{student.phone}</ColonRow>
            <ColonRow label="Whatsapp No">{student.whatsapp_no ?? '—'}</ColonRow>
            <ColonRow label="E-mail">{student.email ?? '—'}</ColonRow>
          </dl>
          <p className="text-xs text-muted-foreground">
            Taken from the assessment form.{' '}
            {editing && (
              <Link to={`/assessments/${training.assessment_id}/edit`} className="underline">
                Change these on the assessment
              </Link>
            )}
          </p>
        </div>
      </PaperPage>

      {/* 03 · Summary */}
      <PaperPage page="03" label="Summary">
        <Banner>SUMMARY</Banner>
        <NarrativeForm {...formProps} title="Summary" names={['complaints_at_registration', 'therapies_administered', 'improvements']}>
          <div className="space-y-2">
            <BarHeading>Complaints presented at the time of registration</BarHeading>
            <Answer training={training} name="complaints_at_registration" label="Complaints presented at the time of registration" minHeight="min-h-28" />
          </div>
          <div className="space-y-2">
            <BarHeading>Therapies administered</BarHeading>
            <Answer training={training} name="therapies_administered" label="Therapies administered" minHeight="min-h-28" />
          </div>
          <div className="space-y-2">
            <BarHeading>Improvements</BarHeading>
            <Answer training={training} name="improvements" label="Improvements" minHeight="min-h-28" />
          </div>
        </NarrativeForm>
      </PaperPage>

      {/* 04 · Assessment on the day of registration */}
      <PaperPage page="04" label="Assessment on the day of registration">
        <Banner>ASSESSMENT ON THE DAY OF REGISTRATION</Banner>
        <NarrativeForm
          {...formProps}
          title="Assessment"
          names={language ? ['baseline_reading', 'baseline_copying', 'baseline_writing'] : ['baseline_notes']}
        >
          {editing && (
            <p className="text-xs text-muted-foreground">Starts as a copy of the assessment's findings; change it if needed.</p>
          )}
          {language ? (
            <>
              <LabelledBox label="Reading">
                <Answer training={training} name="baseline_reading" label="Reading on the day of registration" />
              </LabelledBox>
              <LabelledBox label="Copying">
                <Answer training={training} name="baseline_copying" label="Copying on the day of registration" />
              </LabelledBox>
              <LabelledBox label="Writing">
                <Answer training={training} name="baseline_writing" label="Writing on the day of registration" />
              </LabelledBox>
            </>
          ) : (
            <Answer training={training} name="baseline_notes" label="Arithmetic on the day of registration" rows={6} minHeight="min-h-32" />
          )}
        </NarrativeForm>
      </PaperPage>

      {/* 05–12 · Therapeutic diary */}
      <PaperPage page="05–12" label="Therapeutic Diary">
        <Banner>Therapeutic Diary</Banner>
        <Diary training={training} editing={editing} onChange={changed} onDirtyChange={onDirtyChange} />
      </PaperPage>

      {/* 13 · Post remedial report on the last day */}
      <PaperPage page="13" label="Post Remedial Report on last Day">
        <Banner>Post Remedial Report on last Day</Banner>
        <NarrativeForm
          {...formProps}
          title="Post remedial report"
          names={language ? ['final_reading', 'final_copying', 'final_writing'] : ['final_notes']}
        >
          {language ? (
            <>
              <LabelledBox label="Reading">
                <Answer training={training} name="final_reading" label="Reading on the last day" />
              </LabelledBox>
              <LabelledBox label="Copying">
                <Answer training={training} name="final_copying" label="Copying on the last day" />
              </LabelledBox>
              <LabelledBox label="Writing">
                <Answer training={training} name="final_writing" label="Writing on the last day" />
              </LabelledBox>
            </>
          ) : (
            <Answer training={training} name="final_notes" label="Arithmetic on the last day" rows={6} minHeight="min-h-32" />
          )}
        </NarrativeForm>
      </PaperPage>

      {/* 14 · Remarks, the remediator's signature and the supervising authority */}
      <PaperPage page="14" label="Remarks and signatures">
        <NarrativeForm {...formProps} title="Remarks" names={['remarks']}>
          <div className="space-y-2">
            <h2 className="text-lg font-semibold">Remarks :</h2>
            <Answer training={training} name="remarks" label="Remarks" rows={6} minHeight="min-h-32" />
          </div>
        </NarrativeForm>

        <div className="grid gap-4 sm:grid-cols-2">
          <p className="text-sm sm:text-base">
            Therapist/ Remediator: <span className="font-medium">{consultant}</span>
          </p>
          <div className="space-y-1">
            <p className="text-sm font-medium">Signature:</p>
            <SignatureLine training={training} slot="remediator" isAdmin={isAdmin} editing={editing} onChange={changed} />
          </div>
        </div>

        <div className="space-y-4 border-t-2 border-foreground/80 pt-5">
          <h2 className="font-semibold">Signature of Supervising Authority</h2>
          {(
            [
              ['chief_remediator', 'Chief Remediator'],
              ['coordinator', 'Coordinator'],
              ['head_of_department', 'Head of the Department'],
            ] as const
          ).map(([slot, label]) => (
            <div key={slot} className="grid gap-1 sm:grid-cols-[12rem_1fr] sm:gap-4">
              <p className="flex justify-between text-sm sm:text-base">
                <span>{label}</span>
                <span aria-hidden="true">:</span>
              </p>
              <SignatureLine training={training} slot={slot} isAdmin={isAdmin} editing={editing} onChange={changed} />
            </div>
          ))}
        </div>
      </PaperPage>

      {/* 15 · Feedback, and the parent's name and signature */}
      <PaperPage page="15" label="Feedback">
        <NarrativeForm {...formProps} title="Feedback" names={['parent_feedback']}>
          <div className="space-y-2">
            <h2 className="text-lg font-semibold">Feedback :</h2>
            <Answer training={training} name="parent_feedback" label="Feedback" rows={6} minHeight="min-h-32" />
          </div>
        </NarrativeForm>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Name and Signature of Parent:</h2>
          <SignatureLine training={training} slot="parent" isAdmin={isAdmin} editing={editing} onChange={changed} />
        </div>
      </PaperPage>

      {editing && (
        <section className="space-y-3 rounded-xl border border-dashed p-4 sm:p-5">
          <h2 className="font-semibold">Finish the training</h2>
          <p className="text-sm text-muted-foreground">
            Needs at least one diary day and the post remedial report. Completing locks the diary and reports; only the admin can reopen them.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="lg" disabled={complete.isPending} onClick={() => { setError(null); setConfirming(true) }}>
              Complete training
            </Button>
            <Button type="button" variant="outline" size="lg" onClick={stopEditing}>
              Done editing
            </Button>
          </div>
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

      <ConfirmDialog
        open={leaving}
        title="Leave without saving?"
        description={`Some changes are not saved yet (${unsaved.join(', ')}). They will be lost.`}
        confirmLabel="Discard changes"
        destructive
        onConfirm={() => {
          setLeaving(false)
          setUnsaved([])
          setEditChoice(false)
        }}
        onClose={() => setLeaving(false)}
      />
    </div>
  )
}
