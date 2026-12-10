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
 * The key a record page loads with. It stays the same when useCanonicalPath swaps
 * the address for the record's slug (a numeric ID becomes /staff/fathima-rahman),
 * and changes when the address moves to a different record.
 *
 * The page reports its slug with useCanonicalSlug, so refs are only read and
 * written after render, never during it.
 */
export function useRouteKey(param: string | undefined, canonicalSlugRef?: RefObject<string | null>): string | number {
  const incoming = paramKey(param)
  const [key, setKey] = useState<string | number>(incoming)
  // Every slug the open record has had (renaming it gives it a new one).
  const knownSlugsRef = useRef<Set<string | number>>(new Set())

  useEffect(() => {
    const slug = canonicalSlugRef?.current
    if (slug) knownSlugsRef.current.add(slug)
    if (incoming !== key && !knownSlugsRef.current.has(incoming)) {
      setKey(incoming)
      knownSlugsRef.current.clear()
    }
  }, [incoming, key, canonicalSlugRef])

  return key
}

/** Tells useRouteKey the slug of the record now shown. Pass null while it loads. */
export function useCanonicalSlug(canonicalSlugRef: RefObject<string | null>, slug: string | null): void {
  useEffect(() => {
    canonicalSlugRef.current = slug
  }, [canonicalSlugRef, slug])
}
