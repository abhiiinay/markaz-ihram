// Placeholder for screens not built yet.
export default function ComingSoonPage({ title }: { title: string }) {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-muted-foreground">This part of the portal is still being built.</p>
    </div>
  )
}
