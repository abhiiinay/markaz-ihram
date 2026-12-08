import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { parseId, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage } from '@/lib/api'
import { roleLabels, useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import Avatar from '@/components/Avatar'
import ConfirmDialog from '@/components/ConfirmDialog'
import StatusPill from '@/components/StatusPill'
import { Button, buttonVariants } from '@/components/ui/button'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { deleteStaff, getStaff, sendStaffPasswordReset, setStaffActive } from './api'
import StaffDetails, { Row, Section } from './StaffDetails'

/** Everything about one staff member (/staff/:id). Editing is a separate page. */
export default function StaffDetailPage() {
  const id = parseId(useParams().id)
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as { notice?: string; error?: string } | null
  const me = useMe()
  const queryClient = useQueryClient()
  const [notice, setNotice] = useState<string | null>(state?.notice ?? null)
  const [error, setError] = useState<string | null>(state?.error ?? null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const staff = useQuery({ queryKey: ['staff', 'detail', id], queryFn: () => getStaff(id) })
  usePageTitle(staff.data?.name)
  useCanonicalPath(staff.data ? `/staff/${withSlug(id, staff.data.name)}` : null)

  const toggleActive = useMutation({
    mutationFn: (active: boolean) => setStaffActive(id, active),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['staff', 'detail', id], updated)
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      setNotice(updated.is_active ? 'Account activated.' : 'Account deactivated. They have been signed out everywhere.')
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const resetLink = useMutation({
    mutationFn: () => sendStaffPasswordReset(id),
    onSuccess: (message) => setNotice(message),
    onError: (e) => setError(getErrorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: () => deleteStaff(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      navigate('/staff', { state: { notice: `Deleted ${staff.data?.name ?? 'staff account'}.` } })
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  if (staff.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (staff.isError) return <ErrorNotice>{getErrorMessage(staff.error)}</ErrorNotice>

  const user = staff.data
  const isSelf = me.data?.id === user.id

  function changeStatus() {
    setNotice(null)
    setError(null)
    // Activating is harmless. Deactivating signs them out, so it asks first.
    if (user.is_active) return setConfirmOpen(true)
    toggleActive.mutate(true)
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <ConfirmDialog
        open={confirmOpen}
        title={`Deactivate ${user.name}?`}
        description="They will be signed out everywhere and cannot log in until you activate them again. Their records stay."
        confirmLabel="Deactivate"
        destructive
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false)
          toggleActive.mutate(false)
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        title={`Delete ${user.name}?`}
        description="This moves their staff account to Deleted records. You can restore it later."
        confirmLabel="Delete"
        destructive
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false)
          remove.mutate()
        }}
      />
      <Link to="/staff" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Staff
      </Link>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <div className="flex flex-col items-center gap-4 rounded-xl border bg-card p-6 text-center sm:flex-row sm:text-left">
        <Avatar name={user.name} photoUrl={user.photo_url} className="size-24" textClass="text-3xl" />
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-2xl font-semibold">{user.name}</h1>
          <p className="text-sm text-muted-foreground">{user.designation || roleLabels[user.role]}</p>
          <div className="pt-1">
            <StatusPill active={user.is_active} />
          </div>
        </div>
        <Link to={`/staff/${user.id}/edit`} className={buttonVariants({ size: 'lg' })}>
          <Pencil aria-hidden="true" />
          Edit
        </Link>
      </div>

      <StaffDetails user={user} />

      <Section title="Account">
        <dl className="space-y-2">
          <Row label="Status">{user.is_active ? 'Active' : 'Inactive'}</Row>
          <Row label="Last login">{formatDateTime(user.last_login_at) ?? 'Never'}</Row>
          <Row label="Created">{formatDateTime(user.created_at) ?? '—'}</Row>
        </dl>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            disabled={resetLink.isPending}
            onClick={() => {
              setNotice(null)
              setError(null)
              resetLink.mutate()
            }}
          >
            Send password reset link
          </Button>
          {!isSelf && (
            <>
              <Button
                type="button"
                variant={user.is_active ? 'destructive' : 'outline'}
                disabled={toggleActive.isPending || remove.isPending}
                onClick={changeStatus}
              >
                {user.is_active ? 'Deactivate' : 'Activate'}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={toggleActive.isPending || remove.isPending}
                onClick={() => {
                  setNotice(null)
                  setError(null)
                  setDeleteOpen(true)
                }}
              >
                <Trash2 aria-hidden="true" />
                Delete
              </Button>
            </>
          )}
        </div>
      </Section>
    </div>
  )
}
