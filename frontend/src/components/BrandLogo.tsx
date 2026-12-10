import { cn } from '@/lib/utils'

/**
 * The Markaz arches on a white tile, so the dark blue reads on any background.
 * The logo file has a sliver of the next letter at its right edge, so it is cropped.
 * BASE_URL is / on the laptop and /spa/ in the built portal, so the picture loads in both.
 */
export default function BrandLogo({ size = 44, className }: { size?: number; className?: string }) {
  const height = Math.round(size * 0.55)
  const width = Math.round(height * 1.32 * 0.97)
  return (
    <span
      aria-hidden="true"
      className={cn('flex shrink-0 items-center justify-center rounded-xl bg-white', className)}
      style={{ width: size, height: size }}
    >
      <span className="block overflow-hidden" style={{ width, height }}>
        <img src={`${import.meta.env.BASE_URL}markaz-logo.png`} alt="" className="h-full w-auto max-w-none" />
      </span>
    </span>
  )
}
