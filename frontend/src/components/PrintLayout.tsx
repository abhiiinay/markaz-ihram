import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Download } from 'lucide-react'
import { useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import { Button } from '@/components/ui/button'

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
    <div className="space-y-5 print:space-y-0">
      <div className="mx-auto max-w-[210mm] space-y-1.5 print:hidden">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              {backLabel}
            </Link>
            <h1 className="mt-1 truncate text-xl font-semibold tracking-tight">{title}</h1>
          </div>
          <Button type="button" size="lg" className="shrink-0" disabled={preparing || printing} onClick={handlePrint}>
            <Download aria-hidden="true" />
            {preparing ? 'Preparing…' : 'Save as PDF'}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          In the print window, choose &apos;Save as PDF&apos;, and under More settings untick &apos;Headers and footers&apos;.
        </p>
      </div>

      <div className="mx-auto max-w-[210mm] rounded-xl border bg-white p-6 shadow-xs sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        {children}
      </div>

      <footer className="hidden print:fixed print:inset-x-0 print:bottom-0 print:block print:border-t print:border-neutral-300 print:bg-white print:pt-1 print:text-[8pt] print:text-neutral-600">
        Confidential · Printed by {userName} on {printedAt} · Markaz IHRAM
      </footer>
    </div>
  )
}
