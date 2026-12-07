import type { ReactNode } from 'react'

type Props = {
  title: ReactNode
  hint?: string
  children: ReactNode
}

/** A titled group of related fields, drawn as one card so long forms stay easy to scan. */
export default function FormSection({ title, hint, children }: Props) {
  return (
    <fieldset className="min-w-0 space-y-4 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
      <legend className="px-1 text-base font-semibold">{title}</legend>
      {hint && <p className="-mt-2 text-xs text-muted-foreground">{hint}</p>}
      {children}
    </fieldset>
  )
}
