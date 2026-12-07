import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
]

export default function DeletedRecordsPage() {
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
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setError(null)
      setNotice(`Restored ${item.name}.`)
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Deleted records</h1>
        <p className="text-sm text-muted-foreground">
          Soft-deleted records stay here until restored. Nothing is permanently deleted.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-2" role="tablist" aria-label="Deleted record types">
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
              'min-h-11 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              type === tab.type ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      {query.isPending ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : query.isError ? (
        <ErrorNotice>{getErrorMessage(query.error)}</ErrorNotice>
      ) : query.data.length === 0 ? (
        <p className="rounded-lg border p-6 text-center text-muted-foreground">No deleted records here.</p>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {query.data.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 space-y-1">
                <p className="font-medium">
                  {item.name} <span className="text-xs text-muted-foreground">· {item.number}</span>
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
                Restore
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

