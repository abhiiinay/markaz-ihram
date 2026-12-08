import { useEffect } from 'react'

const baseTitle = 'Markaz IHRAM'

/**
 * Puts the page's name in the browser tab: "Aby Thomas | Markaz IHRAM".
 * Pass nothing while the name is still loading; the tab keeps the plain name until it arrives.
 */
export function usePageTitle(title: string | null | undefined) {
  useEffect(() => {
    if (!title) return
    document.title = `${title} | ${baseTitle}`
    return () => {
      document.title = baseTitle
    }
  }, [title])
}
