import { useState } from 'react'
import { Link } from 'react-router'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { History } from 'lucide-react'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { formatDateTime } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { selectClass } from '@/components/FormField'
import { ErrorNotice } from '@/components/Notice'
import { listActivity, type ActivityFilters, type ActivityKind, type ActivityLine } from './api'

const kinds: { value: ActivityKind | ''; label: string }[] = [
  { value: '', label: 'Everything' },
  { value: 'logins', label: 'Logins and logouts' },
  { value: 'failed_logins', label: 'Failed logins' },
  { value: 'staff', label: 'Staff accounts' },
  { value: 'counseling', label: 'Counseling' },
  { value: 'remedial', label: 'Remedial' },
]

const recordLinks = { staff: '/staff', counseling: '/counseling', assessment: '/assessments', training: '/training' } as const

function Record({ line }: { line: ActivityLine }) {
  if (!line.record) return null
  return (
    <Link to={`${recordLinks[line.record.type]}/${line.record.id}`} className="text-xs text-muted-foreground hover:underline">
      Open {line.record.label}
    </Link>
  )
}

/** Who did what, when, on which record. Read-only: nobody can change the log. */
export default function ActivityPage() {
  usePageTitle('Activity')
  const [filters, setFilters] = useState<ActivityFilters>({ kind: '', user: '', from: '', to: '', page: 1 })
  const set = (change: Partial<ActivityFilters>) => setFilters((f) => ({ ...f, ...change, page: change.page ?? 1 }))

  const activity = useQuery({
    queryKey: ['activity', filters],
    queryFn: () => listActivity(filters),
    placeholderData: keepPreviousData,
  })
  const dateError = activity.isError ? getFieldErrors(activity.error)?.to?.[0] : undefined
  const filtered = filters.kind || filters.user || filters.from || filters.to

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
          <History className="size-[22px]" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Activity log</h1>
          <p className="text-sm text-muted-foreground">
            Logins, failed logins, staff changes, counseling and remedial records, newest first. Nobody can edit or delete it.
          </p>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-3 shadow-xs">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto]">
          <select aria-label="What" className={selectClass} value={filters.kind} onChange={(e) => set({ kind: e.target.value as ActivityKind | '' })}>
            {kinds.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
          <select aria-label="Who" className={selectClass} value={filters.user} onChange={(e) => set({ user: e.target.value })}>
            <option value="">Everyone</option>
            {activity.data?.people.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>
          <Input type="date" aria-label="From" value={filters.from} onChange={(e) => set({ from: e.target.value })} />
          <Input type="date" aria-label="To" value={filters.to} onChange={(e) => set({ to: e.target.value })} />
        </div>
      </div>

      {activity.isPending ? (
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground shadow-xs">Loading…</div>
      ) : activity.isError ? (
        <ErrorNotice>{dateError ?? getErrorMessage(activity.error)}</ErrorNotice>
      ) : (
        <>
          {activity.data.data.length === 0 ? (
            <p className="rounded-xl border bg-card px-4 py-8 text-center text-sm text-muted-foreground shadow-xs">
              {filtered ? 'Nothing matches these filters.' : 'Nothing has been logged yet.'}
            </p>
          ) : (
            <ol className="divide-y rounded-xl border bg-card shadow-xs">
              {activity.data.data.map((line) => (
                <li key={line.id} className="grid gap-1 px-4 py-3 text-sm transition-colors hover:bg-accent/25 sm:grid-cols-[10rem_12rem_1fr] sm:gap-3">
                  <time dateTime={line.at} className="text-xs text-muted-foreground sm:pt-0.5 sm:text-sm">
                    {formatDateTime(line.at)}
                  </time>
                  <span className={line.who ? 'font-medium' : 'text-muted-foreground'}>{line.who?.name ?? (line.log === 'auth' ? 'Not logged in' : 'System')}</span>
                  <div className="min-w-0 space-y-0.5">
                    <p className={line.event === 'login_failed' ? 'text-red-700' : undefined}>{line.summary}</p>
                    {line.details.map((detail) => (
                      <p key={detail} className="text-xs break-words text-muted-foreground">
                        {detail}
                      </p>
                    ))}
                    <div className="flex flex-wrap gap-x-3">
                      <Record line={line} />
                      {line.ip && <span className="text-xs text-muted-foreground">IP {line.ip}</span>}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}

          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {activity.data.meta.total === 0
                ? 'No entries'
                : `${activity.data.meta.from}–${activity.data.meta.to} of ${activity.data.meta.total}`}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={filters.page <= 1} onClick={() => set({ page: filters.page - 1 })}>
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={filters.page >= activity.data.meta.last_page}
                onClick={() => set({ page: filters.page + 1 })}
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
