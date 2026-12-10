import { Link } from 'react-router'
import { BookOpen, MessageSquare, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDate, todayInIndia } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { buttonVariants } from '@/components/ui/button-variants'
import type { ActivityLine } from '@/features/activity/api'
import { SubjectPill } from '@/features/remedial/components'
import { subjectLabels } from '@/features/remedial/options'
import type { AdminDashboardData, DashboardTrainingItem, MonthDelta } from './api'
import {
  afterName,
  andMore,
  followupStatus,
  formatDayMonth,
  lastEntryText,
  lowerFirst,
  plural,
  rowClass,
  smallLabel,
  utcDate,
} from './helpers'
import { ActionTile, Card, CardTitle, Chip, DateTile, NeedsActionCard, PanelHeader, PanelStat, PanelStats, SeeAll } from './ui'

/* ---------- small helpers ---------- */

const monthShortFormat = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' })
const monthLongFormat = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'UTC' })
const istDayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
const istTimeFormat = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })

/* ---------- quick actions (shown in the page header) ---------- */

export function AdminQuickActions() {
  return (
    <div className="flex flex-wrap gap-2">
      <Link to="/counseling/new" className={cn(buttonVariants({ size: 'lg' }), 'rounded-xl px-4')}>
        <Plus aria-hidden="true" /> New client
      </Link>
      <Link to="/assessments/new" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'rounded-xl px-4')}>
        <Plus aria-hidden="true" /> New assessment
      </Link>
      <Link to="/staff/new" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'rounded-xl px-4')}>
        <Plus aria-hidden="true" /> Add staff
      </Link>
    </div>
  )
}

/* ---------- Needs action today ---------- */

function diaryLine(data: AdminDashboardData, today: string): string {
  const { training } = data
  if (!training.is_working_day) return 'Not a working day'
  if (training.not_written_today_count === 0) return 'All diaries written'

  const byStudent = new Map<number, { name: string; subjects: string[] }>()
  for (const item of training.items) {
    if (item.last_entry_on === today || item.started_on > today) continue
    const entry = byStudent.get(item.student.id) ?? { name: item.student.name, subjects: [] }
    entry.subjects.push(subjectLabels[item.subject])
    byStudent.set(item.student.id, entry)
  }
  const students = [...byStudent.values()]
  if (students.length === 0) return `${training.not_written_today_count} not written yet`
  return `${students[0].name} · ${students[0].subjects.join(', ')}${andMore(students.length - 1)}`
}

function AdminNeedsAction({ data, today }: { data: AdminDashboardData; today: string }) {
  const { followups } = data
  const overdueItems = followups.items.filter((i) => i.next_followup_on < today)
  const todayItems = followups.items.filter((i) => i.next_followup_on === today)
  const nextItem = followups.items.find((i) => i.next_followup_on > today)
  const firstWaiting = data.waiting_for_training[0]
  const waitingCount = data.counts.remedial.waiting_for_training

  const overdueLine =
    followups.overdue_count === 0
      ? 'None overdue'
      : overdueItems[0]
        ? `${overdueItems[0].name} · since ${formatDayMonth(overdueItems[0].next_followup_on)}${andMore(followups.overdue_count - 1)}`
        : `${followups.overdue_count} overdue`

  const todayLine =
    followups.today_count > 0
      ? `${todayItems[0]?.name ?? 'Due today'}${andMore(followups.today_count - 1)}`
      : nextItem
        ? `Next: ${nextItem.name}, ${formatDayMonth(nextItem.next_followup_on)}`
        : 'Nothing else this week'

  const waitingLine =
    waitingCount === 0
      ? 'No one waiting'
      : firstWaiting
        ? `${firstWaiting.student.name} · ${subjectLabels[firstWaiting.subject]}${andMore(waitingCount - 1)}`
        : `${waitingCount} waiting`

  return (
    <NeedsActionCard>
        <ActionTile
          count={followups.overdue_count}
          label={followups.overdue_count === 1 ? 'Follow-up overdue' : 'Follow-ups overdue'}
          line={overdueLine}
          to="/counseling"
          tone="red"
        />
        <ActionTile count={followups.today_count} label="Follow-ups due today" line={todayLine} to="/counseling" tone="amber" />
        <ActionTile
          count={data.training.not_written_today_count}
          label="Diaries not written today"
          line={diaryLine(data, today)}
          to="/training"
          tone="amber"
        />
        <ActionTile count={waitingCount} label="Waiting to start training" line={waitingLine} to="/training" tone="blue" />
    </NeedsActionCard>
  )
}

