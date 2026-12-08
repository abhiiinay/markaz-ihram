import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw, Trash2 } from 'lucide-react'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage } from '@/lib/api'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { listDeleted, restoreDeleted, type DeletedType } from './api'

const tabs: { type: DeletedType; label: string }[] = [
  { type: 'counseling-clients', label: 'Counseling clients' },
  { type: 'remedial-students', label: 'Remedial students' },
  { type: 'training-records', label: 'Training records' },
  { type: 'staff-accounts', label: 'Staff accounts' },
]

export default function DeletedRecordsPage() {
  usePageTitle('Deleted records')
  const queryClient = useQueryClient()
  const [type, setType] = useState<DeletedType>('counseling-clients')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['deleted', type],
    queryFn: () => listDeleted(type),
  })

  const restore = useMutation({
    mutationFn: (item: { id: number; name: string }) => restoreDeleted(type, item.id),
    onSuccess: async (_data, item) => {
      await queryClient.invalidateQueries({ queryKey: ['deleted'] })
      await queryClient.invalidateQueries({ queryKey: ['counseling'] })
      await queryClient.invalidateQueries({ queryKey: ['remedial'] })
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setError(null)
      setNotice(`Restored ${item.name}.`)
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
          <Trash2 className="size-[22px]" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Deleted records</h1>
          <p className="text-sm text-muted-foreground">
            Soft-deleted records stay here until restored. Nothing is permanently deleted.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-3" role="tablist" aria-label="Deleted record types">
        {tabs.map((tab) => (
          <button
            key={tab.type}
            type="button"
            role="tab"
            aria-selected={type === tab.type}
            onClick={() => {
              setType(tab.type)
              setNotice(null)
              setError(null)
            }}
            className={cn(
              'min-h-10 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
              type === tab.type
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-card text-muted-foreground hover:bg-accent/50 hover:text-foreground',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      {query.isPending ? (
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground shadow-xs">Loading…</div>
      ) : query.isError ? (
        <ErrorNotice>{getErrorMessage(query.error)}</ErrorNotice>
      ) : query.data.length === 0 ? (
        <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground shadow-xs">No deleted records here.</p>
      ) : (
        <div className="divide-y rounded-xl border bg-card shadow-xs">
          {query.data.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:bg-accent/25">
              <div className="min-w-0 space-y-1">
                <p className="font-medium">
                  {item.name} <span className="font-mono text-xs text-muted-foreground">· {item.number}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Deleted {formatDateTime(item.deleted_at) ?? '—'}
                  {item.deleted_by && ` by ${item.deleted_by}`}
                </p>
                {item.reason && <p className="text-xs text-muted-foreground">Reason: {item.reason}</p>}
              </div>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={restore.isPending}
                onClick={() => restore.mutate({ id: item.id, name: item.name })}
              >
                <RotateCcw aria-hidden="true" />
                Restore
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

