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

/** Whole years elapsed from a YYYY-MM-DD date of birth to today in India, or null when missing/invalid. */
export function calculateAge(dob: string | null | undefined): number | null {
  if (!dob) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob)
  if (!match) return null
  const [, y, m, d] = match.map(Number)
  const [ty, tm, td] = todayInIndia().split('-').map(Number)
  let age = ty - y
  if (tm < m || (tm === m && td < d)) age -= 1
  return age >= 0 ? age : null
}
