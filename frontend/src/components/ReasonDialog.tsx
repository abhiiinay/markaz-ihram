import { useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'

type Props = {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  reasonLabel?: string
  placeholder?: string
  destructive?: boolean
  pending?: boolean
  error?: string | null
  onConfirm: (reason: string) => void
  onClose: () => void
}

/**
 * Confirmation modal that requires a short written reason (e.g., Delete or Discontinue).
 */
export default function ReasonDialog({
  open,
  title,
  description,
  confirmLabel,
  reasonLabel = 'Reason',
  placeholder = 'Enter a reason…',
  destructive = false,
  pending = false,
  error = null,
  onConfirm,
  onClose,
}: Props) {
  const [reason, setReason] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)

  const handleClose = () => {
    setReason('')
    setValidationError(null)
    onClose()
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = reason.trim()
    if (!trimmed) {
      setValidationError('Please enter a reason.')
      return
    }
    setValidationError(null)
    onConfirm(trimmed)
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && handleClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] animate-in fade-in-0" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <Dialog.Popup className="w-full max-w-md space-y-4 rounded-xl border bg-background p-5 shadow-xl outline-none animate-in fade-in-0 zoom-in-95">
            <div className="space-y-1.5">
              <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
              <Dialog.Description className="text-sm text-muted-foreground">{description}</Dialog.Description>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="dialog-reason">{reasonLabel}</Label>
                <Textarea
                  id="dialog-reason"
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={placeholder}
                />
                {(validationError || error) && (
                  <p className="text-sm text-destructive">{validationError ?? error}</p>
                )}
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Dialog.Close render={<Button type="button" variant="outline" size="lg" disabled={pending} />}>
                  Cancel
                </Dialog.Close>
                <Button
                  type="submit"
                  size="lg"
                  variant={destructive ? 'destructive' : 'default'}
                  disabled={pending}
                >
                  {pending ? 'Saving…' : confirmLabel}
                </Button>
              </div>
            </form>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

