import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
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
  type PsychologistDashboardData,
  type TeacherDashboardData,
} from './api'
import { DashboardSection, FollowupRow, StatCard, TrainingRow } from './parts'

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

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading dashboard">
      <div className="space-y-2">
        <div className="h-7 w-56 animate-pulse rounded bg-muted" />
        <div className="h-4 w-40 animate-pulse rounded bg-muted" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-48 animate-pulse rounded-xl bg-muted" />
      <div className="h-48 animate-pulse rounded-xl bg-muted" />
    </div>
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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Active clients" value={data.counts.counseling.active} to="/counseling" />
        <StatCard label="Day 1 not written" value={data.counts.counseling.no_day_1} to="/counseling" />
        <StatCard label="Students" value={data.counts.remedial.students} to="/assessments" />
        <StatCard label="Training in progress" value={data.counts.remedial.training_in_progress} to="/training" />
        <StatCard label="Waiting for training" value={data.counts.remedial.waiting_for_training} to="/training" />
        <StatCard label="Active staff" value={data.counts.staff.active} to="/staff" />
      </div>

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
  const nothingDue =
    data.followups.overdue.length === 0 &&
    data.followups.today.length === 0 &&
    data.followups.next_7_days.length === 0

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Overdue"
          value={data.followups.overdue.length}
          tone={data.followups.overdue.length > 0 ? 'danger' : 'default'}
        />
        <StatCard
          label="Due today"
          value={data.followups.today.length}
          tone={data.followups.today.length > 0 ? 'warning' : 'default'}
        />
        <StatCard label="Active clients" value={data.counts.active_clients} to="/counseling" />
        <StatCard label="Sessions this week" value={data.counts.sessions_this_week} to="/counseling" />
      </div>

      {nothingDue ? (
        <DashboardSection title="Follow-ups" isEmpty emptyText="Nothing due today. Next follow-ups will appear here.">
          {null}
        </DashboardSection>
      ) : (
        <>
          {data.followups.overdue.length > 0 && (
            <DashboardSection title="Overdue" tone="danger">
              {data.followups.overdue.map((item) => (
                <FollowupRow key={item.client_id} item={item} showAddSession />
              ))}
            </DashboardSection>
          )}
          {data.followups.today.length > 0 && (
            <DashboardSection title="Today" tone="warning">
              {data.followups.today.map((item) => (
                <FollowupRow key={item.client_id} item={item} showAddSession />
              ))}
            </DashboardSection>
          )}
          {data.followups.next_7_days.length > 0 && (
            <DashboardSection title="Next 7 days">
              {data.followups.next_7_days.map((item) => (
                <FollowupRow key={item.client_id} item={item} showAddSession />
              ))}
            </DashboardSection>
          )}
        </>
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
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Training in progress" value={data.counts.training_in_progress} to="/training" />
        <StatCard
          label="Needs attention"
          value={data.counts.needs_attention}
          to="/training"
          tone={data.counts.needs_attention > 0 ? 'warning' : 'default'}
        />
        <StatCard label="Completed this month" value={data.counts.completed_this_month} to="/training" />
        <StatCard label="Waiting to start" value={data.counts.waiting_for_training} to="/training" />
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
              <p className="text-xs text-muted-foreground">Assessed {formatDate(item.assessed_on)}</p>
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

