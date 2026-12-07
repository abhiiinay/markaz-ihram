import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { CalendarClock, Pencil } from 'lucide-react'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate, todayInIndia } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'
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
    <section id="sessions" aria-labelledby="sessions-title" className="scroll-mt-4 space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sessions-title" className="font-semibold">
          Counseling sessions {sessions.data && sessions.data.length > 0 && <span className="text-muted-foreground">({sessions.data.length})</span>}
        </h2>
        {sessions.data && (
          <Link to={`/counseling/${client.id}/sessions/new`} className={buttonVariants({ size: 'lg' })}>
            {nextDay === 1 ? 'Write Day 1' : `Add Day ${nextDay}`}
          </Link>
        )}
      </div>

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
            <li key={s.id} className="space-y-2">
              <div className="flex items-end justify-between gap-3 border-b-2 border-foreground/80">
                <h3 className="bg-foreground px-3 py-0.5 font-semibold text-background">Day {s.day_no}</h3>
                <span className="pb-0.5 text-sm font-medium">DATE: {formatDate(s.held_on)}</span>
              </div>
              <p dir="auto" className="rounded-sm border border-foreground/40 px-3 py-2 text-sm whitespace-pre-line">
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
    </section>
  )
}

function FollowupRow({ client, isAdmin }: { client: ClientSummary; isAdmin: boolean }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
      <div className="min-w-0">
        <Link to={`/counseling/${client.id}`} className="font-medium hover:underline">
          {client.name}
        </Link>
        <span className="text-xs text-muted-foreground">
          {' '}
          · {client.file_no}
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
    <section aria-labelledby="followups-title" className="space-y-2 rounded-lg border p-3 sm:p-4">
      <h2 id="followups-title" className="flex items-center gap-2 font-semibold">
        <CalendarClock className="size-4" aria-hidden="true" />
        Follow-ups due
        {overdue.length > 0 && (
          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">{overdue.length} overdue</span>
        )}
      </h2>
      {upcoming.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No follow-ups are due in the next 7 days.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {[...overdue, ...due].map((c) => (
            <FollowupRow key={c.id} client={c} isAdmin={isAdmin} />
          ))}
        </ul>
      )}
    </section>
  )
}
