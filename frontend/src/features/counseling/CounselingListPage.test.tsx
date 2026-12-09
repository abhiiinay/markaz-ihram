import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import CounselingListPage from './CounselingListPage'
import { listClients, listPsychologists, type ClientSummary } from './api'

const auth = vi.hoisted(() => ({ role: 'psychologist' }))

vi.mock('./api', () => ({
  listClients: vi.fn(),
  listPsychologists: vi.fn(),
}))

// The follow-ups panel has its own tests and its own requests.
vi.mock('./Sessions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./Sessions')>()),
  FollowupsPanel: () => <div>Follow-ups panel</div>,
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 3, name: 'Dr. Meera', role: auth.role } }),
}))

const client = (over: Partial<ClientSummary>): ClientSummary => ({
  id: 1,
  file_no: 'CN-2026-0001',
  name: 'Aysha Fida',
  gender: 'female',
  age: 12,
  phone: '9876543210',
  status: 'closed',
  enrolled_on: '2026-10-01',
  last_activity_on: '2026-12-03',
  next_followup_on: null,
  sessions_count: 6,
  psychologist: { id: 3, name: 'Dr. Meera' },
  ...over,
})

const meta = { current_page: 1, last_page: 1, per_page: 20, total: 1, from: 1, to: 1 }

beforeEach(() => {
  auth.role = 'psychologist'
  vi.mocked(listClients).mockReset().mockResolvedValue({ data: [client({})], meta })
  vi.mocked(listPsychologists).mockReset().mockResolvedValue([])
})

function show(completed = false) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <CounselingListPage completed={completed} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

// --- The normal list stays as it was -----------------------------------------------

test('the normal list opens on active cases, with follow-ups, a status filter and New client', async () => {
  show()

  expect(await screen.findByRole('heading', { name: 'My clients' })).toBeInTheDocument()
  expect(listClients).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'active' }))
  expect(screen.getByText('Follow-ups panel')).toBeInTheDocument()
  expect(screen.getByLabelText('Status')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /New client/ })).toBeInTheDocument()
  expect(await screen.findByRole('columnheader', { name: 'Next follow-up' })).toBeInTheDocument()
})

// --- The completed list -----------------------------------------------------------------

test('the completed list asks only for closed cases', async () => {
  show(true)

  expect(await screen.findByRole('heading', { name: 'Completed counseling' })).toBeInTheDocument()
  expect(screen.getByText('Clients whose counseling has finished')).toBeInTheDocument()
  expect(listClients).toHaveBeenCalledTimes(1)
  expect(listClients).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'closed' }))
})

test('shows the clients whose counseling finished, with the date it finished', async () => {
  show(true)

  expect(await screen.findByRole('link', { name: 'Aysha Fida' })).toBeInTheDocument()
  expect(screen.getByText('CN-2026-0001')).toBeInTheDocument()
  expect(screen.getByRole('columnheader', { name: 'Completed on' })).toBeInTheDocument()
  expect(screen.getByText(/3 Dec 2026/)).toBeInTheDocument()
  expect(screen.getByText('6')).toBeInTheDocument() // sessions held
})

test('leaves out what only makes sense for a running case', async () => {
  show(true)
  await screen.findByRole('link', { name: 'Aysha Fida' })

  expect(screen.queryByText('Follow-ups panel')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Status')).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /New client/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('columnheader', { name: 'Next follow-up' })).not.toBeInTheDocument()
  expect(screen.queryByRole('columnheader', { name: 'Status' })).not.toBeInTheDocument()
  expect(screen.queryByRole('columnheader', { name: 'Last activity' })).not.toBeInTheDocument()
})

test('says so when nobody has finished yet', async () => {
  vi.mocked(listClients).mockResolvedValue({ data: [], meta: { ...meta, total: 0, from: null as never, to: null as never } })
  show(true)

  expect(await screen.findByText(/No completed counseling yet/)).toBeInTheDocument()
})

test('searching still works, and still only among completed clients', async () => {
  const user = userEvent.setup()
  show(true)
  await screen.findByRole('link', { name: 'Aysha Fida' })

  await user.type(screen.getByLabelText('Search clients'), 'Aysha')

  await vi.waitFor(() => expect(listClients).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'Aysha', status: 'closed' })))
})

test('the admin can still narrow the completed list to one psychologist', async () => {
  auth.role = 'admin'
  vi.mocked(listPsychologists).mockResolvedValue([{ id: 3, name: 'Dr. Meera' }])
  const user = userEvent.setup()
  show(true)

  expect(await screen.findByRole('heading', { name: 'Completed counseling' })).toBeInTheDocument()
  await user.selectOptions(await screen.findByLabelText('Psychologist'), '3')

  await vi.waitFor(() => expect(listClients).toHaveBeenLastCalledWith(expect.objectContaining({ psychologist_id: '3', status: 'closed' })))
  expect(screen.getByRole('columnheader', { name: 'Psychologist' })).toBeInTheDocument()
})
