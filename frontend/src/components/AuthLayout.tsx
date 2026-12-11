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
    <div className="flex min-h-svh flex-col bg-white md:flex-row">
      <aside className="relative hidden w-[46%] max-w-xl shrink-0 flex-col overflow-hidden bg-sidebar p-12 text-sidebar-foreground md:flex">
        <BrandLogo wide className="w-64 px-3.5 py-2.5" />
        <p className="mt-8 text-4xl leading-tight font-bold text-white">Markaz IHRAM</p>
        <p className="mt-2 max-w-sm text-sm font-medium tracking-wide text-[#9AD3F5] uppercase">
          Institute of Human Resources Activation and Management
        </p>
        <p className="mt-7 max-w-sm text-lg leading-relaxed">
          Counseling and remedial programme portal for the Markaz IHRAM team.
        </p>
        <div className="relative z-10 mt-auto text-sm leading-relaxed">
          <p>Ph: +91 88910 00155</p>
          <p>info@ihram.org · www.ihram.org</p>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-36 -bottom-36 size-[420px] rounded-full border-[56px] border-[#0B6FB8]/35 shadow-[0_0_0_56px_rgba(0,149,218,0.14)]"
        />
      </aside>

      <div className="relative overflow-hidden bg-sidebar px-6 pt-8 pb-20 text-center text-sidebar-foreground md:hidden">
        <BrandLogo wide className="relative z-10 mx-auto w-64 px-3 py-2 shadow-sm" />
        <p className="relative z-10 mt-3 text-xs font-medium text-[#9AD3F5]">
          Counseling and remedial programme portal
        </p>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -bottom-24 size-60 rounded-full border-[32px] border-[#0B6FB8]/35 shadow-[0_0_0_32px_rgba(0,149,218,0.14)]"
        />
      </div>

      <main className="relative z-10 -mt-12 flex flex-1 items-center justify-center px-5 pb-8 md:mt-0 md:p-8">
        <div className="w-full max-w-sm">
          <div className="hidden md:block">
            <h1 className="text-3xl font-bold">{title}</h1>
            {subtitle && <p className="mt-1.5 text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-md md:mt-7 md:shadow-sm">
            <div className="md:hidden">
              <h1 className="text-2xl font-bold">{title}</h1>
              {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
            </div>
            {children}
          </div>
          <p className="mt-5 text-center text-xs text-muted-foreground">Confidential. For authorised staff only.</p>
          <p className="mt-1 text-center text-xs text-muted-foreground md:hidden">
            Ph: 0495 2805258 · info@ihram.org
          </p>
        </div>
      </main>
    </div>
  )
}
