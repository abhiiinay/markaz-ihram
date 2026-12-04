import type { ReactNode } from 'react'

export function SuccessNotice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
      {children}
    </p>
  )
}

export function ErrorNotice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      {children}
    </p>
  )
}
