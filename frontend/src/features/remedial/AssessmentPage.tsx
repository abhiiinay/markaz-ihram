import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowLeft, Pencil, RotateCcw, Trash2, UserCog } from 'lucide-react'
import { parseId, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { genderLabels } from '@/features/counseling/options'
import { Button, buttonVariants } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { selectClass } from '@/components/FormField'
import ReasonDialog from '@/components/ReasonDialog'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { assignStudent, deleteStudent, getAssessment, listTeachers, startTraining } from './api'
import { Answer, Row, Section, TrainingStatusPill } from './components'
import { isLanguage, subjectLabels, subjects, type Subject } from './options'

const findings = [
  { name: 'reading', label: 'Reading' },
  { name: 'copy_writing', label: 'Copy writing' },
  { name: 'writing', label: 'Writing' },
  { name: 'current_status', label: 'Current status' },
] as const

/** One assessment, read-only (/assessments/:id): the student, the findings, and what happens next. */
export default function AssessmentPage() {
  const id = parseId(useParams().id)
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const me = useMe()
  const isAdmin = me.data?.role === 'admin'
  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null)
  const [error, setError] = useState<string | null>(null)
  const [reassignOpen, setReassignOpen] = useState(false)
  const [teacherId, setTeacherId] = useState('')
  const [deleting, setDeleting] = useState(false)

  const query = useQuery({ queryKey: ['remedial', 'assessment', id], queryFn: () => getAssessment(id) })
  const teachers = useQuery({ queryKey: ['remedial', 'teachers'], queryFn: listTeachers, enabled: isAdmin })

  const reassign = useMutation({
    mutationFn: ({ studentId, nextTeacherId }: { studentId: number; nextTeacherId: number }) =>
      assignStudent(studentId, nextTeacherId),
    onSuccess: async (student) => {
      await queryClient.invalidateQueries({ queryKey: ['remedial'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setReassignOpen(false)
      setError(null)
      setNotice(`Reassigned ${student.name} to ${student.teacher?.name ?? 'teacher'}.`)
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: ({ studentId, reason }: { studentId: number; reason: string }) => deleteStudent(studentId, reason),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['remedial'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      navigate('/assessments', { state: { notice: 'Student deleted.' } })
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const start = useMutation({
    mutationFn: (subject: Subject) => startTraining(id, subject),
    onSuccess: async (training) => {
      await queryClient.invalidateQueries({ queryKey: ['remedial'] })
      navigate(`/training/${training.id}`, {
        state: { notice: `${subjectLabels[training.subject]} training started for ${training.student.name}.` },
      })
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  usePageTitle(query.data?.student.name)
  useCanonicalPath(query.data ? `/assessments/${withSlug(id, query.data.student.reg_no)}` : null)

  if (query.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (query.isError) return <ErrorNotice>{getErrorMessage(query.error)}</ErrorNotice>

  const a = query.data
  const s = a.student

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to="/assessments" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Assessments
      </Link>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-lg font-semibold text-primary">
            {s.name.trim().charAt(0).toUpperCase() || 'S'}
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{s.name}</h1>
            <p className="text-sm text-muted-foreground">
              <span className="font-mono text-xs">{s.reg_no}</span> · {genderLabels[s.gender]}, {s.age}
              {s.teacher && ` · Teacher: ${s.teacher.name}`}
            </p>
            <p className="text-sm text-muted-foreground">Interview on {formatDate(a.assessed_on)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/assessments/${a.id}/edit`} className={buttonVariants({ size: 'lg' })}>
            <Pencil aria-hidden="true" />
            Edit
          </Link>
          <Link to={`/assessments/new?student=${s.id}`} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            <RotateCcw aria-hidden="true" />
            Assess again
          </Link>
          {isAdmin && (
            <>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => {
                  setTeacherId('')
                  setReassignOpen(true)
                }}
              >
                <UserCog aria-hidden="true" />
                Reassign
              </Button>
              <Button type="button" variant="destructive" size="lg" onClick={() => setDeleting(true)}>
                <Trash2 aria-hidden="true" />
                Delete
              </Button>
            </>
          )}
        </div>
      </section>

      <Section title="Student details">
        <dl className="space-y-2">
          <Row label="Father / Guardian">{s.guardian_name}</Row>
          <Row label="Informant">{s.informant_name ?? '—'}</Row>
          <Row label="Date of birth">{formatDate(s.dob) ?? '—'}</Row>
          <Row label="Education">{s.education ?? '—'}</Row>
          <Row label="Place">{s.place ?? '—'}</Row>
          <Row label="Address">{s.address ?? '—'}</Row>
          <Row label="Contact number">{s.phone}</Row>
          <Row label="WhatsApp">{s.whatsapp_no ?? '—'}</Row>
          <Row label="Email">{s.email ?? '—'}</Row>
          <Row label="Consent">
            {s.consent_name}, {formatDateTime(s.consent_at)}
          </Row>
        </dl>
      </Section>

      <Section title="Developmental history">
        <p className="text-sm whitespace-pre-line">{a.developmental_history || '—'}</p>
      </Section>

      {subjects.map((subject) => {
        const result = a.results[subject]
        return (
          <Section key={subject} title={subjectLabels[subject]}>
            {isLanguage(subject) ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {findings.map((f) => (
                  <Answer key={f.name} label={f.label} value={result[f.name]} />
                ))}
              </div>
            ) : (
              <Answer label="Findings" value={result.current_status} />
            )}

            <div className="flex flex-wrap items-center gap-3 border-t pt-3">
              {result.needs_remedial ? (
                <>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">Needs remedial</span>
                  {result.training_id ? (
                    <>
                      {result.training_status && <TrainingStatusPill status={result.training_status} />}
                      <Link to={`/training/${result.training_id}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                        View training
                      </Link>
                    </>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={start.isPending}
                      onClick={() => {
                        setError(null)
                        start.mutate(subject)
                      }}
                    >
                      Start {subjectLabels[subject]} training
                    </Button>
                  )}
                </>
              ) : (
                <span className="text-sm text-muted-foreground">No remedial needed</span>
              )}
            </div>
          </Section>
        )
      })}

      <Section title="Impression and plan">
        <Answer label="Impression" value={a.impression} />
        <Answer label="Language for remedial" value={a.language_for_remedial} />
      </Section>

      <Dialog.Root open={reassignOpen} onOpenChange={(next) => !next && setReassignOpen(false)}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] animate-in fade-in-0" />
          <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <Dialog.Popup className="w-full max-w-sm space-y-4 rounded-xl border bg-background p-5 shadow-xl outline-none animate-in fade-in-0 zoom-in-95">
              <div className="space-y-1">
                <Dialog.Title className="text-lg font-semibold">Reassign {s.name}</Dialog.Title>
                <Dialog.Description className="text-sm text-muted-foreground">
                  Moves this student and any in-progress training to another teacher. Completed training keeps its teacher.
                </Dialog.Description>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (teacherId) reassign.mutate({ studentId: s.id, nextTeacherId: Number(teacherId) })
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="reassign-teacher">Teacher</Label>
                  <select
                    id="reassign-teacher"
                    aria-label="New teacher"
                    className={selectClass}
                    value={teacherId}
                    onChange={(e) => setTeacherId(e.target.value)}
                  >
                    <option value="">Choose a teacher…</option>
                    {teachers.data?.map((t) => (
                      <option key={t.id} value={String(t.id)} disabled={t.id === s.teacher?.id}>
                        {t.name}
                        {t.id === s.teacher?.id ? ' (current)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Dialog.Close render={<Button type="button" variant="outline" size="lg" />}>Cancel</Dialog.Close>
                  <Button type="submit" size="lg" disabled={!teacherId || reassign.isPending}>
                    {reassign.isPending ? 'Saving…' : 'Save'}
                  </Button>
                </div>
              </form>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>

      <ReasonDialog
        open={deleting}
        title={`Delete ${s.reg_no}?`}
        description="This student, their assessments and their training records will be hidden from all lists and can be restored from Deleted records."
        confirmLabel="Delete"
        destructive
        pending={remove.isPending}
        error={remove.isError ? getErrorMessage(remove.error) : null}
        onConfirm={(reason) => remove.mutate({ studentId: s.id, reason })}
        onClose={() => setDeleting(false)}
      />
    </div>
  )
}
