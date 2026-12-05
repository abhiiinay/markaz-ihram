import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders } from 'axios'
import { beforeEach, expect, test, vi } from 'vitest'
import ProfilePage from './ProfilePage'
import { changePassword } from './api'

vi.mock('./api', () => ({ changePassword: vi.fn() }))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({
    data: {
      id: 7,
      name: 'Fathima Rahman',
      email: 'fathima@markaz.test',
      phone: '9876543210',
      role: 'psychologist',
      designation: 'Counseling Psychologist',
      photo_url: null,
      last_login_at: '2026-12-05T09:30:00+05:30',
    },
  }),
}))

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function fill(user: ReturnType<typeof userEvent.setup>, current: string, next: string, again = next) {
  await user.type(screen.getByLabelText('Current password'), current)
  await user.type(screen.getByLabelText('New password'), next)
  await user.type(screen.getByLabelText('New password again'), again)
  await user.click(screen.getByRole('button', { name: 'Change password' }))
}

beforeEach(() => vi.clearAllMocks())

test('shows who is logged in', () => {
  renderPage()
  expect(screen.getByText('Fathima Rahman')).toBeInTheDocument()
  expect(screen.getByText('fathima@markaz.test')).toBeInTheDocument()
  expect(screen.getByText('To change these details, ask the admin.')).toBeInTheDocument()
})

test('changes the password and clears the form', async () => {
  vi.mocked(changePassword).mockResolvedValue('Your password has been changed. Other devices have been signed out.')
  const user = userEvent.setup()
  renderPage()

  await fill(user, 'old-password-1', 'brand-new-password')

  expect(changePassword).toHaveBeenCalledWith({
    current_password: 'old-password-1',
    password: 'brand-new-password',
    password_confirmation: 'brand-new-password',
  })
  expect(await screen.findByRole('status')).toHaveTextContent('Your password has been changed')
  expect(screen.getByLabelText('Current password')).toHaveValue('')
})

test('checks the new password before sending it', async () => {
  const user = userEvent.setup()
  renderPage()

  await fill(user, 'old-password-1', 'short', 'short')
  expect(screen.getByText('Use at least 10 characters')).toBeInTheDocument()

  await user.clear(screen.getByLabelText('New password'))
  await user.type(screen.getByLabelText('New password'), 'brand-new-password')
  await user.click(screen.getByRole('button', { name: 'Change password' }))
  expect(screen.getByText('The two new passwords do not match')).toBeInTheDocument()
  expect(changePassword).not.toHaveBeenCalled()
})

test('shows the server saying the current password is wrong', async () => {
  vi.mocked(changePassword).mockRejectedValue(
    new AxiosError('Unprocessable', '422', undefined, undefined, {
      status: 422,
      statusText: 'Unprocessable Content',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { message: 'That is not your current password.', errors: { current_password: ['That is not your current password.'] } },
    }),
  )
  const user = userEvent.setup()
  renderPage()

  await fill(user, 'not-my-password', 'brand-new-password')

  expect(await screen.findByText('That is not your current password.')).toBeInTheDocument()
})
