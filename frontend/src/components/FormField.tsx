import type { ReactNode } from 'react'
import { Label } from '@/components/ui/label'

type Props = {
  label: string
  htmlFor: string
  error?: string
  hint?: string
  children: ReactNode
}

export default function FormField({ label, htmlFor, error, hint, children }: Props) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  )
}

/** Matches the shadcn Input look for native selects, which work best on phones. */
export const selectClass =
  'h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'
