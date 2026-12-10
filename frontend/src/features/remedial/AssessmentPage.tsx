import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowLeft, BookOpen, Pencil, RotateCcw, Trash2, UserCog } from 'lucide-react'
import { useCanonicalSlug, useRouteKey, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { genderLabels } from '@/features/counseling/options'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Label } from '@/components/ui/label'
import { selectClass } from '@/components/FormField'
import ReasonDialog from '@/components/ReasonDialog'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { assignStudent, deleteStudent, getAssessment, listTeachers, startTraining } from './api'
import { Answer, TrainingStatusPill } from './components'
import { isLanguage, subjectLabels, subjects, type Subject } from './options'

const findings = [
  { name: 'reading', label: 'Reading' },
  { name: 'copy_writing', label: 'Copy writing' },
  { name: 'writing', label: 'Writing' },
  { name: 'current_status', label: 'Current status' },
] as const

/** One assessment, read-only (/assessments/:id): the student, the findings, and what happens next. */
export default function AssessmentPage() {
  const canonicalSlugRef = useRef<string | null>(null)
  const id = useRouteKey(useParams().id, canonicalSlugRef)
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
    mutationFn: (subject: Subject) => startTraining(query.data?.id ?? Number(id), subject),
    onSuccess: async (training) => {
      await queryClient.invalidateQueries({ queryKey: ['remedial'] })
      navigate(`/training/${training.id}`, {
        state: { notice: `${subjectLabels[training.subject]} training started for ${training.student.name}.` },
      })
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const canonicalSlug = query.data ? withSlug(query.data.id, query.data.student.reg_no) : null
  useCanonicalSlug(canonicalSlugRef, canonicalSlug)
  usePageTitle(query.data?.student.reg_no)
  useCanonicalPath(canonicalSlug ? `/assessments/${canonicalSlug}` : null)

  if (query.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (query.isError) return <ErrorNotice>{getErrorMessage(query.error)}</ErrorNotice>

  const a = query.data
  const s = a.student
  const initials =
    s.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'S'
  const firstPendingSubject = subjects.find((subject) => a.results[subject].needs_remedial && !a.results[subject].training_id)

  return (
    <div className="space-y-5">
      <div>
        <Link to="/assessments" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Assessments
        </Link>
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
              <div className="min-w-0 space-y-0.5">
                <h1 className="text-lg font-semibold leading-tight tracking-tight">{s.name}</h1>
                <p className="text-xs text-muted-foreground">
                  <span className="font-mono">{s.reg_no}</span> · {genderLabels[s.gender]}, {s.age}
                </p>
                {s.teacher && <p className="text-xs text-muted-foreground">Teacher: {s.teacher.name}</p>}
                <p className="text-xs text-muted-foreground">Assessed on {formatDate(a.assessed_on)}</p>
              </div>
            </div>

            <Link to={`/assessments/${a.id}/edit`} className={buttonVariants({ size: 'lg', className: 'w-full' })}>
              <Pencil aria-hidden="true" />
              Edit
            </Link>

            <div className={isAdmin ? 'grid grid-cols-2 gap-2' : ''}>
              <Link
                to={`/assessments/new?student=${s.id}`}
                className={buttonVariants({ variant: 'outline', size: 'sm', className: 'w-full' })}
              >
                <RotateCcw aria-hidden="true" />
                Assess again
              </Link>
              {isAdmin && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    setTeacherId('')
                    setReassignOpen(true)
                  }}
                >
                  <UserCog aria-hidden="true" />
                  Reassign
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
            <h2 className="text-sm font-semibold">Subjects at a glance</h2>
            <ul className="divide-y text-sm">
              {subjects.map((subject) => {
                const result = a.results[subject]
                return (
                  <li key={subject} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <span>{subjectLabels[subject]}</span>
                    {!result.needs_remedial ? (
                      <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                        No remedial
                      </span>
                    ) : result.training_id && result.training_status ? (
                      <TrainingStatusPill status={result.training_status} />
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                        Needs remedial
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
            {firstPendingSubject && (
              <Button
                type="button"
                size="lg"
                className="w-full"
                disabled={start.isPending}
                onClick={() => {
                  setError(null)
                  start.mutate(firstPendingSubject)
                }}
              >
                <BookOpen aria-hidden="true" />
                Start {subjectLabels[firstPendingSubject]} training
              </Button>
            )}
          </div>
        </aside>

        <div className="space-y-6">
          <div className="rounded-xl border bg-card p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-semibold">Student details</h2>
            <dl className="grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Father / Guardian</dt>
                <dd className="text-sm">{s.guardian_name || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Informant</dt>
                <dd className="text-sm">{s.informant_name ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Date of birth</dt>
                <dd className="text-sm">{formatDate(s.dob) ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Education</dt>
                <dd className="text-sm">{s.education ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Place</dt>
                <dd className="text-sm">{s.place ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Address</dt>
                <dd className="text-sm whitespace-pre-line">{s.address ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Contact number</dt>
                <dd className="text-sm">{s.phone || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">WhatsApp</dt>
                <dd className="text-sm">{s.whatsapp_no ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="text-sm">{s.email ?? '—'}</dd>
              </div>
            </dl>
            <div className="border-t pt-4">
              <dt className="text-xs text-muted-foreground">Consent</dt>
              <dd className="mt-0.5 text-sm">
                {s.consent_name}, {formatDateTime(s.consent_at)}
              </dd>
            </div>
          </div>

          <div className="rounded-xl border bg-card p-5 shadow-xs space-y-2">
            <h2 className="text-sm font-semibold">Developmental history</h2>
            <p className="text-sm whitespace-pre-line">{a.developmental_history || '—'}</p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {subjects.map((subject) => {
              const result = a.results[subject]
              return (
                <section
                  key={subject}
                  role="group"
                  aria-labelledby={`subject-${subject}`}
                  className="flex flex-col justify-between rounded-xl border bg-card p-5 shadow-xs space-y-4"
                >
                  <div className="space-y-3">
                    <h2 id={`subject-${subject}`} className="text-sm font-semibold">
                      {subjectLabels[subject]}
                    </h2>
                    {isLanguage(subject) ? (
                      <div className="space-y-2.5">
                        {findings.map((f) => (
                          <Answer key={f.name} label={f.label} value={result[f.name]} />
                        ))}
                      </div>
                    ) : (
                      <Answer label="Findings" value={result.current_status} />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    {result.needs_remedial ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                            Needs remedial
                          </span>
                          {result.training_id && result.training_status && <TrainingStatusPill status={result.training_status} />}
                        </div>
                        {result.training_id ? (
                          <Link
                            to={`/training/${result.training_id}`}
                            className="text-xs font-medium text-primary hover:underline"
                          >
                            View training <span aria-hidden="true">→</span>
                          </Link>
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
                            <BookOpen aria-hidden="true" />
                            Start {subjectLabels[subject]} training
                          </Button>
                        )}
                      </>
                    ) : (
                      <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                        No remedial needed
                      </span>
                    )}
                  </div>
                </section>
              )
            })}
          </div>

          <div className="rounded-xl border bg-card p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-semibold">Impression and plan</h2>
            <Answer label="Impression" value={a.impression} />
            <Answer label="Language for remedial" value={a.language_for_remedial} />
          </div>
        </div>
      </div>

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
