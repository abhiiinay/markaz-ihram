import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import TrainingPrintPage from './TrainingPrintPage'
import { getTraining, logTrainingPrint, type Training } from './api'
import { renderAt, training } from './testing'

vi.mock('./api', () => ({
  getTraining: vi.fn(),
  logTrainingPrint: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 7, name: 'Ustad Anwar', role: 'teacher' } }),
}))

const routes = [{ path: '/training/:id/print', element: <TrainingPrintPage /> }]

beforeEach(() => {
  vi.mocked(getTraining).mockReset()
  vi.mocked(logTrainingPrint).mockReset()
  vi.mocked(logTrainingPrint).mockResolvedValue()
  vi.spyOn(window, 'print').mockImplementation(() => {})
})

test('renders the 8 booklet parts in order, demographic data, diary days, blank signatures and in-progress note', async () => {
  const record: Training = {
    ...training,
    status: 'in_progress',
    days: [
      { day_no: 1, entry_date: '2026-12-01', note: 'First diary entry' },
      { day_no: 2, entry_date: '2026-12-02', note: 'Second diary entry' },
    ],
  }
  vi.mocked(getTraining).mockResolvedValue(record)

  renderAt('/training/31/print', routes)

  const cover = await screen.findByRole('heading', { name: 'Training Record' })
  const summary = screen.getByRole('heading', { name: 'SUMMARY' })
  const registration = screen.getByRole('heading', { name: 'ASSESSMENT ON THE DAY OF REGISTRATION' })
  const diary = screen.getByRole('heading', { name: 'Therapeutic Diary' })
  const postReport = screen.getByRole('heading', { name: 'Post Remedial Report on last Day' })
  const remarks = screen.getByRole('heading', { name: 'Remarks :' })
  const feedback = screen.getByRole('heading', { name: 'Feedback :' })

  const ordered = [cover, summary, registration, diary, postReport, remarks, feedback]
  for (let i = 0; i < ordered.length - 1; i++) {
    expect(ordered[i].compareDocumentPosition(ordered[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  }

  expect(screen.getByText('Training in progress. This copy was printed before completion.')).toBeInTheDocument()
  expect(document.title).toBe(`${record.student.name} - Remedial Arabic Training (${record.student.reg_no})`)
  expect(screen.getByText(record.student.guardian_name)).toBeInTheDocument()
  expect(screen.getByText(record.student.phone)).toBeInTheDocument()

  const day1 = screen.getByRole('heading', { name: 'Day 1' })
  const day2 = screen.getByRole('heading', { name: 'Day 2' })
  expect(day1.compareDocumentPosition(day2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

  // Unsigned slots show blank signature lines
  expect(screen.getByText('Signature: ____________')).toBeInTheDocument()
  expect(screen.getByText(/Confidential · Printed by Ustad Anwar/)).toBeInTheDocument()
})

test('hides in-progress note when completed, uses single box for arithmetic, and waits for signature images before printing', async () => {
  const user = userEvent.setup()
  const completedArithmetic: Training = {
    ...training,
    subject: 'arithmetic',
    status: 'completed',
    baseline_notes: 'Arithmetic baseline',
    final_notes: 'Arithmetic final',
    signatures: {
      ...training.signatures,
      remediator: {
        signer_name: 'Ustad Anwar',
        signed_at: '2026-12-06T12:00:00+05:30',
        signed_by: 'Ustad Anwar',
        image_url: '/api/remedial/training/31/signatures/remediator',
      },
    },
  }
  vi.mocked(getTraining).mockResolvedValue(completedArithmetic)

  renderAt('/training/31/print', routes)

  const preparingButton = await screen.findByRole('button', { name: 'Preparing…' })
  expect(preparingButton).toBeDisabled()
  expect(screen.queryByText('Training in progress. This copy was printed before completion.')).not.toBeInTheDocument()
  expect(screen.getByText('Arithmetic baseline')).toBeInTheDocument()
  expect(screen.getByText('Arithmetic final')).toBeInTheDocument()
  expect(screen.queryByText('Reading')).not.toBeInTheDocument()

  const img = screen.getByAltText('Signature of Ustad Anwar')
  fireEvent.load(img)

  const printButton = await screen.findByRole('button', { name: 'Save as PDF' })
  expect(printButton).toBeEnabled()

  await user.click(printButton)
  expect(logTrainingPrint).toHaveBeenCalledWith(31)
  expect(window.print).toHaveBeenCalledTimes(1)
})

