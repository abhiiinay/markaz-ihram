import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { fetchSessionTimeout, keepSessionAlive, logoutForIdle } from '@/features/profile/api'

const WARNING_SECONDS = 60
/** While the user is busy, the server hears from the app at least this often, so a long form never loses its session. */
const KEEP_ALIVE_MS = 5 * 60_000
const STORAGE_KEY = 'markaz:last-activity'
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const

// Shared between tabs through localStorage, so working in one tab keeps the others open.
let lastActivityInMemory = Date.now()

function readLastActivity(): number {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY))
    return Math.max(lastActivityInMemory, Number.isFinite(stored) ? stored : 0)
  } catch {
    return lastActivityInMemory
  }
}

function writeLastActivity(time: number) {
  lastActivityInMemory = time
  try {
    localStorage.setItem(STORAGE_KEY, String(time))
  } catch {
    // Storage can be unavailable (private mode); this tab still works from memory.
  }
}

function formatLeft(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/**
 * Logs the user out after the server's idle limit (SESSION_LIFETIME, 30 minutes),
 * with a one-minute warning first. Counseling records are private, so a computer
 * left open must not stay logged in.
 */
export default function IdleTimeout() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const timeout = useQuery({ queryKey: ['session-timeout'], queryFn: fetchSessionTimeout, staleTime: Infinity, retry: false })
  const minutes = timeout.data
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const lastPing = useRef(0)
  const loggedOut = useRef(false)
  const logOutNow = useRef<() => void>(() => undefined)

  useEffect(() => {
    if (!minutes) return
    const limitMs = minutes * 60_000
    let lastWrite = 0

    const keepAlive = (now: number) => {
      if (now - lastPing.current >= KEEP_ALIVE_MS) {
        lastPing.current = now
        keepSessionAlive().catch(() => undefined)
      }
    }

    const markActive = () => {
      const now = Date.now()
      if (now - lastWrite < 2_000) return
      lastWrite = now
      writeLastActivity(now)
      keepAlive(now)
    }

    const logOut = () => {
      if (loggedOut.current) return
      loggedOut.current = true
      // Go to the login page first, so the logout request cannot bounce the app there a second time.
      navigate('/login', {
        replace: true,
        state: { notice: `For your privacy you were logged out after ${minutes} minutes without activity.` },
      })
      logoutForIdle()
        .catch(() => undefined)
        .finally(() => queryClient.clear())
    }

    const check = () => {
      const left = Math.ceil((limitMs - (Date.now() - readLastActivity())) / 1000)
      if (left <= 0) return logOut()
      setSecondsLeft(left <= WARNING_SECONDS ? left : null)
    }

    logOutNow.current = logOut
    lastPing.current = Date.now()
    writeLastActivity(Date.now())
    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, markActive, { passive: true })
    document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(check, 1000)

    return () => {
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, markActive)
      document.removeEventListener('visibilitychange', check)
      window.clearInterval(timer)
    }
  }, [minutes, navigate, queryClient])

  if (secondsLeft === null) return null

  const stay = () => {
    const now = Date.now()
    writeLastActivity(now)
    lastPing.current = now
    keepSessionAlive().catch(() => undefined)
    setSecondsLeft(null)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center print:hidden">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="idle-title"
        aria-describedby="idle-text"
        className="w-full max-w-sm space-y-4 rounded-xl bg-background p-5 shadow-lg"
      >
        <h2 id="idle-title" className="text-lg font-semibold">
          Are you still there?
        </h2>
        <p id="idle-text" className="text-sm text-muted-foreground">
          For privacy, you will be logged out in <span className="font-medium text-foreground tabular-nums">{formatLeft(secondsLeft)}</span>.
          Anything you have not saved will be lost.
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => logOutNow.current()}>
            Log out now
          </Button>
          <Button autoFocus onClick={stay}>
            Stay logged in
          </Button>
        </div>
      </div>
    </div>
  )
}
