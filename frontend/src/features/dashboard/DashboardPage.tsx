import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { todayInIndia } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button-variants'
import { ErrorNotice } from '@/components/Notice'
import { getDashboard } from './api'
import AdminDashboard, { AdminQuickActions } from './AdminDashboard'
import PsychologistDashboard from './PsychologistDashboard'
import TeacherDashboard from './TeacherDashboard'
import { attentionSummary, attentionTotal, psychologistAttentionTotal, teacherAttentionTotal } from './helpers'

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
      <div className="space-y-2.5">
        <div className="h-3 w-44 animate-pulse rounded bg-muted" />
        <div className="h-9 w-72 animate-pulse rounded bg-muted" />
        <div className="h-4 w-56 animate-pulse rounded bg-muted" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-80 animate-pulse rounded-2xl bg-muted" />
        <div className="h-80 animate-pulse rounded-2xl bg-muted" />
      </div>
    </div>
  )
}

export default function DashboardPage() {
  usePageTitle('Dashboard')
  const me = useMe()
  const query = useQuery({ queryKey: ['dashboard'], queryFn: getDashboard, staleTime: 30_000 })

  if (query.isPending) return <DashboardSkeleton />
  if (query.isError) return <ErrorNotice>{getErrorMessage(query.error)}</ErrorNotice>

  const name = me.data?.name.trim() || 'there'
  const data = query.data
  const attention =
    data.role === 'admin'
      ? attentionTotal(data)
      : data.role === 'psychologist'
        ? psychologistAttentionTotal(data)
        : teacherAttentionTotal(data)

  return (
    <div className="@container space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {formatFullDate(todayInIndia())}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">
            {greetingForIndia()}, {name}
          </h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">{attentionSummary(attention)}</p>
        </div>
        {data.role === 'admin' && <AdminQuickActions />}
        {data.role === 'psychologist' && (
          <Link to="/counseling/new" className={cn(buttonVariants({ size: 'lg' }), 'rounded-xl px-4')}>
            <Plus aria-hidden="true" /> New client
          </Link>
        )}
        {data.role === 'teacher' && (
          <Link to="/assessments/new" className={cn(buttonVariants({ size: 'lg' }), 'rounded-xl px-4')}>
            <Plus aria-hidden="true" /> New assessment
          </Link>
        )}
      </div>

      {data.role === 'admin' && <AdminDashboard data={data} />}
      {data.role === 'psychologist' && <PsychologistDashboard data={data} />}
      {data.role === 'teacher' && <TeacherDashboard data={data} />}
    </div>
  )
}