/* ---------- Counseling and Remedial panels ---------- */

function CounselingPanel({ data, today }: { data: AdminDashboardData; today: string }) {
  const { counseling } = data.counts
  const lost = data.lost_to_followup

  return (
    <section aria-labelledby="dash-counseling" className="overflow-hidden rounded-2xl border bg-card">
      <PanelHeader
        id="dash-counseling"
        title="Counseling"
        icon={MessageSquare}
        iconClass="bg-accent text-primary"
        link={<SeeAll to="/counseling">All clients</SeeAll>}
      />
      <PanelStats>
        <PanelStat value={counseling.active} label="Active clients" to="/counseling" />
        <PanelStat
          value={counseling.no_day_1}
          label="Day 1 not written"
          to="/counseling"
          valueClass={counseling.no_day_1 > 0 ? 'text-amber-700' : undefined}
        />
        <PanelStat value={counseling.closed} label="Closed" to="/counseling" />
      </PanelStats>

      {lost.count > 0 && (
        <section aria-labelledby="dash-lost" className="print-exact mx-5 mt-4 rounded-xl border border-red-200 bg-red-50 px-3 pt-3 pb-1">
          <h3 id="dash-lost" className="flex flex-wrap items-center gap-2 text-sm font-semibold text-red-900">
            Lost to follow-up · 14+ days overdue <Chip tone="red">{lost.count}</Chip>
          </h3>
          <ul className="mt-1 divide-y divide-red-200/70">
            {lost.items.map((item) => (
              <li key={item.client_id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                <div className="min-w-0 flex-1 basis-48">
                  <Link to={`/counseling/${item.client_id}`} className="font-semibold hover:underline">
                    {item.name}
                  </Link>
                  <p className="truncate text-[13px] text-red-900/80">
                    {item.file_no} · {item.psychologist.name}
                  </p>
                </div>
                <Chip tone="red">{`${item.days_overdue} days overdue`}</Chip>
              </li>
            ))}
          </ul>
        </section>
      )}

      <h3 className={cn(smallLabel, 'px-5 pt-4 pb-1')}>Follow-ups · overdue and next 7 days</h3>
      {data.followups.items.length === 0 ? (
        <p className="px-5 pt-1 pb-5 text-sm text-muted-foreground">No follow-ups due in the next 7 days.</p>
      ) : (
        <ul className="pb-3">
          {data.followups.items.map((item) => {
            const status = followupStatus(item.next_followup_on, today)
            return (
              <li key={item.client_id} className={cn(rowClass, 'flex-nowrap gap-x-3.5')}>
                <DateTile date={item.next_followup_on} state={status.state} />
                <div className="min-w-0 flex-1">
                  <Link to={`/counseling/${item.client_id}`} className="font-semibold hover:underline">
                    {item.name}
                  </Link>
                  <p className="truncate text-[13px] text-muted-foreground">
                    {item.file_no}
                    {item.psychologist ? ` · ${item.psychologist.name}` : ''}
                  </p>
                </div>
                <Chip tone={status.tone}>{status.text}</Chip>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function TrainingChip({ item, today, isWorkingDay }: { item: DashboardTrainingItem; today: string; isWorkingDay: boolean }) {
  if (item.needs_attention) {
    return <Chip tone="amber">{`No diary for ${item.days_since_entry} working ${plural(item.days_since_entry, 'day')}`}</Chip>
  }
  if (item.last_entry_on === today) return <Chip tone="blue">Written today</Chip>
  if (isWorkingDay && item.started_on <= today) return <Chip tone="amberSoft">No diary today</Chip>
  return null
}

function RemedialPanel({ data, today }: { data: AdminDashboardData; today: string }) {
  const { remedial } = data.counts

  return (
    <section aria-labelledby="dash-remedial" className="overflow-hidden rounded-2xl border bg-card">
      <PanelHeader
        id="dash-remedial"
        title="Remedial"
        icon={BookOpen}
        iconClass="bg-amber-50 text-amber-700"
        link={<SeeAll to="/training">All training</SeeAll>}
      />
      <PanelStats>
        <PanelStat value={remedial.students} label="Students" to="/assessments" />
        <PanelStat value={remedial.training_in_progress} label="In training" to="/training" />
        <PanelStat value={remedial.waiting_for_training} label="Waiting to start" to="/training" />
      </PanelStats>

      <h3 className={cn(smallLabel, 'px-5 pt-4 pb-1')}>Training in progress</h3>
      {data.training.items.length === 0 ? (
        <p className="px-5 pt-1 pb-3 text-sm text-muted-foreground">No training in progress.</p>
      ) : (
        <ul>
          {data.training.items.map((item) => (
            <li key={item.id} className={rowClass}>
              <div className="min-w-0 flex-1 basis-56">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link to={`/training/${item.id}`} className="font-semibold hover:underline">
                    {item.student.name}
                  </Link>
                  <SubjectPill subject={item.subject} tone="brand" />
                </div>
                <p className="text-[13px] text-muted-foreground">
                  {[
                    item.student.reg_no,
                    item.teacher?.name,
                    `${item.days_count} ${plural(item.days_count, 'diary day')}`,
                    lowerFirst(lastEntryText(item)),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <TrainingChip item={item} today={today} isWorkingDay={data.training.is_working_day} />
            </li>
          ))}
        </ul>
      )}

      <h3 className={cn(smallLabel, 'px-5 pt-4 pb-1')}>Waiting to start</h3>
      {data.waiting_for_training.length === 0 ? (
        <p className="px-5 pt-1 pb-5 text-sm text-muted-foreground">No subjects waiting to start.</p>
      ) : (
        <ul className="pb-3">
          {data.waiting_for_training.map((item) => (
            <li key={`${item.assessment_id}-${item.subject}`} className={rowClass}>
              <div className="min-w-0 flex-1 basis-56">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link to={`/assessments/${item.assessment_id}`} className="font-semibold hover:underline">
                    {item.student.name}
                  </Link>
                  <SubjectPill subject={item.subject} tone="brand" />
                </div>
                <p className="text-[13px] text-muted-foreground">
                  {[
                    item.student.reg_no,
                    item.teacher?.name,
                    item.days_waiting === 0 ? 'assessed today' : `waiting ${item.days_waiting} ${plural(item.days_waiting, 'day')}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <SeeAll to={`/assessments/${item.assessment_id}`}>Open assessment</SeeAll>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/* ---------- This month ---------- */

function DiffCell({ delta, lastMonthName }: { delta: MonthDelta; lastMonthName: string }) {
  const text = delta.diff > 0 ? `+${delta.diff}` : delta.diff < 0 ? `${delta.diff}` : 'same'
  return (
    <dd
      title={`${delta.last_month} in ${lastMonthName}`}
      className={cn(
        'w-12 text-right text-xs font-semibold tabular-nums',
        delta.diff > 0 && 'text-primary',
        delta.diff < 0 && 'text-red-700',
        delta.diff === 0 && 'text-muted-foreground',
      )}
    >
      {text}
    </dd>
  )
}

function TrendChart({ items, currentMonth }: { items: AdminDashboardData['trend_6_months']; currentMonth: string }) {
  const max = Math.max(1, ...items.flatMap((i) => [i.new_clients, i.new_students]))
  const label = `New clients and new students per month: ${items
    .map((i) => `${monthShortFormat.format(utcDate(`${i.month}-01`))} ${i.new_clients} and ${i.new_students}`)
    .join(', ')}`
  const bar = (value: number, colour: string) =>
    value > 0 ? (
      <span className={cn('print-exact w-2.5 rounded-t-sm', colour)} style={{ height: `${Math.max(4, Math.round((value / max) * 76))}px` }} />
    ) : (
      <span className="h-0.5 w-2.5 bg-border" />
    )

  return (
    <div className="mt-4">
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="print-exact size-2.5 rounded-sm bg-primary" aria-hidden="true" /> New clients
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="print-exact size-2.5 rounded-sm bg-amber-500" aria-hidden="true" /> New students
        </span>
      </div>
      <div role="img" aria-label={label} className="grid h-20 grid-cols-6 items-end gap-2 border-b">
        {items.map((i) => (
          <div
            key={i.month}
            title={`${monthShortFormat.format(utcDate(`${i.month}-01`))}: ${i.new_clients} clients, ${i.new_students} students`}
            className="flex h-full items-end justify-center gap-0.5"
          >
            {bar(i.new_clients, 'bg-primary')}
            {bar(i.new_students, 'bg-amber-500')}
          </div>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-6 gap-2 text-center text-[11px] text-muted-foreground" aria-hidden="true">
        {items.map((i) => (
          <span key={i.month} className={cn(i.month === currentMonth && 'font-semibold text-foreground')}>
            {monthShortFormat.format(utcDate(`${i.month}-01`))}
          </span>
        ))}
      </div>
    </div>
  )
}

function MonthCard({ data, today }: { data: AdminDashboardData; today: string }) {
  const [year, month] = today.split('-').map(Number)
  const thisMonthName = monthLongFormat.format(new Date(Date.UTC(year, month - 1, 1)))
  const lastMonthName = monthLongFormat.format(new Date(Date.UTC(year, month - 2, 1)))
  const mc = data.month_comparison
  const rows: [string, MonthDelta][] = [
    ['New clients', mc.new_clients],
    ['Sessions held', mc.sessions_held],
    ['Students assessed', mc.new_students_assessed],
    ['Training completed', mc.training_completed],
    ['Cases closed', mc.cases_closed],
  ]

  return (
    <Card aria-labelledby="dash-month" className="p-5">
      <h2 id="dash-month" className="text-base font-semibold">
        {thisMonthName} so far
      </h2>
      <p className="text-[13px] text-muted-foreground">Compared with {lastMonthName}</p>
      <dl className="mt-2">
        {rows.map(([label, delta]) => (
          <div key={label} className="flex items-center gap-3 border-b py-2 text-sm last:border-0">
            <dt className="flex-1 text-foreground/85">{label}</dt>
            <dd className="font-bold tabular-nums">{delta.this_month}</dd>
            <DiffCell delta={delta} lastMonthName={lastMonthName} />
          </div>
        ))}
      </dl>
      <TrendChart items={data.trend_6_months} currentMonth={today.slice(0, 7)} />
    </Card>
  )
}

/* ---------- Staff workload ---------- */

function CountCell({ value, alert }: { value: number; alert?: 'red' | 'amber' }) {
  if (value > 0 && alert) {
    return (
      <td className="py-2.5 text-center">
        <span
          className={cn(
            'print-exact inline-flex min-w-6 justify-center rounded-md px-1 font-bold tabular-nums',
            alert === 'red' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800',
          )}
        >
          {value}
        </span>
      </td>
    )
  }
  return <td className={cn('py-2.5 text-center tabular-nums', value === 0 ? 'text-muted-foreground' : 'font-semibold')}>{value}</td>
}

function WorkloadHead({ columns }: { columns: [string, string, string] }) {
  return (
    <thead>
      <tr className="text-[11px] text-muted-foreground">
        <th scope="col" className="py-1.5 text-left font-medium">
          Name
        </th>
        {columns.map((c) => (
          <th key={c} scope="col" className="w-14 py-1.5 text-center leading-tight font-medium">
            {c}
          </th>
        ))}
      </tr>
    </thead>
  )
}

function StaffWorkloadCard({ data }: { data: AdminDashboardData }) {
  const { psychologists, teachers } = data.staff_workload
  return (
    <Card aria-labelledby="dash-staff" className="p-5">
      <CardTitle id="dash-staff" link={<SeeAll to="/staff">Staff</SeeAll>}>
        Staff workload
      </CardTitle>

      <table className="mt-1 w-full text-sm">
        <caption className={cn(smallLabel, 'pb-1 text-left')}>Psychologists</caption>
        <WorkloadHead columns={['Active', 'Overdue', 'This month']} />
        <tbody>
          {psychologists.length === 0 ? (
            <tr className="border-t">
              <td colSpan={4} className="py-2.5 text-muted-foreground">
                No active psychologists.
              </td>
            </tr>
          ) : (
            psychologists.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="py-2.5 pr-2">
                  <Link to={`/staff/${p.id}`} className="hover:underline">
                    {p.name}
                  </Link>
                </td>
                <CountCell value={p.active_clients} />
                <CountCell value={p.overdue_followups} alert="red" />
                <CountCell value={p.sessions_this_month} />
              </tr>
            ))
          )}
        </tbody>
      </table>

      <table className="mt-5 w-full text-sm">
        <caption className={cn(smallLabel, 'pb-1 text-left')}>Remedial teachers</caption>
        <WorkloadHead columns={['In training', 'Attention', 'Done']} />
        <tbody>
          {teachers.length === 0 ? (
            <tr className="border-t">
              <td colSpan={4} className="py-2.5 text-muted-foreground">
                No active teachers.
              </td>
            </tr>
          ) : (
            teachers.map((t) => (
              <tr key={t.id} className="border-t">
                <td className="py-2.5 pr-2">
                  <Link to={`/staff/${t.id}`} className="hover:underline">
                    {t.name}
                  </Link>
                </td>
                <CountCell value={t.in_progress} />
                <CountCell value={t.needs_attention} alert="amber" />
                <CountCell value={t.completed_this_month} />
              </tr>
            ))
          )}
        </tbody>
      </table>
    </Card>
  )
}

/* ---------- Recent activity ---------- */

function activityDot(line: ActivityLine): string {
  if (line.event === 'login_failed' || line.log === 'staff') return 'bg-red-600'
  if (line.log === 'counseling') return 'bg-primary'
  if (line.log === 'remedial') return 'bg-amber-500'
  return 'bg-muted-foreground/50'
}

function activityTime(at: string, today: string): string {
  const date = new Date(at)
  return istDayFormat.format(date) === today ? istTimeFormat.format(date) : (formatDateTime(at) ?? '')
}

function ActivityCard({ lines, today, className }: { lines: ActivityLine[]; today: string; className?: string }) {
  return (
    <Card aria-labelledby="dash-activity" className={cn('p-5', className)}>
      <CardTitle id="dash-activity" link={<SeeAll to="/activity">Activity log</SeeAll>}>
        Recent activity
      </CardTitle>
      {lines.length === 0 ? (
        <p className="text-sm text-muted-foreground">No recent activity yet.</p>
      ) : (
        <ol className="ml-1 space-y-3.5 border-l-2 pl-4">
          {lines.slice(0, 6).map((line) => (
            <li key={line.id} className="relative text-sm">
              <span
                className={cn('print-exact absolute top-1 -left-[22px] size-2.5 rounded-full ring-2 ring-card', activityDot(line))}
                aria-hidden="true"
              />
              <time dateTime={line.at} className="block text-xs text-muted-foreground">
                {activityTime(line.at, today)}
              </time>
              <span className="font-semibold">{line.who?.name ?? 'System'}</span> <span>{afterName(line.summary)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

/* ---------- System strip ---------- */

function SystemStrip({ system }: { system: AdminDashboardData['system'] }) {
  const strong = 'font-semibold text-foreground tabular-nums'
  return (
    <section
      aria-labelledby="dash-system"
      className="flex flex-wrap items-center gap-x-7 gap-y-2 rounded-2xl border border-dashed border-input px-5 py-3.5 text-sm text-muted-foreground"
    >
      <h2 id="dash-system" className="text-sm font-semibold text-foreground">
        System
      </h2>
      <Link to="/activity?kind=failed_logins" className="underline underline-offset-2 hover:text-foreground">
        <span className={strong}>{system.failed_logins_24h}</span> failed logins in 24 h
      </Link>
      <span>
        <span className={strong}>{system.staff_not_logged_in_14_days}</span> staff inactive 14+ days
      </span>
      <Link to="/deleted" className="underline underline-offset-2 hover:text-foreground">
        <span className={strong}>{system.deleted_records}</span> deleted records
      </Link>
      <span>
        {system.next_holiday ? (
          <>
            Next holiday:{' '}
            <span className="font-semibold text-foreground">
              {system.next_holiday.name}, {formatDate(system.next_holiday.date)}
            </span>
          </>
        ) : (
          'No holidays added'
        )}
      </span>
    </section>
  )
}

/* ---------- the page ---------- */

export default function AdminDashboard({ data }: { data: AdminDashboardData }) {
  const today = todayInIndia()

  return (
    <div className="space-y-6">
      <AdminNeedsAction data={data} today={today} />

      <div className="grid gap-6 @4xl:grid-cols-2">
        <CounselingPanel data={data} today={today} />
        <RemedialPanel data={data} today={today} />
      </div>

      <div className="grid gap-6 @3xl:grid-cols-2 @5xl:grid-cols-3">
        <MonthCard data={data} today={today} />
        <StaffWorkloadCard data={data} />
        <ActivityCard lines={data.recent_activity} today={today} className="@3xl:col-span-2 @5xl:col-span-1" />
      </div>

      <SystemStrip system={data.system} />
    </div>
  )
}
