import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ClipboardCheck, Download, Plus, Search } from 'lucide-react'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate } from '@/lib/dates'
import { genderLabels } from '@/features/counseling/options'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Input } from '@/components/ui/input'
import { selectClass } from '@/components/FormField'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { downloadExport } from '@/features/exports/download'
import { listAssessments, listTeachers, type AssessmentFilters } from './api'
import { SubjectPill } from './components'

/** The assessments: a teacher's own students', or everyone's for the admin. */
export default function AssessmentListPage() {
  usePageTitle('Assessments')
  const location = useLocation()
  const notice = (location.state as { notice?: string } | null)?.notice
  const me = useMe()
  const isAdmin = me.data?.role === 'admin'
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<AssessmentFilters>({ q: '', teacher_id: '', page: 1 })
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const handleExport = async () => {
    setExporting(true)
    setExportError(null)
    try {
      await downloadExport('remedial-students', filters)
    } catch (e) {
      setExportError(e instanceof Error ? e.message : getErrorMessage(e))
    } finally {
      setExporting(false)
    }
  }

  // Search as you type, after a short pause.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => (current.q === search.trim() ? current : { ...current, q: search.trim(), page: 1 }))
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const assessments = useQuery({
    queryKey: ['remedial', 'assessments', filters],
    queryFn: () => listAssessments(filters),
    placeholderData: keepPreviousData,
  })
  const teachers = useQuery({ queryKey: ['remedial', 'teachers'], queryFn: listTeachers, enabled: isAdmin })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
            <ClipboardCheck className="size-[22px]" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Assessments</h1>
            <p className="text-sm text-muted-foreground">
              The first step: find out which subjects a student needs remedial in.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="lg" disabled={exporting} onClick={handleExport}>
            <Download aria-hidden="true" />
            {exporting ? 'Preparing…' : 'Export to Excel'}
          </Button>
          <Link to="/assessments/new" className={buttonVariants({ size: 'lg' })}>
            <Plus aria-hidden="true" />
            New assessment
          </Link>
        </div>
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {exportError && <ErrorNotice>{exportError}</ErrorNotice>}

      <div className="rounded-xl border bg-card p-3 shadow-xs">
        <div className={isAdmin ? 'grid gap-2.5 sm:grid-cols-[1fr_auto]' : undefined}>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              placeholder="Search name, phone or Reg. No"
              aria-label="Search assessments"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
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

      {assessments.isPending ? (
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground shadow-xs">Loading…</div>
      ) : assessments.isError ? (
        <ErrorNotice>{getErrorMessage(assessments.error)}</ErrorNotice>
      ) : (
        <>
          {assessments.data.data.length === 0 ? (
            <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground shadow-xs">
              {filters.q || filters.teacher_id
                ? 'No assessments match these filters.'
                : 'No assessments yet. Use New assessment to record the first one.'}
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {assessments.data.data.map((a) => (
                <li key={a.id}>
                  <Link
                    to={`/assessments/${a.id}`}
                    className="flex h-full flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:border-primary hover:bg-accent/30 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <div>
                      <p className="font-semibold">{a.student.name}</p>
                      <p className="text-sm text-muted-foreground">
                        <span className="font-mono text-xs">{a.student.reg_no}</span> · {genderLabels[a.student.gender]}, {a.student.age}
                      </p>
                    </div>
                    <p className="text-sm">
                      <span className="text-muted-foreground">Interview </span>
                      {formatDate(a.assessed_on)}
                      {isAdmin && a.teacher && <span className="text-muted-foreground"> · {a.teacher.name}</span>}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {a.remedial.length === 0 ? (
                        <span className="text-xs text-muted-foreground">No remedial needed</span>
                      ) : (
                        <>
                          <span className="text-xs text-muted-foreground">Needs remedial:</span>
                          {a.remedial.map((r) => (
                            <SubjectPill key={r.subject} subject={r.subject} tone={r.training_id ? 'default' : 'attention'} />
                          ))}
                        </>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {assessments.data.meta.total === 0
                ? 'No assessments'
                : `${assessments.data.meta.from}–${assessments.data.meta.to} of ${assessments.data.meta.total}`}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={filters.page <= 1} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}>
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={filters.page >= assessments.data.meta.last_page}
                onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
