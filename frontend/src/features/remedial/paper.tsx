import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Building blocks that draw the training record the way the paper Training
 * Record looks: black heading banners, boxed sub-headings, "Label :" rows,
 * and a footer naming the page of the paper booklet.
 */

/** One page of the booklet: a bordered sheet. */
export function PaperPage({ label, children }: { page?: string; label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="overflow-hidden rounded-xl border-2 border-foreground/80 bg-card">
      <div className="space-y-5 p-4 sm:p-6">{children}</div>
    </section>
  )
}

/** A black heading banner, like SUMMARY or Therapeutic Diary on the paper. */
export function Banner({ children, align = 'center' }: { children: ReactNode; align?: 'center' | 'start' }) {
  return (
    <div className={cn('flex', align === 'center' ? 'justify-center' : 'justify-start')}>
      <h2 className="print-exact bg-foreground px-4 py-1.5 text-center text-lg leading-tight font-bold text-background sm:text-xl">
        {children}
      </h2>
    </div>
  )
}

/** A boxed, capitalised sub-heading, like COMPLAINTS PRESENTED AT THE TIME OF REGISTRATION. */
export function BarHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="border-2 border-foreground/80 px-3 py-1.5 text-center text-sm font-semibold tracking-wide uppercase">
      {children}
    </h3>
  )
}

/** An underlined heading, like Demographic Data. */
export function UnderlinedHeading({ children }: { children: ReactNode }) {
  return <h3 className="inline-block border-b-2 border-foreground pr-10 pb-1 text-xl font-bold">{children}</h3>
}

/** The black "Name" / "Language" cells of the booklet's cover. */
export function CoverRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] border-2 border-foreground/80 text-base sm:grid-cols-[9rem_1fr]">
      <dt className="print-exact bg-foreground px-3 py-1 font-medium text-background">{label}</dt>
      <dd className="min-w-0 px-3 py-1 break-words">{children}</dd>
    </div>
  )
}

/** "Label : value", with the colons lined up as on the paper. */
export function ColonRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-x-2 text-sm sm:grid-cols-[10rem_1fr] sm:text-base">
      <dt className="flex justify-between gap-2">
        <span>{label}</span>
        <span aria-hidden="true">:</span>
      </dt>
      <dd className="min-w-0 break-words whitespace-pre-line">{children}</dd>
    </div>
  )
}

/** A rounded box around a group, like the Name / Consultant / Date of Admission box. */
export function RoundBox({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-2xl border-2 border-foreground/80 p-3 sm:p-4', className)}>{children}</div>
}

/** A label on the left and its box on the right (Reading, Copying, Writing); stacked on a phone. */
export function LabelledBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[7rem_1fr] sm:items-center sm:gap-4">
      <p className="text-base font-medium">{label}</p>
      {children}
    </div>
  )
}

/** What was written in a box of the paper, or a faint dash when nothing was. */
export function BoxText({ value, minHeight = 'min-h-20' }: { value: string | null | undefined; minHeight?: string }) {
  return (
    <div dir="auto" className={cn('rounded-sm border border-foreground/60 px-3 py-2 text-sm whitespace-pre-line', minHeight)}>
      {value ? value : <span className="text-muted-foreground">—</span>}
    </div>
  )
}

/** A diary day's heading: the black "Day 1" tab, and DATE on the right, over a rule. */
export function DayHeading({ dayNo, date }: { dayNo: number; date: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 border-b-2 border-foreground/80">
      <h3 className="print-exact bg-foreground px-3 py-0.5 text-base font-semibold text-background">Day {dayNo}</h3>
      <div className="pb-0.5 text-sm font-medium">DATE: {date}</div>
    </div>
  )
}
