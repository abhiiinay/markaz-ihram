import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'
import { FollowupBadge } from '@/features/counseling/Sessions'
import { followupState } from '@/features/counseling/followups'
import { SubjectPill } from '@/features/remedial/components'
import { todayInIndia } from '@/lib/dates'
import type { DashboardTrainingItem, FollowupItem } from './api'

type Tone = 'default' | 'danger' | 'warning'

const toneClasses: Record<Tone, string> = {
  default: 'border-border bg-secondary/50',
  danger: 'border-red-200 bg-red-50/50',
  warning: 'border-amber-200 bg-amber-50/50',
}

export function StatCard({
  label,
  value,
  to,
  tone = 'default',
  icon: Icon,
  iconClass,
}: {
  label: string
  value: number
  to?: string
  tone?: Tone
  icon?: LucideIcon
  /** Colours for the icon chip; the default is the brand blue. */
  iconClass?: string
}) {
  const content = (
    <div
      className={cn(
        'flex min-h-32 flex-col justify-between gap-5 rounded-2xl border p-5 transition-colors',
        toneClasses[tone],
        to && 'hover:border-primary/40 hover:bg-accent',
      )}
    >
      {Icon && (
        <span className={cn('flex size-10 items-center justify-center rounded-xl bg-accent text-primary', iconClass)}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
      )}
      <div>
        <p className="text-4xl leading-none font-bold tabular-nums">{value}</p>
        <p className="mt-1.5 text-sm text-muted-foreground">{label}</p>
      </div>
    </div>
  )

  return to ? (
    <Link to={to} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {content}
    </Link>
  ) : (
    content
  )
}

/** The big tile at the top of the dashboard: one headline number on the brand gradient, with room for small links underneath. */
export function HeroStat({
  title,
  icon: Icon,
  value,
  label,
  to,
  children,
}: {
  title: string
  icon: LucideIcon
  value: number
  label: string
  to: string
  children?: ReactNode
}) {
  return (
    <div className="flex min-h-64 flex-col justify-between gap-6 rounded-2xl bg-linear-to-br from-[#0B6FB8] to-[#0A2E52] p-6 text-white sm:col-span-2 lg:row-span-2">
      <div className="flex items-center gap-2.5 font-semibold">
        <Icon className="size-6" aria-hidden="true" />
        {title}
      </div>
      <Link to={to} className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white">
        <p className="text-7xl leading-none font-bold tabular-nums">{value}</p>
        <p className="mt-2 text-lg">{label}</p>
      </Link>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

/** A round progress meter with the percentage in the middle. */
export function ProgressRing({ pct, size = 76 }: { pct: number; size?: number }) {
  const radius = 29
  const circumference = 2 * Math.PI * radius
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 72 72" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="36" cy="36" r={radius} fill="none" strokeWidth="7" className="stroke-accent" />
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          className="stroke-primary transition-all"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(Math.max(pct, 0), 100) / 100)}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-sm font-bold tabular-nums">{pct}%</span>
    </div>
  )
}

export function DashboardSection({
  title,
  badge,
  seeAllTo,
  emptyText,
  isEmpty,
  tone = 'default',
  children,
}: {
  title: string
  badge?: ReactNode
  seeAllTo?: string
  emptyText?: string
  isEmpty?: boolean
  tone?: Tone
  children: ReactNode
}) {
  return (
    <section className={cn('rounded-2xl border bg-card', tone === 'danger' && 'border-red-200', tone === 'warning' && 'border-amber-200')}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{title}</h2>
          {badge}
        </div>
        {seeAllTo && (
          <Link to={seeAllTo} className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground hover:text-foreground hover:underline">
            See all
          </Link>
        )}
      </div>
      {isEmpty ? (
        <p className="p-4 text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <div className="divide-y">{children}</div>
      )}
    </section>
  )
}

export function FollowupRow({
  item,
  showAddSession = false,
}: {
  item: FollowupItem
  showAddSession?: boolean
}) {
  const isOverdue = followupState(item.next_followup_on, todayInIndia()) === 'overdue'

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link to={`/counseling/${item.client_id}`} className="font-medium hover:underline">
            {item.name}
          </Link>
          <span className="text-xs text-muted-foreground">{item.file_no}</span>
          {item.psychologist && <span className="text-xs text-muted-foreground">· {item.psychologist.name}</span>}
        </div>
        <div>
          <FollowupBadge next={item.next_followup_on} />
        </div>
      </div>
      {showAddSession && (
        <div className="flex flex-wrap items-center gap-2">
          {isOverdue && (
            <Link
              to={`/counseling/${item.client_id}?reschedule=1`}
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'min-h-11 sm:min-h-8')}
            >
              Reschedule
            </Link>
          )}
          <Link
            to={`/counseling/${item.client_id}/sessions/new`}
            className={cn(buttonVariants({ size: 'sm' }), 'min-h-11 sm:min-h-8')}
          >
            Add Day {item.sessions_count + 1}
          </Link>
        </div>
      )}
    </div>
  )
}

function lastEntryText(item: DashboardTrainingItem): string {
  if (!item.last_entry_on) return 'No diary entry yet'
  if (item.days_since_entry === 0) return 'Last entry today'
  if (item.days_since_entry === 1) return 'Last entry yesterday'
  return `Last entry ${item.days_since_entry} days ago`
}

export function TrainingRow({
  item,
  showWriteDiary = false,
}: {
  item: DashboardTrainingItem
  showWriteDiary?: boolean
}) {
  const writtenToday = item.last_entry_on === todayInIndia()
  const dayLabel = `${item.days_count} ${item.days_count === 1 ? 'diary day' : 'diary days'}`

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/training/${item.id}`} className="font-medium hover:underline">
            {item.student.name}
          </Link>
          <span className="text-xs text-muted-foreground">{item.student.reg_no}</span>
          <SubjectPill subject={item.subject} tone={item.needs_attention ? 'attention' : 'default'} />
        </div>
        <p className="text-xs text-muted-foreground">
          {item.teacher ? `${item.teacher.name} · ` : ''}
          {dayLabel}
          {!showWriteDiary && item.needs_attention ? (
            <span className="ml-2 font-medium text-amber-800">
              · No diary entry for {item.days_since_entry} working {item.days_since_entry === 1 ? 'day' : 'days'}
            </span>
          ) : (
            <span className={cn('ml-2', item.needs_attention && 'font-medium text-amber-800')}>
              · {lastEntryText(item)}
            </span>
          )}
        </p>
      </div>
      {showWriteDiary &&
        (writtenToday ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-green-700">Diary written today ✓</span>
            <Link
              to={`/training/${item.id}`}
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'min-h-11 sm:min-h-8')}
            >
              Open
            </Link>
          </div>
        ) : (
          <Link
            to={`/training/${item.id}`}
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'min-h-11 sm:min-h-8')}
          >
            Write today&apos;s diary
          </Link>
        ))}
    </div>
  )
}

