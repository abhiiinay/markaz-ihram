import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

export type SignaturePadHandle = {
  /** The drawing as a PNG, or null when nothing has been drawn. */
  toBlob: () => Promise<Blob | null>
  clear: () => void
}

const HEIGHT = 160

/** A box to sign in with a finger, stylus or mouse. */
const SignaturePad = forwardRef<SignaturePadHandle, { label: string }>(function SignaturePad({ label }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [hasInk, setHasInk] = useState(false)

  // Match the canvas's pixels to its size on screen, so lines stay sharp on phones.
  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext?.('2d')
    if (!element || !context) return
    const ratio = window.devicePixelRatio || 1
    const width = element.clientWidth || 300
    element.width = width * ratio
    element.height = HEIGHT * ratio
    context.scale(ratio, ratio)
    context.lineWidth = 2.5
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.strokeStyle = '#111827'
  }, [])

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    const context = event.currentTarget.getContext('2d')
    if (!context) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drawing.current = true
    const { x, y } = point(event)
    context.beginPath()
    context.moveTo(x, y)
    // A tap leaves a dot.
    context.lineTo(x + 0.01, y + 0.01)
    context.stroke()
    setHasInk(true)
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    const context = event.currentTarget.getContext('2d')
    if (!context) return
    const { x, y } = point(event)
    context.lineTo(x, y)
    context.stroke()
  }

  const stop = () => {
    drawing.current = false
  }

  function clear() {
    const element = canvas.current
    const context = element?.getContext?.('2d')
    if (element && context) {
      context.save()
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, element.width, element.height)
      context.restore()
    }
    setHasInk(false)
  }

  useImperativeHandle(ref, () => ({
    clear,
    toBlob: () =>
      new Promise((resolve) => {
        if (!hasInk || !canvas.current) return resolve(null)
        canvas.current.toBlob((blob) => resolve(blob), 'image/png')
      }),
  }))

  return (
    <div className="space-y-1.5">
      <canvas
        ref={canvas}
        aria-label={label}
        role="img"
        className="w-full touch-none rounded-lg border bg-white"
        style={{ height: HEIGHT }}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
        onPointerLeave={stop}
      />
      <p className="text-xs text-muted-foreground">
        {hasInk ? 'Looks good? Press Save signature.' : 'Sign inside the box with your finger or a pen.'}
      </p>
    </div>
  )
})

export default SignaturePad
