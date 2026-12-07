import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Download } from 'lucide-react'
import { useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import { Button, buttonVariants } from '@/components/ui/button'
import IdleTimeout from '@/components/IdleTimeout'

type Props = {
  backTo: string
  backLabel: string
  title: string
  fileName: string
  preparing?: boolean
  onBeforePrint: () => Promise<void>
  children: ReactNode
}

/**
 * Print-ready A4 shell for client files and training booklets.
 * Sets document.title to fileName so browser "Save as PDF" uses it as the default filename.
 */
export default function PrintLayout({
  backTo,
  backLabel,
  title,
  fileName,
  preparing = false,
  onBeforePrint,
  children,
}: Props) {
  const me = useMe()
  const [printing, setPrinting] = useState(false)
  const [printedAt, setPrintedAt] = useState(() => formatDateTime(new Date().toISOString()) ?? '')

  useEffect(() => {
    const previous = document.title
    document.title = fileName
    return () => {
      document.title = previous
    }
  }, [fileName])

  const handlePrint = async () => {
    setPrintedAt(formatDateTime(new Date().toISOString()) ?? '')
    setPrinting(true)
    try {
      await onBeforePrint().catch(() => undefined)
    } finally {
      setPrinting(false)
    }
    document.title = fileName
    window.print()
  }

  const userName = me.data?.name ?? 'Staff'

  return (
    <div className="min-h-svh bg-muted/40 pb-10 print:min-h-0 print:bg-white print:pb-0">
      <IdleTimeout />

      <header className="sticky top-0 z-20 border-b bg-background px-4 py-3 print:hidden">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link to={backTo} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              ← {backLabel}
            </Link>
            <h1 className="truncate font-semibold">{title}</h1>
          </div>
          <div className="flex flex-col items-end gap-1">
            <Button type="button" size="lg" disabled={preparing || printing} onClick={handlePrint}>
              <Download aria-hidden="true" />
              {preparing ? 'Preparing…' : 'Save as PDF'}
            </Button>
            <p className="text-xs text-muted-foreground">
              In the print window, choose &apos;Save as PDF&apos;, and under More settings untick &apos;Headers and footers&apos;.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto mt-6 max-w-[210mm] bg-white p-6 shadow-sm sm:p-10 print:mt-0 print:max-w-none print:p-0 print:shadow-none">
        {children}
      </main>

      <footer className="hidden print:fixed print:inset-x-0 print:bottom-0 print:block print:border-t print:border-neutral-300 print:bg-white print:pt-1 print:text-[8pt] print:text-neutral-600">
        Confidential · Printed by {userName} on {printedAt} · Markaz IHRAM
      </footer>
    </div>
  )
}
