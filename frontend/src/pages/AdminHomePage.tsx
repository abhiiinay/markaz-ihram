import { Link } from 'react-router'
import { buttonVariants } from '@/components/ui/button'
import { useMe } from '@/lib/auth'

// Placeholder until the dashboard counts arrive with Counseling and Remedial.
export default function AdminHomePage() {
  const me = useMe()

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p className="text-muted-foreground">Counts, missed updates and overdue follow-ups will appear here.</p>
      {me.data?.role === 'admin' && (
        <Link to="/staff" className={buttonVariants({ size: 'lg' })}>
          Manage staff
        </Link>
      )}
    </div>
  )
}
