/** A small rounded badge showing whether an account is active. */
export default function StatusPill({ active }: { active: boolean }) {
  return (
    <span
      className={
        active
          ? 'inline-flex items-center gap-1.5 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800'
          : 'inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground'
      }
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${active ? 'bg-green-600' : 'bg-muted-foreground/60'}`} />
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}
