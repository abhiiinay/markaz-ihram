import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import TrainingListPage from './TrainingListPage'
import { getQueue, listTeachers, listTraining, startTraining } from './api'
import { renderAt, training } from './testing'

vi.mock('./api', () => ({
  getQueue: vi.fn(),
  listTraining: vi.fn(),
  listTeachers: vi.fn(),
  startTraining: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 7, name: 'Ustad Anwar', role: 'teacher' } }),
}))

const person = { id: 4, reg_no: 'RM-2026-0004', name: 'Aysha Fida', gender: 'female' as const, age: 9 }
const meta = { current_page: 1, last_page: 1, per_page: 20, total: 1, from: 1, to: 1 }
const record = {
  id: 31,
  subject: 'arabic' as const,
  status: 'in_progress' as const,
  started_on: '2026-12-05',
  completed_at: null,
  days_count: 3,
  last_entry_on: '2026-12-08',
  student: person,
  teacher: { id: 7, name: 'Ustad Anwar' },
}

const routes = [
  { path: '/training', element: <TrainingListPage /> },
  { path: '/training/completed', element: <TrainingListPage completed /> },
]
const stubs = { '/training/:id': 'The training record page' }

beforeEach(() => {
  vi.mocked(getQueue).mockReset().mockResolvedValue([])
  vi.mocked(listTraining).mockReset().mockResolvedValue({ data: [record], meta })
  vi.mocked(listTeachers).mockReset().mockResolvedValue([])
  vi.mocked(startTraining).mockReset()
})

test('says so when nobody is waiting', async () => {
  renderAt('/training', routes, stubs)
  expect(await screen.findByText(/Nobody is waiting/)).toBeInTheDocument()
})

test('students marked "needs remedial" wait here, one card for each subject', async () => {
  vi.mocked(getQueue).mockResolvedValue([
    { assessment_id: 11, assessed_on: '2026-12-05', subject: 'arabic', student: person, teacher: null },
    { assessment_id: 11, assessed_on: '2026-12-05', subject: 'arithmetic', student: person, teacher: null },
  ])
  renderAt('/training', routes, stubs)

  const waiting = within(await screen.findByRole('region', { name: 'Waiting to start' }))
  expect(await waiting.findAllByRole('button', { name: 'Start training' })).toHaveLength(2)
  expect(waiting.getByText('Arabic')).toBeInTheDocument()
  expect(waiting.getByText('Arithmetic')).toBeInTheDocument()
  expect(waiting.getAllByRole('link', { name: 'Aysha Fida' })[0]).toHaveAttribute('href', '/assessments/11')
})

test('Start training opens the new training record', async () => {
  vi.mocked(getQueue).mockResolvedValue([{ assessment_id: 11, assessed_on: '2026-12-05', subject: 'arabic', student: person, teacher: null }])
  vi.mocked(startTraining).mockResolvedValue(training)
  const user = userEvent.setup()
  renderAt('/training', routes, stubs)

  await user.click(await screen.findByRole('button', { name: 'Start training' }))

  expect(await screen.findByText('The training record page')).toBeInTheDocument()
  expect(startTraining).toHaveBeenCalledWith(11, 'arabic')
})

test('lists the training records as cards, in progress first', async () => {
  renderAt('/training', routes, stubs)

  const card = await screen.findByRole('link', { name: /Aysha Fida/ })
  expect(card).toHaveAttribute('href', '/training/31')
  expect(within(card).getByText('3 diary days')).toBeInTheDocument()
  expect(within(card).getByText('In progress')).toBeInTheDocument()
  expect(listTraining).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'in_progress' }))
})

test('the status pills switch between in progress, completed and all', async () => {
  const user = userEvent.setup()
  renderAt('/training', routes, stubs)
  await screen.findByRole('link', { name: /Aysha Fida/ })

  await user.click(screen.getByRole('button', { name: 'Completed' }))
  expect(listTraining).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'completed' }))
  await user.click(screen.getByRole('button', { name: 'All' }))
  expect(listTraining).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'all' }))
})

test('says so when there are no records', async () => {
  vi.mocked(listTraining).mockResolvedValue({ data: [], meta: { ...meta, total: 0, from: null as never, to: null as never } })
  renderAt('/training', routes, stubs)
  expect(await screen.findByText('No training records here yet.')).toBeInTheDocument()
})

test('the completed page lists only finished training, with the date it was completed', async () => {
  vi.mocked(listTraining).mockResolvedValue({
    data: [{ ...record, status: 'completed' as const, completed_at: '2026-12-08T10:00:00+05:30' }],
    meta,
  })
  renderAt('/training/completed', routes, stubs)

  const card = await screen.findByRole('link', { name: /Aysha Fida/ })
  expect(within(card).getByText(/Completed 8 Dec/)).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Completed training' })).toBeInTheDocument()
  expect(listTraining).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'completed' }))
  // No waiting list and no status pills here.
  expect(getQueue).not.toHaveBeenCalled()
  expect(screen.queryByRole('region', { name: 'Waiting to start' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'In progress' })).not.toBeInTheDocument()
})

test('says so when no training has been completed yet', async () => {
  vi.mocked(listTraining).mockResolvedValue({ data: [], meta: { ...meta, total: 0, from: null as never, to: null as never } })
  renderAt('/training/completed', routes, stubs)
  expect(await screen.findByText(/No completed training yet/)).toBeInTheDocument()
})
