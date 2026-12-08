import { useEffect, useRef, useState, type RefObject } from 'react'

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
 * What goes in the address for one record without a leading numeric ID.
 * Staff use their name/slug; clients and students use their file or registration number.
 */
export function withSlug(id: number, name?: string | null): string {
  const slug = name ? slugify(name) : ''
  return slug || String(id)
}

/** The ID from an address part: "6-fathima-rahman" and plain "6" both give 6. Anything else gives NaN. */
export function parseId(param: string | undefined): number {
  const match = /^(\d+)(?:-|$)/.exec(param ?? '')
  return match ? Number(match[1]) : NaN
}

/** Route parameter as a numeric ID when purely digits, or as the slug string otherwise. */
export function paramKey(param: string | undefined): string | number {
  if (!param) return NaN
  return /^\d+$/.test(param) ? Number(param) : param
}

/**
 * Keeps the initial route key stable when useCanonicalPath replaces a numeric ID
 * with its slug, while still updating if the route changes to a different record.
 */
export function useRouteKey(param: string | undefined, canonicalSlugRef?: RefObject<string | null>): string | number {
  const incoming = paramKey(param)
  const [key, setKey] = useState<string | number>(incoming)
  const prevCanonicalRef = useRef<string | null>(null)

  if (canonicalSlugRef?.current) {
    prevCanonicalRef.current = canonicalSlugRef.current
  }

  useEffect(() => {
    if (incoming !== key && incoming !== prevCanonicalRef.current && incoming !== canonicalSlugRef?.current) {
      setKey(incoming)
      prevCanonicalRef.current = null
    }
  }, [incoming, key, canonicalSlugRef])

  return key
}
