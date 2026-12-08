import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'

function decode(path: string): string {
  try {
    return decodeURI(path)
  } catch {
    return path
  }
}

/**
 * Once a record's name is known, swaps the address for the one with the name in it
 * (/staff/6 becomes /staff/6-fathima-rahman) without adding a back-button step.
 * Pass null while the record is still loading.
 */
export function useCanonicalPath(path: string | null) {
  const { pathname, search, hash, state } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (path && decode(pathname) !== path) {
      navigate({ pathname: path, search, hash }, { replace: true, state })
    }
  }, [path, pathname, search, hash, state, navigate])
}
