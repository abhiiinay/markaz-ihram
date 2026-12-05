import { act, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import IdleTimeout from './IdleTimeout'
import { keepSessionAlive, logoutForIdle } from '@/features/profile/api'

vi.mock('@/features/profile/api', () => ({
  fetchSessionTimeout: vi.fn().mockResolvedValue(2),
  keepSessionAlive: vi.fn().mockResolvedValue(undefined),
  logoutForIdle: vi.fn().mockResolvedValue(undefined),
}))

function LoginStub() {
  const notice = (useLocation().state as { notice?: string } | null)?.notice
  return <p>Login page: {notice}</p>
}

async function renderApp() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/counseling']}>
        <Routes>
          <Route
            path="/counseling"
            element={
              <>
                <p>Client table</p>
                <IdleTimeout />
              </>
            }
          />
          <Route path="/login" element={<LoginStub />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  // Let the timeout setting arrive.
  await act(() => vi.advanceTimersByTimeAsync(10))
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  vi.clearAllMocks()
})
afterEach(() => vi.useRealTimers())

test('warns a minute before the limit, then logs out and says why', async () => {
  await renderApp()

  await act(() => vi.advanceTimersByTimeAsync(58_000))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

  await act(() => vi.advanceTimersByTimeAsync(5_000))
  expect(screen.getByRole('alertdialog', { name: 'Are you still there?' })).toHaveTextContent('0:57')

  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(logoutForIdle).toHaveBeenCalledTimes(1)
  expect(screen.getByText(/Login page: For your privacy you were logged out after 2 minutes without activity/)).toBeInTheDocument()
})

test('any activity puts the clock back, and the warning away', async () => {
  await renderApp()

  await act(() => vi.advanceTimersByTimeAsync(70_000))
  expect(screen.getByRole('alertdialog')).toBeInTheDocument()

  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
  })
  await act(() => vi.advanceTimersByTimeAsync(1_000))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

  await act(() => vi.advanceTimersByTimeAsync(100_000))
  expect(screen.getByText('Client table')).toBeInTheDocument()
  expect(logoutForIdle).not.toHaveBeenCalled()
})

test('"Stay logged in" keeps the session alive on the server', async () => {
  await renderApp()
  await act(() => vi.advanceTimersByTimeAsync(70_000))

  act(() => screen.getByRole('button', { name: 'Stay logged in' }).click())

  expect(keepSessionAlive).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})

test('activity in another tab keeps this tab open', async () => {
  await renderApp()

  await act(() => vi.advanceTimersByTimeAsync(100_000))
  localStorage.setItem('markaz:last-activity', String(Date.now()))
  await act(() => vi.advanceTimersByTimeAsync(1_000))

  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})
