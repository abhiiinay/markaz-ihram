import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import CounselingListPage from '@/features/counseling/CounselingListPage'
import AssessmentListPage from '@/features/remedial/AssessmentListPage'
import TrainingListPage from '@/features/remedial/TrainingListPage'
import { listClients, listPsychologists, listUpcomingFollowups } from '@/features/counseling/api'
import { listAssessments, listTeachers, getQueue, listTraining } from '@/features/remedial/api'
import { downloadExport } from './download'

vi.mock('./download', () => ({ downloadExport: vi.fn() }))

vi.mock('@/features/counseling/api', () => ({
  listClients: vi.fn(),
  listPsychologists: vi.fn(),
  listUpcomingFollowups: vi.fn(),
}))

vi.mock('@/features/remedial/api', () => ({
  listAssessments: vi.fn(),
  listTeachers: vi.fn(),
  getQueue: vi.fn(),
  listTraining: vi.fn(),
  startTraining: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 1, name: 'Admin', role: 'admin' } }),
}))

const wrap = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )

const emptyPage = {
  data: [],
  meta: { current_page: 1, last_page: 1, per_page: 20, total: 0, from: null, to: null },
}

beforeEach(() => {
  vi.mocked(downloadExport).mockReset().mockResolvedValue()
  vi.mocked(listClients).mockResolvedValue(emptyPage)
  vi.mocked(listPsychologists).mockResolvedValue([])
  vi.mocked(listUpcomingFollowups).mockResolvedValue([])
  vi.mocked(listAssessments).mockResolvedValue(emptyPage)
  vi.mocked(listTeachers).mockResolvedValue([])
  vi.mocked(getQueue).mockResolvedValue([])
  vi.mocked(listTraining).mockResolvedValue(emptyPage)
})

test('CounselingListPage Export to Excel sends current filters and shows 422 message on error', async () => {
  const user = userEvent.setup()
  wrap(<CounselingListPage />)

  await user.selectOptions(screen.getByLabelText('Status'), 'closed')
  await user.click(screen.getByRole('button', { name: 'Export to Excel' }))

  expect(downloadExport).toHaveBeenCalledWith('counseling-clients', {
    q: '',
    status: 'closed',
    psychologist_id: '',
    page: 1,
  })

  vi.mocked(downloadExport).mockRejectedValueOnce(
    new Error('Too many rows (6,210). Narrow the filters and try again.'),
  )
  await user.click(screen.getByRole('button', { name: 'Export to Excel' }))
  expect(
    await screen.findByText('Too many rows (6,210). Narrow the filters and try again.'),
  ).toBeInTheDocument()
})

test('AssessmentListPage Export to Excel sends current filters', async () => {
  const user = userEvent.setup()
  wrap(<AssessmentListPage />)

  await user.click(screen.getByRole('button', { name: 'Export to Excel' }))
  expect(downloadExport).toHaveBeenCalledWith('remedial-students', {
    q: '',
    teacher_id: '',
    page: 1,
  })
})

test('TrainingListPage Export to Excel sends current filters', async () => {
  const user = userEvent.setup()
  wrap(<TrainingListPage />)

  await user.click(screen.getByRole('button', { name: 'Export to Excel' }))
  expect(downloadExport).toHaveBeenCalledWith('training-records', {
    q: '',
    status: 'in_progress',
    subject: '',
    teacher_id: '',
    page: 1,
  })
})

