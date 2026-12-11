import { cn } from '@/lib/utils'

/**
 * The Markaz IHRAM logo on a white tile so it reads cleanly on any background.
 * BASE_URL is / on the laptop and /spa/ in the built portal, so the picture loads in both.
 */
export default function BrandLogo({
  size = 44,
  wide = false,
  className,
}: {
  size?: number
  wide?: boolean
  className?: string
}) {
  if (wide) {
    return (
      <span
        className={cn(
          'flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white px-2.5 py-1.5',
          className,
        )}
      >
        <img
          src={`${import.meta.env.BASE_URL}markaz-logo.jpg`}
          alt="Markaz IHRAM"
          className="h-full w-full object-contain"
        />
      </span>
    )
  }

  return (
    <span
      aria-hidden="true"
      className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1', className)}
      style={{ width: size, height: size }}
    >
      <img src={`${import.meta.env.BASE_URL}markaz-logo.jpg`} alt="" className="h-full w-full object-contain" />
    </span>
  )
}
