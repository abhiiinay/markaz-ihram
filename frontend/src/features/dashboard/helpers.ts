import type { AdminDashboardData, DashboardTrainingItem, PsychologistDashboardData, TeacherDashboardData } from './api'

const dayMonthFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** "7 Dec" for a YYYY-MM-DD date. */
export function formatDayMonth(ymd: string): string {
  return dayMonthFormat.format(utcDate(ymd))
}

/** Everything the "Needs action today" strip and the greeting count. */
export function attentionTotal(data: AdminDashboardData): number {
  return (
    data.lost_to_followup.count +
    data.followups.overdue_count +
    data.followups.today_count +
    data.training.not_written_today_count +
    data.counts.remedial.waiting_for_training
  )
}

export function attentionSummary(total: number): string {
  if (total === 0) return 'Nothing needs attention today.'
  return total === 1 ? '1 thing needs attention today.' : `${total} things need attention today.`
}

/** "No diary entry yet", "Last entry today", "Last entry yesterday", "Last entry 3 days ago". */
export function lastEntryText(item: DashboardTrainingItem): string {
  if (!item.last_entry_on) return 'No diary entry yet'
  if (item.days_since_entry === 0) return 'Last entry today'
  if (item.days_since_entry === 1) return 'Last entry yesterday'
  return `Last entry ${item.days_since_entry} days ago`
}

/** Small uppercase label above a list. */
export const smallLabel = 'text-xs font-semibold tracking-wider text-muted-foreground uppercase'

/** A YYYY-MM-DD date as a UTC Date, so formatting never shifts the day. */
export function utcDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many)
export const andMore = (n: number) => (n > 0 ? ` and ${n} more` : '')
export const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)
/** "Logged in" reads as "Admin logged in" after a name; "RM-2026-0003 …" keeps its capitals. */
export const afterName = (text: string) => (/^[A-Z][a-z]/.test(text) ? lowerFirst(text) : text)

export type ChipTone = 'red' | 'amber' | 'amberSoft' | 'blue' | 'neutral'

/** How a follow-up date stands against today, for its date tile and chip. */
export function followupStatus(next: string, today: string): { state: 'overdue' | 'today' | 'later'; tone: ChipTone; text: string } {
  const days = Math.round((utcDate(next).getTime() - utcDate(today).getTime()) / 86_400_000)
  if (days < 0) return { state: 'overdue', tone: 'red', text: `Overdue ${-days} ${plural(-days, 'day')}` }
  if (days === 0) return { state: 'today', tone: 'amber', text: 'Today' }
  if (days === 1) return { state: 'later', tone: 'neutral', text: 'Tomorrow' }
  return { state: 'later', tone: 'neutral', text: `In ${days} days` }
}

/** Overdue + due today + Day 1 not written. */
export function psychologistAttentionTotal(data: PsychologistDashboardData): number {
  return data.followups.overdue.length + data.followups.today.length + data.counts.no_day_1
}

/** Diaries left to write today (or, on a holiday, those already behind) + subjects waiting to start. */
export function teacherAttentionTotal(data: TeacherDashboardData): number {
  const { written, total, is_working_day } = data.today_checklist
  const diaries = is_working_day ? Math.max(total - written, 0) : data.counts.needs_attention
  return diaries + data.counts.waiting_for_training
}

/** The usual list row: content on the left, chip or buttons on the right, wrapping on narrow screens. */
export const rowClass = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 py-2.5'
