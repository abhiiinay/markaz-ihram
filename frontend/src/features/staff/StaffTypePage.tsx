import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, BookOpen, Check, Info, MessageSquare } from 'lucide-react'
import { usePageTitle } from '@/lib/pageTitle'
import { roleLabels } from '@/lib/auth'
import { buttonVariants } from '@/components/ui/button-variants'
import { getStaffCounts } from './api'

const choices = [
  {
    type: 'psychologist',
    icon: MessageSquare,
    iconBg: 'bg-accent text-primary',
    description: 'Sees counseling clients, writes the sessions and keeps the follow-ups on time.',
    canOpen: [
      'Dashboard with their follow-ups',
      'Their own counseling clients',
      'Client files and sessions, saved as PDF',
    ],
    asksFor: [
      'Name, gender and contact details',
      'Designation and RCI CRR No',
      'Qualifications, work history, languages',
    ],
    cta: 'Add counseling psychologist',
    singular: 'counseling psychologist',
    plural: 'counseling psychologists',
  },
  {
    type: 'teacher',
    icon: BookOpen,
    iconBg: 'bg-amber-50 text-amber-700',
    description: 'Assesses students, runs remedial training and writes the daily diary.',
    canOpen: [
      "Dashboard with today's diaries",
      'Assessments of their students',
      'Training records and the diary',
    ],
    asksFor: [
      'Name, gender and contact details',
      'Designation',
      'Qualifications, work history, languages',
    ],
    cta: 'Add remedial teacher',
    singular: 'remedial teacher',
    plural: 'remedial teachers',
  },
] as const

/** First step of adding staff (/staff/new): choose the kind of staff member. */
export default function StaffTypePage() {
  usePageTitle('Add staff')
  const counts = useQuery({
    queryKey: ['staff', 'counts'],
    queryFn: getStaffCounts,
  })

  return (
    <div className="space-y-6">
      <div>
        <Link to="/staff" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Staff
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Add staff</h1>
        <p className="text-sm text-muted-foreground">
          <span>Who are you adding?</span> The next page has the right form for that role.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {choices.map((choice) => {
          const Icon = choice.icon
          const count = counts.data?.roles[choice.type]
          return (
            <div key={choice.type} className="flex flex-col justify-between gap-5 rounded-xl border bg-card p-6 shadow-xs">
              <div className="space-y-5">
                <div className="flex items-start gap-4">
                  <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${choice.iconBg}`}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold leading-tight">{roleLabels[choice.type]}</h2>
                    <p className="text-sm text-muted-foreground">{choice.description}</p>
                  </div>
                </div>

                <div className="grid gap-4 rounded-lg bg-muted/50 p-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">What they can open</p>
                    <ul className="space-y-1.5 text-xs text-foreground">
                      {choice.canOpen.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">The next form asks for</p>
                    <ul className="space-y-1.5 text-xs text-foreground">
                      {choice.asksFor.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-muted-foreground">
                  {count !== undefined
                    ? `${count} ${count === 1 ? choice.singular : choice.plural} on staff now`
                    : ''}
                </span>
                <Link
                  to={`/staff/new/${choice.type}`}
                  aria-label={roleLabels[choice.type]}
                  className={buttonVariants({ size: 'lg' })}
                >
                  {choice.cta}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border border-dashed bg-card px-4 py-3 text-xs text-muted-foreground">
        <Info className="size-4 shrink-0" aria-hidden="true" />
        <span>You never set a staff password. When you save, they get an email with a link to choose their own.</span>
      </div>
    </div>
  )
}
