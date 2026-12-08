/** Lower-case words joined by hyphens: "Fathima Rahman" becomes "fathima-rahman". Works for any script. */
export function slugify(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '')
}

/**
 * What goes in the address for one record. Staff use their name; clients and students use their file or
 * registration number instead, so no private name appears in a web address.
 * Format: the ID first, then the name, such as "6-fathima-rahman".
 * The ID is what the app uses, so a duplicate or changed name can never open the wrong record.
 */
export function withSlug(id: number, name?: string | null): string {
  const slug = name ? slugify(name) : ''
  return slug ? `${id}-${slug}` : String(id)
}

/** The ID from an address part: "6-fathima-rahman" and plain "6" both give 6. Anything else gives NaN. */
export function parseId(param: string | undefined): number {
  const match = /^(\d+)(?:-|$)/.exec(param ?? '')
  return match ? Number(match[1]) : NaN
}
