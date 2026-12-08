import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRight, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { utcDate, type ChipTone } from './helpers'

/* Shared building blocks for the admin, psychologist and teacher dashboards. */

const chipTones: Record<ChipTone, string> = {
  red: 'bg-red-100 text-red-800',
  amber: 'bg-amber-100 text-amber-900',
  amberSoft: 'border border-amber-200 bg-amber-50 text-amber-800',
  blue: 'bg-accent text-accent-foreground',
  neutral: 'bg-muted text-foreground/80',
}

export function Chip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        'print-exact inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        chipTones[tone],
      )}
    >
      {children}
    </span>
  )
}

/** A "See all"-style link: blue, with an arrow. */
export function SeeAll({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md text-sm font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {children}
      <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  )
}

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn('rounded-2xl border bg-card', className)} {...props} />
}

/** Title row of a small card: heading on the left, an optional link on the right. */
export function CardTitle({ id, children, link }: { id: string; children: ReactNode; link?: ReactNode }) {
  return (
    <div className={cn('flex items-center justify-between gap-3', link ? '-mt-3' : 'mb-2')}>
      <h2 id={id} className="text-base font-semibold">
        {children}
      </h2>
      {link}
    </div>
  )
}

type TileTone = 'red' | 'amber' | 'blue'

const tileTones: Record<TileTone | 'neutral', { box: string; number: string; line: string }> = {
  red: { box: 'bg-red-50', number: 'text-red-700', line: 'text-red-900/80' },
  amber: { box: 'bg-amber-50', number: 'text-amber-700', line: 'text-amber-900/80' },
  blue: { box: 'bg-accent', number: 'text-primary', line: 'text-accent-foreground' },
  neutral: { box: 'bg-muted', number: 'text-foreground', line: 'text-muted-foreground' },
}

/** One tile of the "Needs action today" strip. Coloured only when its number is above 0. */
export function ActionTile({
  count,
  label,
  line,
  to,
  tone,
  children,
}: {
  count: number
  label: string
  line: string
  to: string
  tone: TileTone
  children?: ReactNode
}) {
  const colours = tileTones[count > 0 ? tone : 'neutral']
  return (
    <Link
      to={to}
      className={cn(
        'print-exact flex min-w-0 flex-col gap-1.5 rounded-xl p-4 transition hover:ring-2 hover:ring-primary/25 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        colours.box,
      )}
    >
      <span className={cn('text-3xl leading-none font-bold tabular-nums', colours.number)}>{count}</span>
      <span className="text-sm font-semibold text-foreground">{label}</span>
      <span className={cn('truncate text-[13px]', colours.line)}>{line}</span>
      {children}
    </Link>
  )
}

/** The "Needs action today" card holding four tiles. */
export function NeedsActionCard({ children }: { children: ReactNode }) {
  return (
    <Card aria-labelledby="dash-needs-action" className="p-4 @xl:p-5">
      <h2 id="dash-needs-action" className="mb-3.5 text-base font-semibold">
        Needs action today
      </h2>
      <div className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">{children}</div>
    </Card>
  )
}

/** Heading row of a big panel: icon chip, title and a link on the right. */
export function PanelHeader({
  id,
  title,
  icon: Icon,
  iconClass,
  link,
}: {
  id: string
  title: string
  icon: LucideIcon
  iconClass: string
  link?: ReactNode
}) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 px-5 pt-3">
      <h2 id={id} className="flex items-center gap-2.5 text-lg font-semibold">
        <span className={cn('print-exact flex size-8 items-center justify-center rounded-lg', iconClass)}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
        {title}
      </h2>
      {link}
    </div>
  )
}

/** The row of numbers under a panel heading. */
export function PanelStats({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-x-7 gap-y-3 border-b px-5 pt-2 pb-4">{children}</div>
}

export function PanelStat({ value, label, to, valueClass }: { value: number; label: string; to: string; valueClass?: string }) {
  return (
    <Link to={to} className="group rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <span className={cn('block text-2xl leading-none font-bold tabular-nums', valueClass)}>{value}</span>
      <span className="mt-1.5 block text-[13px] text-muted-foreground group-hover:text-foreground group-hover:underline">
        {label}
      </span>
    </Link>
  )
}

const monthShortFormat = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' })

/** A small calendar tile: month above the day number. */
export function DateTile({ date, state }: { date: string; state: 'overdue' | 'today' | 'later' }) {
  const d = utcDate(date)
  return (
    <span
      className={cn(
        'print-exact flex w-13 shrink-0 flex-col items-center rounded-xl py-1.5',
        state === 'overdue' && 'bg-red-50 text-red-700',
        state === 'today' && 'bg-amber-50 text-amber-800',
        state === 'later' && 'bg-muted text-foreground',
      )}
    >
      <span className={cn('text-[10px] font-semibold tracking-wider uppercase', state === 'later' && 'text-muted-foreground')}>
        {monthShortFormat.format(d)}
      </span>
      <span className="text-xl leading-tight font-bold tabular-nums">{d.getUTCDate()}</span>
    </span>
  )
}

/** A round progress meter with the percentage in the middle. */
export function ProgressRing({ pct, size = 64 }: { pct: number; size?: number }) {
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
