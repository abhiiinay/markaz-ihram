import { AlertDialog } from '@base-ui/react/alert-dialog'
import { Button } from '@/components/ui/button'

type Props = {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  /** Red confirm button, for actions that lock someone out or delete something. */
  destructive?: boolean
  onConfirm: () => void
  onClose: () => void
}

/**
 * A modal that asks "are you sure?" before a risky action.
 * Esc, clicking outside and Cancel all close it without doing anything.
 */
export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  onConfirm,
  onClose,
}: Props) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] animate-in fade-in-0" />
        <AlertDialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <AlertDialog.Popup className="w-full max-w-sm space-y-4 rounded-xl border bg-background p-5 shadow-xl outline-none animate-in fade-in-0 zoom-in-95">
            <div className="space-y-1.5">
              <AlertDialog.Title className="text-lg font-semibold">{title}</AlertDialog.Title>
              <AlertDialog.Description className="text-sm text-muted-foreground">
                {description}
              </AlertDialog.Description>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <AlertDialog.Close render={<Button type="button" variant="outline" size="lg" />}>
                Cancel
              </AlertDialog.Close>
              <Button
                type="button"
                size="lg"
                variant={destructive ? 'destructive' : 'default'}
                onClick={onConfirm}
              >
                {confirmLabel}
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
