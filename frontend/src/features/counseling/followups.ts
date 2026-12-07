import { formatDate } from '@/lib/dates'

/** A YYYY-MM-DD date moved by a number of days. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

/** Whole days from one YYYY-MM-DD date to another. */
export function daysBetween(from: string, to: string): number {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split('-').map(Number)
    return Date.UTC(y, m - 1, day)
  }
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000)
}

export type FollowupState = 'overdue' | 'today' | 'soon' | 'later'

/** How a follow-up date stands against today. */
export function followupState(next: string, today: string): FollowupState {
  const days = daysBetween(today, next)
  if (days < 0) return 'overdue'
  if (days === 0) return 'today'
  return days <= 7 ? 'soon' : 'later'
}

/** "Today", "Tomorrow", "In 5 days", "Overdue by 2 days", with the date. */
export function describeFollowup(next: string, today: string): string {
  const days = daysBetween(today, next)
  const when =
    days === 0
      ? 'Today'
      : days === 1
        ? 'Tomorrow'
        : days > 1
          ? `In ${days} days`
          : `Overdue by ${-days} day${days === -1 ? '' : 's'}`
  return `${when} · ${formatDate(next)}`
}
