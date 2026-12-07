import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { getErrorMessage } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { formatDate } from '@/lib/dates'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { selectClass } from '@/components/FormField'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { downloadExport } from '@/features/exports/download'
import { listClients, listPsychologists, type ClientFilters } from './api'
import { caseStatusLabels, genderLabels } from './options'
import { FollowupBadge, FollowupsPanel } from './Sessions'

/** The client table: a psychologist's own clients, or everyone's for the admin. */
export default function CounselingListPage() {
  const location = useLocation()
  const notice = (location.state as { notice?: string } | null)?.notice
  const me = useMe()
  const isAdmin = me.data?.role === 'admin'
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<ClientFilters>({ q: '', status: 'active', psychologist_id: '', page: 1 })
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const handleExport = async () => {
    setExporting(true)
    setExportError(null)
    try {
      await downloadExport('counseling-clients', filters)
    } catch (e) {
      setExportError(e instanceof Error ? e.message : getErrorMessage(e))
    } finally {
      setExporting(false)
    }
  }

  // Search as you type, after a short pause.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => (current.q === search.trim() ? current : { ...current, q: search.trim(), page: 1 }))
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const clients = useQuery({
    queryKey: ['counseling', 'clients', filters],
    queryFn: () => listClients(filters),
    placeholderData: keepPreviousData,
  })

  const psychologists = useQuery({
    queryKey: ['counseling', 'psychologists'],
    queryFn: listPsychologists,
    enabled: isAdmin,
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{isAdmin ? 'Counseling clients' : 'My clients'}</h1>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="lg" disabled={exporting} onClick={handleExport}>
            <Download aria-hidden="true" />
            {exporting ? 'Preparing…' : 'Export to Excel'}
          </Button>
          <Link to="/counseling/new" className={buttonVariants({ size: 'lg' })}>
            New client
          </Link>
        </div>
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {exportError && <ErrorNotice>{exportError}</ErrorNotice>}

      <FollowupsPanel />

      <div className={isAdmin ? 'grid gap-2 sm:grid-cols-[1fr_auto_auto]' : 'grid gap-2 sm:grid-cols-[1fr_auto]'}>
        <Input
          type="search"
          placeholder="Search name, phone or Reg. No"
          aria-label="Search clients"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Status"
          className={selectClass}
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value as ClientFilters['status'], page: 1 }))}
        >
          <option value="active">Active</option>
          <option value="closed">Closed</option>
          <option value="all">All</option>
        </select>
        {isAdmin && (
          <select
            aria-label="Psychologist"
            className={selectClass}
            value={filters.psychologist_id}
            onChange={(e) => setFilters((f) => ({ ...f, psychologist_id: e.target.value, page: 1 }))}
          >
            <option value="">All psychologists</option>
            {psychologists.data?.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {clients.isPending ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : clients.isError ? (
        <ErrorNotice>{getErrorMessage(clients.error)}</ErrorNotice>
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Reg. No</th>
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Phone</th>
                  {isAdmin && <th className="hidden px-3 py-2 font-medium sm:table-cell">Psychologist</th>}
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Last activity</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Next follow-up</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Sessions</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {clients.data.data.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">
                      {filters.q || filters.psychologist_id || filters.status !== 'active'
                        ? 'No clients match these filters.'
                        : 'No clients yet. Use New client to enrol the first one.'}
                    </td>
                  </tr>
                )}
                {clients.data.data.map((client) => (
                  <tr key={client.id} className="border-t">
                    <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{client.file_no}</td>
                    <td className="px-3 py-2">
                      <Link to={`/counseling/${client.id}`} className="font-medium hover:underline">
                        {client.name}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {genderLabels[client.gender]}, {client.age}
                        <span className="md:hidden"> · {client.phone}</span>
                      </div>
                      {isAdmin && <div className="text-xs text-muted-foreground sm:hidden">{client.psychologist.name}</div>}
                    </td>
                    <td className="hidden px-3 py-2 md:table-cell">{client.phone}</td>
                    {isAdmin && <td className="hidden px-3 py-2 sm:table-cell">{client.psychologist.name}</td>}
                    <td className="hidden px-3 py-2 lg:table-cell">{formatDate(client.last_activity_on)}</td>
                    <td className="hidden px-3 py-2 md:table-cell">
                      {client.status === 'active' && client.next_followup_on ? <FollowupBadge next={client.next_followup_on} /> : '—'}
                    </td>
                    <td className="hidden px-3 py-2 lg:table-cell">{client.sessions_count}</td>
                    <td className="px-3 py-2">
                      <span
                        className={
                          client.status === 'active'
                            ? 'rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800'
                            : 'rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground'
                        }
                      >
                        {caseStatusLabels[client.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {clients.data.meta.total === 0
                ? 'No clients'
                : `${clients.data.meta.from}–${clients.data.meta.to} of ${clients.data.meta.total}`}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={filters.page <= 1}
                onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={filters.page >= clients.data.meta.last_page}
                onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
