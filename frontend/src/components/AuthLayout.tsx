import type { ReactNode } from 'react'
import BrandLogo from '@/components/BrandLogo'

type Props = {
  title: string
  subtitle?: string
  children: ReactNode
}

/** The frame around sign in, forgot password and choose password: brand panel on the left, the form on the right. */
export default function AuthLayout({ title, subtitle, children }: Props) {
  return (
    <div className="flex min-h-svh">
      <aside className="relative hidden w-[46%] max-w-xl shrink-0 flex-col overflow-hidden bg-sidebar p-12 text-sidebar-foreground md:flex">
        <BrandLogo size={84} />
        <p className="mt-8 text-4xl leading-tight font-bold text-white">Markaz IHRAM</p>
        <p className="mt-2 max-w-sm text-sm font-medium tracking-wide text-[#9AD3F5] uppercase">
          Institute of Human Resources Activation and Management
        </p>
        <p className="mt-7 max-w-sm text-lg leading-relaxed">
          Counseling and remedial programme portal for the Markaz IHRAM team.
        </p>
        <div className="relative z-10 mt-auto text-sm leading-relaxed">
          <p>Ph: 0495 2805258</p>
          <p>info@ihram.org · www.ihram.org</p>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-36 -bottom-36 size-[420px] rounded-full border-[56px] border-[#0B6FB8]/35 shadow-[0_0_0_56px_rgba(0,149,218,0.14)]"
        />
      </aside>

      <main className="flex flex-1 items-center justify-center bg-[#F3F7FB] p-6 md:p-8">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-3 md:hidden">
            <BrandLogo size={44} className="border" />
            <span className="text-lg font-bold">Markaz IHRAM</span>
          </div>
          <h1 className="text-3xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1.5 text-muted-foreground">{subtitle}</p>}
          <div className="mt-7 flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-sm">{children}</div>
          <p className="mt-5 text-center text-xs text-muted-foreground">Confidential. For authorised staff only.</p>
        </div>
      </main>
    </div>
  )
}
