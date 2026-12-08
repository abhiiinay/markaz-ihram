import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import AssessmentListPage from './AssessmentListPage'
import AssessmentPage from './AssessmentPage'
import { getAssessment, listAssessments, listTeachers, startTraining } from './api'
import { assessment, renderAt, student, training } from './testing'

vi.mock('./api', () => ({
  getAssessment: vi.fn(),
  listAssessments: vi.fn(),
  listTeachers: vi.fn(),
  startTraining: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 7, name: 'Ustad Anwar', role: 'teacher' } }),
}))

beforeEach(() => {
  vi.mocked(getAssessment).mockReset().mockResolvedValue(assessment)
  vi.mocked(listAssessments).mockReset()
  vi.mocked(listTeachers).mockReset().mockResolvedValue([])
  vi.mocked(startTraining).mockReset()
})

// --- The assessment ----------------------------------------------------------

const detailRoutes = [{ path: '/assessments/:id', element: <AssessmentPage /> }]
const stubs = { '/training/:id': 'The training record page', '/assessments/:id/edit': 'Edit screen', '/assessments/new': 'New assessment screen' }

test('shows the student and the findings for every subject', async () => {
  renderAt('/assessments/11', detailRoutes, stubs)

  expect(await screen.findByRole('heading', { name: 'Aysha Fida' })).toBeInTheDocument()
  expect(screen.getByText(/RM-2026-0004/)).toBeInTheDocument()
  expect(screen.getByText('Reads letters only')).toBeInTheDocument()
  expect(screen.getByText('Adds well')).toBeInTheDocument()
  expect(screen.getByText('Walked at 14 months.')).toBeInTheDocument()
  expect(screen.getByText('Weak in Arabic.')).toBeInTheDocument()
})

test('a flagged subject without training offers to start it', async () => {
  vi.mocked(startTraining).mockResolvedValue(training)
  const user = userEvent.setup()
  renderAt('/assessments/11', detailRoutes, stubs)

  await user.click((await screen.findAllByRole('button', { name: 'Start Arabic training' }))[0])

  expect(await screen.findByText('The training record page')).toBeInTheDocument()
  expect(startTraining).toHaveBeenCalledWith(11, 'arabic')
})

test('a flagged subject with training links to it, and an unflagged one says no remedial', async () => {
  renderAt('/assessments/11', detailRoutes, stubs)

  const english = within(await screen.findByRole('group', { name: 'English' }).catch(() => screen.getByText('English').closest('section')!))
  expect(english.getByRole('link', { name: 'View training' })).toHaveAttribute('href', '/training/31')
  expect(english.getByText('In progress')).toBeInTheDocument()
  expect(screen.getAllByText('No remedial needed')).toHaveLength(2) // Malayalam and Arithmetic
})

test('has Edit and Assess again', async () => {
  renderAt('/assessments/11', detailRoutes, stubs)

  expect(await screen.findByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/assessments/11/edit')
  expect(screen.getByRole('link', { name: 'Assess again' })).toHaveAttribute('href', `/assessments/new?student=${student.id}`)
})

// --- The list ------------------------------------------------------------------

const meta = { current_page: 1, last_page: 1, per_page: 20, total: 2, from: 1, to: 2 }
const listRoutes = [{ path: '/assessments', element: <AssessmentListPage /> }]

test('lists assessments as cards with the subjects that need remedial', async () => {
  vi.mocked(listAssessments).mockResolvedValue({
    data: [
      { id: 11, assessed_on: '2026-12-05', student, teacher: null, remedial: [{ subject: 'arabic', training_id: null }, { subject: 'english', training_id: 31 }] },
      { id: 12, assessed_on: '2026-12-04', student: { ...student, id: 5, name: 'Noor Jahan' }, teacher: null, remedial: [] },
    ],
    meta,
  })
  renderAt('/assessments', listRoutes, stubs)

  const first = await screen.findByRole('link', { name: /Aysha Fida/ })
  expect(first).toHaveAttribute('href', '/assessments/11')
  expect(within(first).getByText('Arabic')).toBeInTheDocument()
  expect(within(first).getByText('English')).toBeInTheDocument()
  expect(within(screen.getByRole('link', { name: /Noor Jahan/ })).getByText('No remedial needed')).toBeInTheDocument()
})

test('says so when there are no assessments yet', async () => {
  vi.mocked(listAssessments).mockResolvedValue({ data: [], meta: { ...meta, total: 0, from: null as never, to: null as never } })
  renderAt('/assessments', listRoutes, stubs)

  expect(await screen.findByText(/No assessments yet/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'New assessment' })).toHaveAttribute('href', '/assessments/new')
})
