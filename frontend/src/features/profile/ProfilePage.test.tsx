import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders } from 'axios'
import { beforeEach, expect, test, vi } from 'vitest'
import type { User } from '@/lib/api'
import ProfilePage from './ProfilePage'
import { changePassword } from './api'

vi.mock('./api', () => ({ changePassword: vi.fn() }))

const mocks = vi.hoisted(() => ({ me: null as unknown }))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: mocks.me }),
}))

const fathima: User = {
  id: 7,
  name: 'Fathima Rahman',
  email: 'fathima@markaz.test',
  phone: '9876543210',
  gender: 'female',
  role: 'psychologist',
  designation: 'Senior Counseling Psychologist',
  rci_crr_no: 'A12345',
  photo_url: null,
  qualifications: [{ degree: 'MSc Clinical Psychology', institution: 'University of Calicut', year: 2016 }],
  work_history: [{ organisation: 'Care Clinic', role: 'Counsellor', from_year: 2017, to_year: null }],
  languages: ['Malayalam', 'English'],
  is_active: true,
  last_login_at: '2026-12-05T09:30:00+05:30',
  created_at: '2026-12-01T10:00:00+05:30',
}

function renderPage(me: User = fathima) {
  mocks.me = me
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Change password' }))
  return screen.findByRole('dialog', { name: 'Change password' })
}

async function fill(user: ReturnType<typeof userEvent.setup>, current: string, next: string, again = next) {
  await user.type(screen.getByLabelText('Current password'), current)
  await user.type(screen.getByLabelText('New password'), next)
  await user.type(screen.getByLabelText('New password again'), again)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Change password' }))
}

beforeEach(() => vi.clearAllMocks())

test('shows a psychologist all of their details', () => {
  renderPage()

  expect(screen.getByText('Fathima Rahman')).toBeInTheDocument()
  expect(screen.getByText('Female')).toBeInTheDocument()
  expect(screen.getByText('fathima@markaz.test')).toBeInTheDocument()
  expect(screen.getByText('A12345')).toBeInTheDocument()
  expect(screen.getByText('MSc Clinical Psychology')).toBeInTheDocument()
  expect(screen.getByText('Care Clinic · 2017 – Present')).toBeInTheDocument()
  expect(screen.getByText('Malayalam')).toBeInTheDocument()
  expect(screen.getByText(/ask the admin to change it/)).toBeInTheDocument()
})

test('keeps the password boxes hidden until Change password is pressed', async () => {
  const user = userEvent.setup()
  renderPage()

  expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument()

  await openDialog(user)
  expect(screen.getByLabelText('Current password')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('changes the password, closes the dialog and says so', async () => {
  vi.mocked(changePassword).mockResolvedValue('Your password has been changed. Other devices have been signed out.')
  const user = userEvent.setup()
  renderPage()

  await openDialog(user)
  await fill(user, 'old-password-1', 'brand-new-password')

  expect(changePassword).toHaveBeenCalledWith({
    current_password: 'old-password-1',
    password: 'brand-new-password',
    password_confirmation: 'brand-new-password',
  })
  expect(await screen.findByRole('status')).toHaveTextContent('Your password has been changed')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('checks the new password before sending it', async () => {
  const user = userEvent.setup()
  renderPage()

  await openDialog(user)
  await fill(user, 'old-password-1', 'short', 'short')
  expect(screen.getByText('Use at least 10 characters')).toBeInTheDocument()

  await user.clear(screen.getByLabelText('New password'))
  await user.type(screen.getByLabelText('New password'), 'brand-new-password')
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Change password' }))
  expect(screen.getByText('The two new passwords do not match')).toBeInTheDocument()
  expect(changePassword).not.toHaveBeenCalled()
})

test('shows the server saying the current password is wrong, inside the dialog', async () => {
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

  const dialog = await openDialog(user)
  await fill(user, 'not-my-password', 'brand-new-password')

  expect(await within(dialog).findByText('That is not your current password.')).toBeInTheDocument()
})

test('leaves out the empty professional sections for the admin', () => {
  renderPage({ ...fathima, role: 'admin', designation: null, rci_crr_no: null, gender: null, qualifications: [], work_history: [], languages: [] })

  expect(screen.queryByRole('heading', { name: 'Qualifications' })).not.toBeInTheDocument()
  expect(screen.queryByText(/ask the admin/)).not.toBeInTheDocument()
})
