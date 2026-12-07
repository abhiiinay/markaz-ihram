import { isAxiosError } from 'axios'
import { api, getErrorMessage } from '@/lib/api'

export type ExportType = 'counseling-clients' | 'remedial-students' | 'training-records'

function filenameFromDisposition(header: string | undefined, fallback: string): string {
  if (!header) return fallback
  const match = header.match(/filename="?([^";]+)"?/i)
  return match?.[1] ?? fallback
}

export async function downloadExport(
  type: ExportType,
  params: Record<string, string | number | undefined>,
): Promise<void> {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([key, value]) => key !== 'page' && value !== '' && value !== undefined),
  )

  try {
    const response = await api.get<Blob>(`/api/exports/${type}`, {
      params: cleanParams,
      responseType: 'blob',
    })

    const filename = filenameFromDisposition(
      response.headers['content-disposition'],
      `markaz-${type}.xlsx`,
    )
    const url = URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  } catch (error) {
    if (isAxiosError(error) && error.response?.data instanceof Blob) {
      try {
        const text = await error.response.data.text()
        const parsed = JSON.parse(text) as { message?: string }
        if (parsed.message) {
          throw new Error(parsed.message)
        }
      } catch (inner) {
        if (inner instanceof Error && inner.message && !inner.message.startsWith('Unexpected')) {
          throw inner
        }
      }
    }
    throw new Error(getErrorMessage(error))
  }
}

