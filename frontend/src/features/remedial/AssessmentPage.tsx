import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getErrorMessage } from '@/lib/api'
import { formatDate } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { genderLabels } from '@/features/counseling/options'
import { Button, buttonVariants } from '@/components/ui/button'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { getAssessment, startTraining } from './api'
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
  const id = Number(useParams().id)
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const notice = (location.state as { notice?: string } | null)?.notice
  const [error, setError] = useState<string | null>(null)

  const query = useQuery({ queryKey: ['remedial', 'assessment', id], queryFn: () => getAssessment(id) })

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

  if (query.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (query.isError) return <ErrorNotice>{getErrorMessage(query.error)}</ErrorNotice>

  const a = query.data
  const s = a.student

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/assessments" className="text-sm text-muted-foreground hover:underline">
        ← Assessments
      </Link>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div>
          <h1 className="text-2xl font-semibold">{s.name}</h1>
          <p className="text-sm text-muted-foreground">
            {s.reg_no} · {genderLabels[s.gender]}, {s.age}
            {s.teacher && ` · Teacher: ${s.teacher.name}`}
          </p>
          <p className="text-sm text-muted-foreground">Interview on {formatDate(a.assessed_on)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/assessments/${a.id}/edit`} className={buttonVariants({ size: 'lg' })}>
            Edit
          </Link>
          <Link to={`/assessments/new?student=${s.id}`} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Assess again
          </Link>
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
    </div>
  )
}
