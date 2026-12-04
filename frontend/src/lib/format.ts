const dateTime = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
})

/** "4 Dec 2026, 3:20 pm" in Indian time, or null when there is no date. */
export function formatDateTime(iso: string | null): string | null {
  return iso ? dateTime.format(new Date(iso)) : null
}
