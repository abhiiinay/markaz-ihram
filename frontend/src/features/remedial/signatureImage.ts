/** A typed name drawn as a signature image (PNG), for when signing by hand is not possible. */
export function textToSignatureBlob(text: string): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = 420
  canvas.height = 120
  const ctx = canvas.getContext?.('2d')
  if (!ctx) return Promise.resolve(new Blob([text], { type: 'image/png' }))
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#111827'
  ctx.font = 'italic 34px Georgia, serif'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 16, canvas.height / 2, canvas.width - 32)
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'))
}
