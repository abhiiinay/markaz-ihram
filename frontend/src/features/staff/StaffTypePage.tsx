import { Link } from 'react-router'
import { ArrowLeft, BookOpen, HeartHandshake } from 'lucide-react'
import { usePageTitle } from '@/lib/pageTitle'
import { roleLabels } from '@/lib/auth'

const choices = [
  {
    type: 'psychologist',
    icon: HeartHandshake,
    description: 'Sees counseling clients. Can record an RCI CRR number.',
  },
  {
    type: 'teacher',
    icon: BookOpen,
    description: 'Runs the 15-day remedial programmes and fills the daily updates.',
  },
] as const

/** First step of adding staff (/staff/new): choose the kind of staff member. */
export default function StaffTypePage() {
  usePageTitle('Add staff')
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <Link to="/staff" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Staff
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Add staff</h1>
        <p className="text-sm text-muted-foreground">Who are you adding?</p>
      </div>

      <div className="grid gap-3">
        {choices.map((choice) => {
          const Icon = choice.icon
          return (
            <Link
              key={choice.type}
              to={`/staff/new/${choice.type}`}
              className="flex items-start gap-4 rounded-xl border bg-card p-5 shadow-xs transition-colors hover:border-primary hover:bg-accent/35"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <div className="font-semibold">{roleLabels[choice.type]}</div>
                <div className="text-sm text-muted-foreground">{choice.description}</div>
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
