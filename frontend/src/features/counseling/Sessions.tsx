import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { CalendarClock, ClipboardList, Pencil, Plus } from 'lucide-react'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate, todayInIndia } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button-variants'
import { ErrorNotice } from '@/components/Notice'
import { listSessions, listUpcomingFollowups, type Client, type ClientSummary } from './api'
import { describeFollowup, followupState } from './followups'

/** The next follow-up, coloured by how close it is. */
export function FollowupBadge({ next }: { next: string | null }) {
  if (!next) return null
  const state = followupState(next, todayInIndia())
  return (
    <span
      className={cn(
        'print-exact inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
        state === 'overdue' && 'bg-red-100 text-red-800',
        state === 'today' && 'bg-amber-100 text-amber-900',
        (state === 'soon' || state === 'later') && 'bg-blue-100 text-blue-800',
      )}
    >
      <CalendarClock className="size-3.5" aria-hidden="true" />
      {describeFollowup(next, todayInIndia())}
    </span>
  )
}

/** The client file's counseling sessions, newest first, with Add Day N. */
export function SessionsSection({ client }: { client: Client }) {
  const sessions = useQuery({ queryKey: ['counseling', 'sessions', client.id], queryFn: () => listSessions(client.id) })
  const nextDay = (sessions.data?.[0]?.day_no ?? 0) + 1

  return (
    <section id="sessions" aria-labelledby="sessions-title" className="scroll-mt-4 overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/20 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
            <ClipboardList className="size-4" aria-hidden="true" />
          </span>
          <h2 id="sessions-title" className="font-semibold">
            Counseling sessions{' '}
            {sessions.data && sessions.data.length > 0 && <span className="text-muted-foreground">({sessions.data.length})</span>}
          </h2>
        </div>
        {sessions.data && (
          <Link to={`/counseling/${client.id}/sessions/new`} className={buttonVariants({ size: 'lg' })}>
            <Plus aria-hidden="true" />
            {nextDay === 1 ? 'Write Day 1' : `Add Day ${nextDay}`}
          </Link>
        )}
      </div>

      <div className="p-4">
        {sessions.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : sessions.isError ? (
          <ErrorNotice>{getErrorMessage(sessions.error)}</ErrorNotice>
        ) : sessions.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No sessions yet. Day 1 is the first counseling session after enrolment.
          </p>
        ) : (
          <ol className="space-y-4">
            {sessions.data.map((s) => (
              <li key={s.id} className="space-y-3 rounded-xl border bg-background/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                  <h3 className="inline-flex items-center rounded-md bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
                    Day {s.day_no}
                  </h3>
                  <span className="text-xs font-medium text-muted-foreground">DATE: {formatDate(s.held_on)}</span>
                </div>
                <p dir="auto" className="rounded-lg border bg-card px-3.5 py-2.5 text-sm whitespace-pre-line">
                  {s.notes}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-muted-foreground">
                    {s.closes_case ? (
                      <strong className="text-foreground">Case closed after this session</strong>
                    ) : (
                      <>
                        Next follow-up: <strong className="text-foreground">{formatDate(s.next_followup_on)}</strong>
                      </>
                    )}
                    {s.written_by && ` · Written by ${s.written_by.name}`}
                  </span>
                  {s.can_edit && (
                    <Link
                      to={`/counseling/${client.id}/sessions/${s.id}/edit`}
                      aria-label={`Edit Day ${s.day_no}`}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      <Pencil aria-hidden="true" />
                      Edit
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}

function FollowupRow({ client, isAdmin }: { client: ClientSummary; isAdmin: boolean }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-3 transition-colors hover:bg-accent/30">
      <div className="min-w-0">
        <Link to={`/counseling/${client.id}`} className="font-medium hover:text-primary hover:underline">
          {client.name}
        </Link>
        <span className="text-xs text-muted-foreground">
          {' '}
          · <span className="font-mono">{client.file_no}</span>
          {isAdmin && ` · ${client.psychologist.name}`}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FollowupBadge next={client.next_followup_on} />
        <Link
          to={`/counseling/${client.id}?reschedule=1`}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          Reschedule
        </Link>
      </div>
    </li>
  )
}

/** Follow-ups that are overdue or due in the next 7 days, on top of the client table. */
export function FollowupsPanel() {
  const me = useMe()
  const isAdmin = me.data?.role === 'admin'
  const upcoming = useQuery({ queryKey: ['counseling', 'followups'], queryFn: listUpcomingFollowups })

  if (upcoming.isPending || upcoming.isError) return null

  const today = todayInIndia()
  const overdue = upcoming.data.filter((c) => c.next_followup_on && followupState(c.next_followup_on, today) === 'overdue')
  const due = upcoming.data.filter((c) => !overdue.includes(c))

  return (
    <section aria-labelledby="followups-title" className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/20 px-4 py-3">
        <h2 id="followups-title" className="flex items-center gap-2.5 font-semibold">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
            <CalendarClock className="size-4" aria-hidden="true" />
          </span>
          Follow-ups due
          {overdue.length > 0 && (
            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800">{overdue.length} overdue</span>
          )}
        </h2>
      </div>
      {upcoming.data.length === 0 ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">No follow-ups are due in the next 7 days.</p>
      ) : (
        <ul className="divide-y">
          {[...overdue, ...due].map((c) => (
            <FollowupRow key={c.id} client={c} isAdmin={isAdmin} />
          ))}
        </ul>
      )}
    </section>
  )
}
