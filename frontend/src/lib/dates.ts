/** Today's date in India as YYYY-MM-DD, for date inputs and limits. */
export function todayInIndia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
}

const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** "5 Dec 2026" for a YYYY-MM-DD date, or null when there is none. */
export function formatDate(date: string | null): string | null {
  if (!date) return null
  const [year, month, day] = date.split('-').map(Number)
  return shortDate.format(new Date(Date.UTC(year, month - 1, day)))
}
