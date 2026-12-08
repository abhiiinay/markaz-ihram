import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import CounselingFormPage from './CounselingFormPage'
import { createClient, listPsychologists, type Client } from './api'

const mocks = vi.hoisted(() => ({
  me: { id: 7, name: 'Dr. Fathima', role: 'psychologist' as 'psychologist' | 'admin' },
}))

vi.mock('./api', () => ({
  createClient: vi.fn(),
  getClient: vi.fn(),
  updateClient: vi.fn(),
  listPsychologists: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: mocks.me }),
}))

function renderNewClientForm() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/counseling/new']}>
        <Routes>
          <Route path="/counseling/new" element={<CounselingFormPage />} />
          <Route path="/counseling/:id" element={<p>Client file</p>} />
          <Route path="/counseling/:id/sessions/new" element={<p>Day 1 session form</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function fillRequired(user: ReturnType<typeof userEvent.setup>, { age = '21' } = {}) {
  await user.type(screen.getByLabelText('Name'), 'Muhammed Shafi')
  await user.selectOptions(screen.getByLabelText('Gender'), 'male')
  await user.type(screen.getByLabelText('Age'), age)
  await user.type(screen.getByLabelText('Contact number'), '9876543210')
  await user.type(screen.getByLabelText('Client\'s report'), 'Poor sleep for two months.')
  await user.selectOptions(screen.getByLabelText('Consent given by'), 'self')
  expect(screen.getByLabelText('Name of the person giving consent')).toHaveValue('Muhammed Shafi')
  await user.click(screen.getByLabelText(/Consent was given/))
}

const saved = { id: 12, name: 'Muhammed Shafi', file_no: 'CN-2026-0001' } as Client

beforeEach(() => {
  vi.mocked(createClient).mockReset()
  vi.mocked(listPsychologists).mockResolvedValue([
    { id: 3, name: 'Dr. Anwar' },
    { id: 7, name: 'Dr. Fathima' },
  ])
})

test('a psychologist enrols for themselves: no psychologist choice', async () => {
  mocks.me = { id: 7, name: 'Dr. Fathima', role: 'psychologist' }
  vi.mocked(createClient).mockResolvedValue(saved)
  const user = userEvent.setup()
  renderNewClientForm()

  expect(screen.getByLabelText('Psychologist')).toHaveValue('Dr. Fathima')
  expect(screen.getByLabelText('Psychologist')).toBeDisabled()

  await fillRequired(user)
  await user.click(screen.getByRole('button', { name: 'Enrol client' }))

  expect(await screen.findByText('Day 1 session form')).toBeInTheDocument()
  const input = vi.mocked(createClient).mock.calls[0][0]
  expect(input).not.toHaveProperty('psychologist_id')
  expect(input).toMatchObject({ name: 'Muhammed Shafi', age: 21, phone: '9876543210', consent: true, consent_by: 'self' })
})

test('shows what is missing and does not call the API', async () => {
  mocks.me = { id: 7, name: 'Dr. Fathima', role: 'psychologist' }
  const user = userEvent.setup()
  renderNewClientForm()

  await user.click(screen.getByRole('button', { name: 'Enrol client' }))

  expect(await screen.findByText('Enter the name')).toBeInTheDocument()
  expect(screen.getByText('Choose a gender')).toBeInTheDocument()
  expect(screen.getByText('Enter the age in years')).toBeInTheDocument()
  expect(screen.getByText('Enter a 10-digit number')).toBeInTheDocument()
  expect(screen.getByText('Enter the client\'s report')).toBeInTheDocument()
  expect(screen.getByText('Tick to record that consent was given')).toBeInTheDocument()
  expect(createClient).not.toHaveBeenCalled()
})

test('the admin must choose the psychologist, and it is sent with the client', async () => {
  mocks.me = { id: 1, name: 'Admin', role: 'admin' }
  vi.mocked(createClient).mockResolvedValue(saved)
  const user = userEvent.setup()
  renderNewClientForm()

  await fillRequired(user)
  await user.click(screen.getByRole('button', { name: 'Enrol client' }))
  expect(await screen.findByText('Choose a psychologist')).toBeInTheDocument()
  expect(createClient).not.toHaveBeenCalled()

  await screen.findByRole('option', { name: 'Dr. Anwar' })
  await user.selectOptions(screen.getByLabelText('Psychologist'), 'Dr. Anwar')
  await user.click(screen.getByRole('button', { name: 'Enrol client' }))

  expect(await screen.findByText('Day 1 session form')).toBeInTheDocument()
  expect(createClient).toHaveBeenCalledWith(expect.objectContaining({ psychologist_id: 3 }))
})

test('the family tree is sent with the client, oldest sibling first', async () => {
  mocks.me = { id: 7, name: 'Dr. Fathima', role: 'psychologist' }
  vi.mocked(createClient).mockResolvedValue(saved)
  const user = userEvent.setup()
  renderNewClientForm()

  await fillRequired(user)
  await user.type(screen.getByLabelText('Father name'), 'Abdul Kareem')
  await user.type(screen.getByLabelText('Father age'), '52')
  await user.click(screen.getByRole('button', { name: 'Add a younger sibling' }))
  await user.type(screen.getByLabelText('Sibling 1 name'), 'Hiba')
  await user.click(screen.getByRole('button', { name: 'Enrol client' }))

  expect(await screen.findByText('Day 1 session form')).toBeInTheDocument()
  expect(vi.mocked(createClient).mock.calls[0][0].family_tree).toEqual({
    father: { name: 'Abdul Kareem', age: 52, deceased: false },
    mother: null,
    children: [
      { name: null, age: null, gender: null, deceased: false, is_client: true },
      { name: 'Hiba', age: null, gender: null, deceased: false, is_client: false },
    ],
    spouse: null,
    own_children: [],
    notes: null,
  })
})

test('a married client\'s spouse and children are sent, the spouse starting with the opposite gender', async () => {
  mocks.me = { id: 7, name: 'Dr. Fathima', role: 'psychologist' }
  vi.mocked(createClient).mockResolvedValue(saved)
  const user = userEvent.setup()
  renderNewClientForm()

  await fillRequired(user)
  await user.selectOptions(screen.getByLabelText('Marital status'), 'married')
  await user.type(screen.getByLabelText('Spouse name'), 'Shahana')
  await user.click(screen.getByRole('button', { name: 'Add a child of the client' }))
  await user.type(screen.getByLabelText('Child 1 name'), 'Ameen')
  await user.click(screen.getByRole('button', { name: 'Enrol client' }))

  expect(await screen.findByText('Day 1 session form')).toBeInTheDocument()
  const tree = vi.mocked(createClient).mock.calls[0][0].family_tree!
  expect(tree.spouse).toEqual({ name: 'Shahana', age: null, gender: 'female', deceased: false })
  expect(tree.own_children).toEqual([{ name: 'Ameen', age: null, gender: null, deceased: false }])
})

test('a client under 18 needs a guardian\'s consent, and family size adds up', async () => {
  mocks.me = { id: 7, name: 'Dr. Fathima', role: 'psychologist' }
  const user = userEvent.setup()
  renderNewClientForm()

  await fillRequired(user, { age: '15' })
  await user.type(screen.getByLabelText('Adults'), '3')
  await user.type(screen.getByLabelText('Children'), '2')
  expect(screen.getByLabelText('Family size')).toHaveValue('5')

  await user.click(screen.getByRole('button', { name: 'Enrol client' }))
  expect(await screen.findByText('A client under 18 needs a guardian\'s consent')).toBeInTheDocument()
  expect(createClient).not.toHaveBeenCalled()
})
