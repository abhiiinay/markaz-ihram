import { useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, CalendarClock, CheckCircle2, ClipboardList, Clock, MessageSquare, Plus, TriangleAlert, Users } from 'lucide-react'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate, todayInIndia } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'
import { ErrorNotice } from '@/components/Notice'
import { SubjectPill } from '@/features/remedial/components'
import {
  getDashboard,
  type AdminDashboardData,
  type MonthDelta,
  type PsychologistDashboardData,
  type TeacherDashboardData,
} from './api'
import { DashboardSection, FollowupRow, HeroStat, ProgressRing, StatCard, TrainingRow } from './parts'

function greetingForIndia(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()),
  )
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function formatFullDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)))
}

function shortMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)))
}

function shortWeekdayLabel(ymd: string): { day: string; num: string } {
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return {
    day: new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' }).format(dt),
    num: String(d),
  }
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading dashboard">
      <div className="space-y-2">
        <div className="h-7 w-56 animate-pulse rounded bg-muted" />
        <div className="h-4 w-40 animate-pulse rounded bg-muted" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
      <div className="h-48 animate-pulse rounded-2xl bg-muted" />
    </div>
  )
}

function DeltaCard({ label, data }: { label: string; data: MonthDelta }) {
  const arrow = data.diff > 0 ? '↑' : data.diff < 0 ? '↓' : '·'
  const diffColor =
    data.diff > 0 ? 'text-green-700' : data.diff < 0 ? 'text-red-700' : 'text-muted-foreground'

  return (
    <div className="rounded-2xl bg-secondary/50 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <span className="text-xl font-bold tabular-nums">{data.this_month}</span>
        <span className={cn('text-xs font-medium tabular-nums', diffColor)}>
          {arrow} {data.diff > 0 ? `+${data.diff}` : data.diff} vs {data.last_month}
        </span>
      </div>
    </div>
  )
}

function TrendChart({ items }: { items: AdminDashboardData['trend_6_months'] }) {
  const [selected, setSelected] = useState<string | null>(null)
  const max = Math.max(1, ...items.flatMap((i) => [i.new_clients, i.new_students]))
  const activeItem = items.find((i) => i.month === selected)

  return (
    <DashboardSection title="6-month trend">
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-foreground" /> New clients
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-blue-500" /> New students
            </span>
          </div>
          {activeItem && (
            <span className="font-medium text-foreground">
              {shortMonthLabel(activeItem.month)}: {activeItem.new_clients} clients, {activeItem.new_students} students
            </span>
          )}
        </div>
        <div className="grid grid-cols-6 items-end gap-2 pt-2">
          {items.map((item) => {
            const clientH = Math.round((item.new_clients / max) * 80)
            const studentH = Math.round((item.new_students / max) * 80)
            return (
              <button
                key={item.month}
                type="button"
                title={`${shortMonthLabel(item.month)}: ${item.new_clients} clients, ${item.new_students} students`}
                onClick={() => setSelected((cur) => (cur === item.month ? null : item.month))}
                className="flex flex-col items-center gap-1.5 rounded-lg p-1 hover:bg-muted/40"
              >
                <div className="flex h-20 items-end gap-1">
                  <div
                    className="w-3 rounded-t bg-foreground transition-all"
                    style={{ height: `${Math.max(clientH, item.new_clients > 0 ? 4 : 1)}px` }}
                  />
                  <div
                    className="w-3 rounded-t bg-blue-500 transition-all"
                    style={{ height: `${Math.max(studentH, item.new_students > 0 ? 4 : 1)}px` }}
                  />
                </div>
                <span className="text-[11px] text-muted-foreground">{shortMonthLabel(item.month)}</span>
              </button>
            )
          })}
        </div>
      </div>
    </DashboardSection>
  )
}

