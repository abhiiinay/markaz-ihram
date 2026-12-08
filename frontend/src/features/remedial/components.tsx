import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { subjectLabels, trainingStatusLabels, type Subject, type TrainingStatus } from './options'

/** A small rounded badge naming a subject. */
export function SubjectPill({ subject, tone = 'default' }: { subject: Subject; tone?: 'default' | 'attention' | 'brand' }) {
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-0.5 text-xs font-medium',
        tone === 'attention' && 'bg-amber-100 text-amber-900',
        tone === 'brand' && 'bg-accent font-semibold text-accent-foreground',
        tone === 'default' && 'bg-muted',
      )}
    >
      {subjectLabels[subject]}
    </span>
  )
}

export function TrainingStatusPill({ status }: { status: TrainingStatus }) {
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-0.5 text-xs font-medium',
        status === 'completed' && 'bg-green-100 text-green-800',
        status === 'review' && 'bg-amber-100 text-amber-900',
        status === 'in_progress' && 'bg-blue-100 text-blue-800',
        status === 'discontinued' && 'bg-muted text-muted-foreground',
      )}
    >
      {trainingStatusLabels[status]}
    </span>
  )
}

/** A label and its value, on one line. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words whitespace-pre-line">{children}</dd>
    </div>
  )
}

/** A titled card on a details page. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  )
}

/** A long answer, or a dash when there is none. */
export function Answer({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="text-sm whitespace-pre-line">{value || '—'}</p>
    </div>
  )
}
