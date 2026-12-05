import { Link } from 'react-router'
import { roleLabels } from '@/lib/auth'

const choices = [
  {
    type: 'psychologist',
    description: 'Sees counseling clients. Can record an RCI CRR number.',
  },
  {
    type: 'teacher',
    description: 'Runs the 15-day remedial programmes and fills the daily updates.',
  },
] as const

/** First step of adding staff (/staff/new): choose the kind of staff member. */
export default function StaffTypePage() {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <Link to="/staff" className="text-sm text-muted-foreground hover:underline">
          ← Staff
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">Add staff</h1>
        <p className="text-sm text-muted-foreground">Who are you adding?</p>
      </div>

      <div className="grid gap-3">
        {choices.map((choice) => (
          <Link
            key={choice.type}
            to={`/staff/new/${choice.type}`}
            className="rounded-lg border p-4 hover:border-primary hover:bg-muted/50"
          >
            <div className="font-semibold">{roleLabels[choice.type]}</div>
            <div className="text-sm text-muted-foreground">{choice.description}</div>
          </Link>
        ))}
      </div>
    </div>
  )
}