function AdminDashboard({ data }: { data: AdminDashboardData }) {
  const overdueBadge =
    data.followups.overdue_count > 0 ? (
      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800">
        {data.followups.overdue_count} overdue
      </span>
    ) : null

  const needsAttentionItems = data.training.items.filter((item) => item.needs_attention)
  const inProgressItems = data.training.items.filter((item) => !item.needs_attention)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Link to="/counseling/new" className={buttonVariants({ size: 'sm' })}>
          <Plus aria-hidden="true" /> New client
        </Link>
        <Link to="/assessments/new" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          <Plus aria-hidden="true" /> New assessment
        </Link>
        <Link to="/staff/new" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          <Plus aria-hidden="true" /> Add staff
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <HeroStat
          title="Counseling"
          icon={MessageSquare}
          value={data.counts.counseling.active}
          label="Active clients"
          to="/counseling"
        >
          <Link
            to="/counseling"
            className={cn(
              'inline-flex min-h-9 items-center rounded-full px-3 text-sm font-medium transition-colors',
              data.counts.counseling.no_day_1 > 0
                ? 'bg-amber-300/25 text-amber-100 hover:bg-amber-300/35'
                : 'bg-white/15 text-white hover:bg-white/25',
            )}
          >
            {data.counts.counseling.no_day_1} Day 1 not written
          </Link>
          <span className="inline-flex min-h-9 items-center rounded-full bg-white/15 px-3 text-sm font-medium">
            {data.counts.counseling.closed} closed
          </span>
        </HeroStat>
        <StatCard label="Students" value={data.counts.remedial.students} to="/assessments" icon={Users} />
        <StatCard label="Active staff" value={data.counts.staff.active} to="/staff" icon={Users} />
        <StatCard
          label="Training in progress"
          value={data.counts.remedial.training_in_progress}
          to="/training"
          icon={BookOpen}
          iconClass="bg-emerald-100 text-emerald-700"
        />
        <StatCard
          label="Waiting for training"
          value={data.counts.remedial.waiting_for_training}
          to="/training"
          icon={Clock}
          iconClass="bg-amber-100 text-amber-700"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <DeltaCard label="New clients" data={data.month_comparison.new_clients} />
        <DeltaCard label="Sessions held" data={data.month_comparison.sessions_held} />
        <DeltaCard label="Students assessed" data={data.month_comparison.new_students_assessed} />
        <DeltaCard label="Training completed" data={data.month_comparison.training_completed} />
        <DeltaCard label="Cases closed" data={data.month_comparison.cases_closed} />
      </div>

      <TrendChart items={data.trend_6_months} />

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className="min-w-0 space-y-6">
      {data.lost_to_followup.count > 0 && (
        <DashboardSection
          title="Lost to follow-up (14+ days overdue)"
          tone="danger"
          badge={
            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800">
              {data.lost_to_followup.count}
            </span>
          }
        >
          {data.lost_to_followup.items.map((item) => (
            <div key={item.client_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div className="min-w-0">
                <Link to={`/counseling/${item.client_id}`} className="font-medium hover:underline">
                  {item.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {item.file_no} · {item.psychologist.name}
                </p>
              </div>
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800">
                {item.days_overdue} days overdue
              </span>
            </div>
          ))}
        </DashboardSection>
      )}

      <DashboardSection
        title="Follow-ups due"
        badge={overdueBadge}
        seeAllTo="/counseling"
        isEmpty={data.followups.items.length === 0}
        emptyText="No follow-ups due in the next 7 days."
      >
        {data.followups.items.map((item) => (
          <FollowupRow key={item.client_id} item={item} />
        ))}
      </DashboardSection>

        </div>
        <div className="min-w-0 space-y-6">
      {needsAttentionItems.length > 0 && (
        <DashboardSection title="Needs attention" seeAllTo="/training" tone="warning">
          {needsAttentionItems.map((item) => (
            <TrainingRow key={item.id} item={item} />
          ))}
        </DashboardSection>
      )}

      {inProgressItems.length > 0 && (
        <DashboardSection title="Training in progress" seeAllTo="/training">
          {inProgressItems.map((item) => (
            <TrainingRow key={item.id} item={item} />
          ))}
        </DashboardSection>
      )}

      <DashboardSection
        title="Waiting to start"
        seeAllTo="/training"
        isEmpty={data.waiting_for_training.length === 0}
        emptyText="No subjects waiting to start."
      >
        {data.waiting_for_training.map((item) => (
          <div key={`${item.assessment_id}-${item.subject}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/assessments/${item.assessment_id}`} className="font-medium hover:underline">
                  {item.student.name}
                </Link>
                <span className="text-xs text-muted-foreground">{item.student.reg_no}</span>
                <SubjectPill subject={item.subject} />
              </div>
              <p className="text-xs text-muted-foreground">
                {item.teacher ? `${item.teacher.name} · ` : ''}
                {item.days_waiting} {item.days_waiting === 1 ? 'day' : 'days'} waiting
              </p>
            </div>
          </div>
        ))}
      </DashboardSection>

        </div>
      </div>

      <DashboardSection title="Staff workload">
        <div className="grid gap-6 p-4 lg:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Psychologists</h3>
            {data.staff_workload.psychologists.length === 0 ? (
              <p className="text-sm text-muted-foreground">No active psychologists.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-left text-muted-foreground">
                    <tr>
                      <th className="px-2.5 py-2 font-medium">Name</th>
                      <th className="px-2 py-2 font-medium">Active</th>
                      <th className="px-2 py-2 font-medium">Overdue</th>
                      <th className="px-2 py-2 font-medium">Month</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.staff_workload.psychologists.map((p) => (
                      <tr key={p.id}>
                        <td className="px-2.5 py-2 font-medium">
                          <Link to={`/staff/${p.id}`} className="hover:underline">
                            {p.name}
                          </Link>
                        </td>
                        <td className="px-2 py-2 tabular-nums">{p.active_clients}</td>
                        <td className={cn('px-2 py-2 tabular-nums', p.overdue_followups > 0 && 'font-semibold text-red-700')}>
                          {p.overdue_followups}
                        </td>
                        <td className="px-2 py-2 tabular-nums">{p.sessions_this_month}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Teachers</h3>
            {data.staff_workload.teachers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No active teachers.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-left text-muted-foreground">
                    <tr>
                      <th className="px-2.5 py-2 font-medium">Name</th>
                      <th className="px-2 py-2 font-medium">Active</th>
                      <th className="px-2 py-2 font-medium">Attention</th>
                      <th className="px-2 py-2 font-medium">Done</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.staff_workload.teachers.map((t) => (
                      <tr key={t.id}>
                        <td className="px-2.5 py-2 font-medium">
                          <Link to={`/staff/${t.id}`} className="hover:underline">
                            {t.name}
                          </Link>
                        </td>
                        <td className="px-2 py-2 tabular-nums">{t.in_progress}</td>
                        <td className={cn('px-2 py-2 tabular-nums', t.needs_attention > 0 && 'font-semibold text-amber-800')}>
                          {t.needs_attention}
                        </td>
                        <td className="px-2 py-2 tabular-nums">{t.completed_this_month}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </DashboardSection>

      <DashboardSection title="System">
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
          <Link to="/activity?kind=failed_logins" className="rounded-lg border p-3 hover:bg-muted/40">
            <p className="text-lg font-bold tabular-nums">{data.system.failed_logins_24h}</p>
            <p className="text-xs text-muted-foreground">Failed logins (24h)</p>
          </Link>
          <div className="rounded-lg border p-3">
            <p className="text-lg font-bold tabular-nums">{data.system.staff_not_logged_in_14_days}</p>
            <p className="text-xs text-muted-foreground">Inactive 14+ days</p>
          </div>
          <Link to="/deleted" className="rounded-lg border p-3 hover:bg-muted/40">
            <p className="text-lg font-bold tabular-nums">{data.system.deleted_records}</p>
            <p className="text-xs text-muted-foreground">Deleted records</p>
          </Link>
          <div className="rounded-lg border p-3">
            <p className="truncate text-sm font-semibold">
              {data.system.next_holiday ? data.system.next_holiday.name : 'None'}
            </p>
            <p className="text-xs text-muted-foreground">
              {data.system.next_holiday ? `Next holiday · ${formatDate(data.system.next_holiday.date)}` : 'Next holiday'}
            </p>
          </div>
        </div>
      </DashboardSection>

      <DashboardSection
        title="Recent activity"
        seeAllTo="/activity"
        isEmpty={data.recent_activity.length === 0}
        emptyText="No recent activity yet."
      >
        {data.recent_activity.map((line) => (
          <div key={line.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm">
            <p className="min-w-0">
              <span className="font-medium">{line.who?.name ?? 'System'}</span>{' '}
              <span className="text-muted-foreground">{line.summary}</span>
            </p>
            <span className="text-xs text-muted-foreground">{formatDateTime(line.at)}</span>
          </div>
        ))}
      </DashboardSection>
    </div>
  )
}

function PsychologistDashboard({ data }: { data: PsychologistDashboardData }) {
  const today = todayInIndia()
  const [selectedDay, setSelectedDay] = useState<string | null>(null)

  const filteredToday = selectedDay
    ? data.followups.today.filter((f) => f.next_followup_on === selectedDay)
    : data.followups.today
  const filteredNext = selectedDay
    ? data.followups.next_7_days.filter((f) => f.next_followup_on === selectedDay)
    : data.followups.next_7_days

  const nothingDue =
    data.followups.overdue.length === 0 &&
    data.followups.today.length === 0 &&
    data.followups.next_7_days.length === 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Link to="/counseling/new" className={buttonVariants({ size: 'sm' })}>
          <Plus aria-hidden="true" /> New client
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Overdue"
          icon={TriangleAlert}
          iconClass="bg-red-100 text-red-700"
          value={data.followups.overdue.length}
          tone={data.followups.overdue.length > 0 ? 'danger' : 'default'}
        />
        <StatCard
          label="Due today"
          icon={CalendarClock}
          iconClass="bg-amber-100 text-amber-700"
          value={data.followups.today.length}
          tone={data.followups.today.length > 0 ? 'warning' : 'default'}
        />
        <StatCard label="Active clients" value={data.counts.active_clients} to="/counseling" icon={MessageSquare} />
        <StatCard label="Sessions this week" value={data.counts.sessions_this_week} to="/counseling" icon={ClipboardList} />
      </div>

      <DashboardSection title="This week">
        <div className="grid grid-cols-7 gap-1.5 p-3">
          {data.week.map((day) => {
            const { day: label, num } = shortWeekdayLabel(day.date)
            const isToday = day.date === today
            const isSelected = selectedDay === day.date
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedDay((cur) => (cur === day.date ? null : day.date))}
                className={cn(
                  'flex min-h-14 flex-col items-center justify-center rounded-lg border p-1.5 text-center transition-colors',
                  isToday && 'border-foreground bg-muted/60',
                  isSelected && 'ring-2 ring-ring',
                )}
              >
                <span className="text-[11px] text-muted-foreground">{label}</span>
                <span className="text-xs font-semibold">{num}</span>
                <span className="mt-0.5 text-xs font-bold tabular-nums">{day.followups_count}</span>
              </button>
            )
          })}
        </div>
      </DashboardSection>

      {nothingDue ? (
        <DashboardSection title="Follow-ups" isEmpty emptyText="Nothing due today. Next follow-ups will appear here.">
          {null}
        </DashboardSection>
      ) : (
        <>
          {!selectedDay && data.followups.overdue.length > 0 && (
            <DashboardSection title="Overdue" tone="danger">
              {data.followups.overdue.map((item) => (
                <FollowupRow key={item.client_id} item={item} showAddSession />
              ))}
            </DashboardSection>
          )}
          {filteredToday.length > 0 && (
            <DashboardSection title="Today" tone="warning">
              {filteredToday.map((item) => (
                <FollowupRow key={item.client_id} item={item} showAddSession />
              ))}
            </DashboardSection>
          )}
          {filteredNext.length > 0 && (
            <DashboardSection title="Next 7 days">
              {filteredNext.map((item) => (
                <FollowupRow key={item.client_id} item={item} showAddSession />
              ))}
            </DashboardSection>
          )}
        </>
      )}

      {data.not_seen_30_days.length > 0 && (
        <DashboardSection title="Not seen in 30+ days">
          {data.not_seen_30_days.map((c) => (
            <div key={c.client_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div className="min-w-0">
                <Link to={`/counseling/${c.client_id}`} className="font-medium hover:underline">
                  {c.name}
                </Link>
                <p className="text-xs text-muted-foreground">{c.file_no}</p>
              </div>
              <span className="text-xs text-muted-foreground">Last activity {formatDate(c.last_activity_on)}</span>
            </div>
          ))}
        </DashboardSection>
      )}

      {data.no_day_1.length > 0 && (
        <DashboardSection title="Day 1 not written yet">
          {data.no_day_1.map((client) => (
            <div key={client.client_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <Link to={`/counseling/${client.client_id}`} className="font-medium hover:underline">
                  {client.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {client.file_no} · Enrolled {formatDate(client.enrolled_on)}
                </p>
              </div>
              <Link
                to={`/counseling/${client.client_id}/sessions/new`}
                className={cn(buttonVariants({ size: 'sm' }), 'min-h-11 sm:min-h-8')}
              >
                Write Day 1
              </Link>
            </div>
          ))}
        </DashboardSection>
      )}
    </div>
  )
}

function TeacherDashboard({ data }: { data: TeacherDashboardData }) {
  const pct = data.today_checklist.total > 0
    ? Math.round((data.today_checklist.written / data.today_checklist.total) * 100)
    : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Link to="/assessments/new" className={buttonVariants({ size: 'sm' })}>
          <Plus aria-hidden="true" /> New assessment
        </Link>
      </div>

      <div className="flex items-center gap-5 rounded-2xl border bg-secondary/50 p-5">
        <ProgressRing pct={pct} />
        <div>
          <p className="font-semibold">
            Diary written today: {data.today_checklist.written} of {data.today_checklist.total}
          </p>
          <p className="text-sm text-muted-foreground">
            {Math.max(data.today_checklist.total - data.today_checklist.written, 0)} left to write today
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Training in progress" value={data.counts.training_in_progress} to="/training" icon={BookOpen} />
        <StatCard
          label="Needs attention"
          icon={TriangleAlert}
          iconClass="bg-amber-100 text-amber-700"
          value={data.counts.needs_attention}
          to="/training"
          tone={data.counts.needs_attention > 0 ? 'warning' : 'default'}
        />
        <StatCard label="Completed this month" value={data.counts.completed_this_month} to="/training" icon={CheckCircle2} iconClass="bg-emerald-100 text-emerald-700" />
        <StatCard label="Waiting to start" value={data.counts.waiting_for_training} to="/training" icon={Clock} />
      </div>

      {data.needs_attention.length > 0 && (
        <DashboardSection title="No diary entry for working days" tone="warning">
          {data.needs_attention.map((item) => (
            <TrainingRow key={item.id} item={item} showWriteDiary />
          ))}
        </DashboardSection>
      )}

      <DashboardSection
        title="Training in progress"
        seeAllTo="/training"
        isEmpty={data.in_progress.length === 0}
        emptyText="No other training in progress."
      >
        {data.in_progress.map((item) => (
          <TrainingRow key={item.id} item={item} showWriteDiary />
        ))}
      </DashboardSection>

      <DashboardSection
        title="Waiting to start"
        seeAllTo="/training"
        isEmpty={data.waiting_for_training.length === 0}
        emptyText="No subjects waiting to start."
      >
        {data.waiting_for_training.map((item) => (
          <div
            key={`${item.assessment_id}-${item.subject}`}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/assessments/${item.assessment_id}`} className="font-medium hover:underline">
                  {item.student.name}
                </Link>
                <span className="text-xs text-muted-foreground">{item.student.reg_no}</span>
                <SubjectPill subject={item.subject} />
              </div>
              <p className="text-xs text-muted-foreground">
                Assessed {formatDate(item.assessed_on)} · {item.days_waiting}{' '}
                {item.days_waiting === 1 ? 'day' : 'days'} waiting
              </p>
            </div>
            <Link
              to={`/assessments/${item.assessment_id}`}
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'min-h-11 sm:min-h-8')}
            >
              Open assessment
            </Link>
          </div>
        ))}
      </DashboardSection>

      {data.completed_this_month.length > 0 && (
        <DashboardSection title="Completed this month" seeAllTo="/training">
          {data.completed_this_month.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/training/${item.id}`} className="font-medium hover:underline">
                  {item.student.name}
                </Link>
                <span className="text-xs text-muted-foreground">{item.student.reg_no}</span>
                <SubjectPill subject={item.subject} />
              </div>
              <span className="text-xs text-muted-foreground">
                {item.completed_at ? `Completed ${formatDate(item.completed_at.slice(0, 10))}` : 'Completed'}
              </span>
            </div>
          ))}
        </DashboardSection>
      )}
    </div>
  )
}

export default function DashboardPage() {
  const me = useMe()
  const query = useQuery({ queryKey: ['dashboard'], queryFn: getDashboard, staleTime: 30_000 })

  if (query.isPending) return <DashboardSkeleton />
  if (query.isError) return <ErrorNotice>{getErrorMessage(query.error)}</ErrorNotice>

  const name = me.data?.name.trim() || 'there'
  const data = query.data

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">
          {greetingForIndia()}, {name}
        </h1>
        <p className="text-sm text-muted-foreground">{formatFullDate(todayInIndia())}</p>
      </div>

      {data.role === 'admin' && <AdminDashboard data={data} />}
      {data.role === 'psychologist' && <PsychologistDashboard data={data} />}
      {data.role === 'teacher' && <TeacherDashboard data={data} />}
    </div>
  )
}
