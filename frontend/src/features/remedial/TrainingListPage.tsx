import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, CircleCheckBig, Download, Search } from 'lucide-react'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate } from '@/lib/dates'
import { genderLabels } from '@/features/counseling/options'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { selectClass } from '@/components/FormField'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { downloadExport } from '@/features/exports/download'
import { getQueue, listTeachers, listTraining, startTraining, type QueueItem, type TrainingFilters } from './api'
import { SubjectPill, TrainingStatusPill } from './components'
import { subjectLabels, subjects, trainingStatusLabels, type TrainingStatus } from './options'

const statuses: (TrainingStatus | 'all')[] = ['in_progress', 'review', 'completed', 'discontinued', 'all']

/**
 * Training: first the students waiting to start (subjects an assessment marked
 * "needs remedial"), then the training records, in progress or completed.
 * With `completed`, the same page shows only the students whose training has finished.
 */
export default function TrainingListPage({ completed = false }: { completed?: boolean }) {
  usePageTitle(completed ? 'Completed training' : 'Training')
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const notice = (location.state as { notice?: string } | null)?.notice
  const me = useMe()
  const isAdmin = me.data?.role === 'admin'
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<TrainingFilters>({ q: '', status: completed ? 'completed' : 'in_progress', subject: '', teacher_id: '', page: 1 })

  const handleExport = async () => {
    setExporting(true)
    setError(null)
    try {
      await downloadExport('training-records', filters)
    } catch (e) {
      setError(e instanceof Error ? e.message : getErrorMessage(e))
    } finally {
      setExporting(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => (current.q === search.trim() ? current : { ...current, q: search.trim(), page: 1 }))
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const queue = useQuery({ queryKey: ['remedial', 'queue'], queryFn: getQueue, enabled: !completed })
  const records = useQuery({
    queryKey: ['remedial', 'training', filters],
    queryFn: () => listTraining(filters),
    placeholderData: keepPreviousData,
  })
  const teachers = useQuery({ queryKey: ['remedial', 'teachers'], queryFn: listTeachers, enabled: isAdmin })

  const start = useMutation({
    mutationFn: (item: QueueItem) => startTraining(item.assessment_id, item.subject),
    onSuccess: async (training) => {
      await queryClient.invalidateQueries({ queryKey: ['remedial'] })
      navigate(`/training/${training.id}`, {
        state: { notice: `${subjectLabels[training.subject]} training started for ${training.student.name}.` },
      })
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
            {completed ? <CircleCheckBig className="size-[22px]" aria-hidden="true" /> : <BookOpen className="size-[22px]" aria-hidden="true" />}
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{completed ? 'Completed training' : 'Training'}</h1>
            <p className="text-sm text-muted-foreground">
              {completed
                ? 'Students whose remedial training has finished.'
                : 'Students an assessment marked as needing remedial wait here until their training is started.'}
            </p>
          </div>
        </div>
        <Button type="button" variant="outline" size="lg" disabled={exporting} onClick={handleExport}>
          <Download aria-hidden="true" />
          {exporting ? 'Preparing…' : 'Export to Excel'}
        </Button>
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      {!completed && (
      <section className="space-y-3" aria-label="Waiting to start">
        <h2 className="flex items-center gap-2 font-semibold">
          Waiting to start
          {queue.data && queue.data.length > 0 && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">{queue.data.length}</span>
          )}
        </h2>
        {queue.isPending ? (
          <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground shadow-xs">Loading…</div>
        ) : queue.isError ? (
          <ErrorNotice>{getErrorMessage(queue.error)}</ErrorNotice>
        ) : queue.data.length === 0 ? (
          <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground shadow-xs">
            Nobody is waiting. Students appear here when an assessment ticks "Needs remedial" for a subject.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {queue.data.map((item) => (
              <li key={`${item.assessment_id}-${item.subject}`} className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
                <div>
                  <Link to={`/assessments/${item.assessment_id}`} className="font-semibold hover:text-primary hover:underline">
                    {item.student.name}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    <span className="font-mono text-xs">{item.student.reg_no}</span> · {genderLabels[item.student.gender]}, {item.student.age}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Assessed {formatDate(item.assessed_on)}
                    {isAdmin && item.teacher && ` · ${item.teacher.name}`}
                  </p>
                </div>
                <div className="mt-auto flex items-center justify-between gap-2">
                  <SubjectPill subject={item.subject} tone="attention" />
                  <Button
                    type="button"
                    size="sm"
                    disabled={start.isPending}
                    onClick={() => {
                      setError(null)
                      start.mutate(item)
                    }}
                  >
                    Start training
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      )}

      <section className="space-y-3" aria-label={completed ? 'Completed training records' : 'Training records'}>
        {!completed && <h2 className="font-semibold">Training records</h2>}

        <div className="space-y-3 rounded-xl border bg-card p-3 shadow-xs">
          {!completed && (
          <div className="flex flex-wrap gap-2">
            {statuses.map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={filters.status === status}
                onClick={() => setFilters((f) => ({ ...f, status, page: 1 }))}
                className={cn(
                  'min-h-9 rounded-full border px-3 text-sm font-medium transition-colors',
                  filters.status === status ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted',
                )}
              >
                {status === 'all' ? 'All' : trainingStatusLabels[status]}
              </button>
            ))}
          </div>
          )}

          <div className={isAdmin ? 'grid gap-2.5 sm:grid-cols-[1fr_auto_auto]' : 'grid gap-2.5 sm:grid-cols-[1fr_auto]'}>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                placeholder="Search name or Reg. No"
                aria-label="Search training"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              aria-label="Subject"
              className={selectClass}
              value={filters.subject}
              onChange={(e) => setFilters((f) => ({ ...f, subject: e.target.value as TrainingFilters['subject'], page: 1 }))}
            >
              <option value="">All subjects</option>
              {subjects.map((subject) => (
                <option key={subject} value={subject}>
                  {subjectLabels[subject]}
                </option>
              ))}
            </select>
            {isAdmin && (
              <select
                aria-label="Teacher"
                className={selectClass}
                value={filters.teacher_id}
                onChange={(e) => setFilters((f) => ({ ...f, teacher_id: e.target.value, page: 1 }))}
              >
                <option value="">All teachers</option>
                {teachers.data?.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {records.isPending ? (
          <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground shadow-xs">Loading…</div>
        ) : records.isError ? (
          <ErrorNotice>{getErrorMessage(records.error)}</ErrorNotice>
        ) : (
          <>
            {records.data.data.length === 0 ? (
              <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground shadow-xs">
                {completed
                  ? 'No completed training yet. A student appears here once their training is marked completed.'
                  : 'No training records here yet.'}
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {records.data.data.map((t) => (
                  <li key={t.id}>
                    <Link
                      to={`/training/${t.id}`}
                      className="flex h-full flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:border-primary hover:bg-accent/30 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{t.student.name}</p>
                          <p className="font-mono text-xs text-muted-foreground">{t.student.reg_no}</p>
                        </div>
                        <TrainingStatusPill status={t.status} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <SubjectPill subject={t.subject} />
                        <span className="text-sm text-muted-foreground">
                          {t.days_count === 0 ? 'No diary days yet' : `${t.days_count} diary ${t.days_count === 1 ? 'day' : 'days'}`}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Started {formatDate(t.started_on)}
                        {completed && t.completed_at && ` · Completed ${formatDate(t.completed_at.slice(0, 10))}`}
                        {!completed && t.last_entry_on && ` · Last entry ${formatDate(t.last_entry_on)}`}
                        {isAdmin && t.teacher && ` · ${t.teacher.name}`}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>
                {records.data.meta.total === 0 ? 'No records' : `${records.data.meta.from}–${records.data.meta.to} of ${records.data.meta.total}`}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={filters.page <= 1} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}>
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filters.page >= records.data.meta.last_page}
                  onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
