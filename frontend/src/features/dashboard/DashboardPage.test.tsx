import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import DashboardPage from './DashboardPage'
import {
  getDashboard,
  type AdminDashboardData,
  type PsychologistDashboardData,
  type TeacherDashboardData,
} from './api'

vi.mock('./api', () => ({ getDashboard: vi.fn() }))

vi.mock('@/lib/dates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/dates')>()),
  todayInIndia: () => '2026-12-07',
}))

const auth = vi.hoisted(() => ({ id: 1, name: 'Fathima Rahman', role: 'admin' }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: auth }),
}))

const wrap = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )

beforeEach(() => {
  auth.id = 1
  auth.name = 'Fathima Rahman'
  auth.role = 'admin'
  vi.mocked(getDashboard).mockReset()
})

test('shows loading placeholders then error notice when request fails', async () => {
  vi.mocked(getDashboard).mockRejectedValue(new Error('Network down'))
  wrap()

  expect(screen.getByLabelText('Loading dashboard')).toBeInTheDocument()
  expect(await screen.findByText('Something went wrong.')).toBeInTheDocument()
})

test('admin sees all stat cards, ordered follow-ups, needs-attention training and recent activity', async () => {
  const payload: AdminDashboardData = {
    role: 'admin',
    counts: {
      counseling: { active: 12, closed: 4, no_day_1: 2 },
      remedial: { students: 9, waiting_for_training: 3, training_in_progress: 5, training_completed: 6 },
      staff: { active: 8, inactive: 1, psychologists: 4, teachers: 3 },
    },
    followups: {
      overdue_count: 1,
      today_count: 1,
      week_count: 1,
      items: [
        {
          client_id: 10,
          file_no: 'CN-2026-0010',
          name: 'Overdue Client',
          next_followup_on: '2026-12-05',
          sessions_count: 2,
          psychologist: { id: 2, name: 'Dr. Amina' },
        },
        {
          client_id: 11,
          file_no: 'CN-2026-0011',
          name: 'Today Client',
          next_followup_on: '2026-12-07',
          sessions_count: 1,
          psychologist: { id: 3, name: 'Dr. Bilal' },
        },
        {
          client_id: 12,
          file_no: 'CN-2026-0012',
          name: 'Week Client',
          next_followup_on: '2026-12-10',
          sessions_count: 3,
          psychologist: { id: 2, name: 'Dr. Amina' },
        },
      ],
    },
    training: {
      in_progress_count: 2,
      needs_attention_count: 1,
      items: [
        {
          id: 21,
          subject: 'arabic',
          started_on: '2026-12-01',
          days_count: 2,
          last_entry_on: '2026-12-03',
          days_since_entry: 4,
          needs_attention: true,
          student: { id: 5, reg_no: 'RM-2026-0005', name: 'Zaid' },
          teacher: { id: 4, name: 'Salma' },
        },
        {
          id: 22,
          subject: 'english',
          started_on: '2026-12-05',
          days_count: 1,
          last_entry_on: '2026-12-06',
          days_since_entry: 1,
          needs_attention: false,
          student: { id: 6, reg_no: 'RM-2026-0006', name: 'Hana' },
          teacher: { id: 4, name: 'Salma' },
        },
      ],
    },
    recent_activity: [
      {
        id: 99,
        at: '2026-12-07T09:15:00+05:30',
        log: 'auth',
        event: 'login',
        who: { id: 1, name: 'Fathima Rahman' },
        summary: 'Logged in',
        details: [],
        record: null,
        ip: '127.0.0.1',
      },
    ],
  }

  vi.mocked(getDashboard).mockResolvedValue(payload)
  wrap()

  expect(await screen.findByRole('heading', { level: 1, name: /Fathima Rahman$/ })).toBeInTheDocument()
  expect(screen.getByText('Monday, 7 December 2026')).toBeInTheDocument()

  expect(screen.getByRole('link', { name: /Active clients/ })).toHaveAttribute('href', '/counseling')
  expect(screen.getByRole('link', { name: /Day 1 not written/ })).toHaveAttribute('href', '/counseling')
  expect(screen.getByRole('link', { name: /Students/ })).toHaveAttribute('href', '/assessments')
  expect(screen.getByRole('link', { name: /Training in progress/ })).toHaveAttribute('href', '/training')
  expect(screen.getByRole('link', { name: /Waiting for training/ })).toHaveAttribute('href', '/training')
  expect(screen.getByRole('link', { name: /Active staff/ })).toHaveAttribute('href', '/staff')

  const overdueLink = screen.getByRole('link', { name: 'Overdue Client' })
  const todayLink = screen.getByRole('link', { name: 'Today Client' })
  const weekLink = screen.getByRole('link', { name: 'Week Client' })
  expect(overdueLink.compareDocumentPosition(todayLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(todayLink.compareDocumentPosition(weekLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

  const needsAttentionSection = screen.getByRole('heading', { name: 'Needs attention' }).closest('section')!
  expect(within(needsAttentionSection).getByRole('link', { name: 'Zaid' })).toHaveAttribute('href', '/training/21')
  expect(within(needsAttentionSection).getByText(/2 diary days/)).toBeInTheDocument()
  expect(within(needsAttentionSection).getByText(/No diary entry for 4 working days/)).toBeInTheDocument()
  expect(within(needsAttentionSection).queryByRole('link', { name: 'Hana' })).not.toBeInTheDocument()

  const inProgressSection = screen.getByRole('heading', { name: 'Training in progress' }).closest('section')!
  expect(within(inProgressSection).getByRole('link', { name: 'Hana' })).toHaveAttribute('href', '/training/22')
  expect(within(inProgressSection).getByText(/1 diary day/)).toBeInTheDocument()
  expect(within(inProgressSection).getByText(/Last entry yesterday/)).toBeInTheDocument()

  const activitySection = screen.getByRole('heading', { name: 'Recent activity' }).closest('section')!
  expect(within(activitySection).getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/activity')
  expect(within(activitySection).getByText('Logged in')).toBeInTheDocument()
})

test('psychologist sees overdue, today, next 7 days with Add Day N and Write Day 1, and no staff or activity', async () => {
  auth.role = 'psychologist'
  auth.name = 'Amina K'

  const payload: PsychologistDashboardData = {
    role: 'psychologist',
    counts: { active_clients: 5, sessions_this_week: 3, no_day_1: 1 },
    followups: {
      overdue: [
        { client_id: 31, file_no: 'CN-2026-0031', name: 'Client A', next_followup_on: '2026-12-06', sessions_count: 2 },
      ],
      today: [
        { client_id: 32, file_no: 'CN-2026-0032', name: 'Client B', next_followup_on: '2026-12-07', sessions_count: 1 },
      ],
      next_7_days: [
        { client_id: 33, file_no: 'CN-2026-0033', name: 'Client C', next_followup_on: '2026-12-09', sessions_count: 4 },
      ],
    },
    no_day_1: [{ client_id: 34, file_no: 'CN-2026-0034', name: 'New Client', enrolled_on: '2026-12-07' }],
  }

  vi.mocked(getDashboard).mockResolvedValue(payload)
  wrap()

  expect(await screen.findByText(/Amina K$/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Add Day 3' })).toHaveAttribute('href', '/counseling/31/sessions/new')
  expect(screen.getByRole('link', { name: 'Add Day 2' })).toHaveAttribute('href', '/counseling/32/sessions/new')
  expect(screen.getByRole('link', { name: 'Add Day 5' })).toHaveAttribute('href', '/counseling/33/sessions/new')
  expect(screen.getByRole('link', { name: 'Write Day 1' })).toHaveAttribute('href', '/counseling/34/sessions/new')
  expect(screen.queryByText('Recent activity')).not.toBeInTheDocument()
  expect(screen.queryByText('Active staff')).not.toBeInTheDocument()
})

test('psychologist sees empty state when nothing is due', async () => {
  auth.role = 'psychologist'
  const payload: PsychologistDashboardData = {
    role: 'psychologist',
    counts: { active_clients: 0, sessions_this_week: 0, no_day_1: 0 },
    followups: { overdue: [], today: [], next_7_days: [] },
    no_day_1: [],
  }

  vi.mocked(getDashboard).mockResolvedValue(payload)
  wrap()

  expect(await screen.findByText('Nothing due today. Next follow-ups will appear here.')).toBeInTheDocument()
})

test('teacher sees needs-attention training, Write today diary link, waiting to start, and no counseling', async () => {
  auth.role = 'teacher'
  auth.name = 'Salma P'

  const payload: TeacherDashboardData = {
    role: 'teacher',
    counts: {
      students: 4,
      training_in_progress: 1,
      needs_attention: 1,
      completed_this_month: 2,
      waiting_for_training: 1,
    },
    needs_attention: [
      {
        id: 41,
        subject: 'malayalam',
        started_on: '2026-12-01',
        days_count: 3,
        last_entry_on: '2026-12-03',
        days_since_entry: 4,
        needs_attention: true,
        student: { id: 8, reg_no: 'RM-2026-0008', name: 'Nadia' },
      },
      {
        id: 42,
        subject: 'arabic',
        started_on: '2026-12-03',
        days_count: 0,
        last_entry_on: null,
        days_since_entry: 4,
        needs_attention: true,
        student: { id: 10, reg_no: 'RM-2026-0010', name: 'Tariq' },
      },
    ],
    in_progress: [
      {
        id: 43,
        subject: 'english',
        started_on: '2026-12-05',
        days_count: 2,
        last_entry_on: '2026-12-07',
        days_since_entry: 0,
        needs_attention: false,
        student: { id: 11, reg_no: 'RM-2026-0011', name: 'Sana' },
      },
      {
        id: 44,
        subject: 'arithmetic',
        started_on: '2026-12-05',
        days_count: 1,
        last_entry_on: '2026-12-06',
        days_since_entry: 1,
        needs_attention: false,
        student: { id: 12, reg_no: 'RM-2026-0012', name: 'Bilal' },
      },
    ],
    waiting_for_training: [
      {
        assessment_id: 55,
        assessed_on: '2026-12-06',
        subject: 'english',
        student: { id: 9, reg_no: 'RM-2026-0009', name: 'Riyan' },
      },
    ],
  }

  vi.mocked(getDashboard).mockResolvedValue(payload)
  wrap()

  expect(await screen.findByRole('heading', { level: 1, name: /Salma P$/ })).toBeInTheDocument()
  expect(screen.getByText(/Last entry 4 days ago/)).toBeInTheDocument()
  expect(screen.getByText(/No diary entry yet/)).toBeInTheDocument()
  expect(screen.getByText(/Last entry today/)).toBeInTheDocument()
  expect(screen.getByText(/Last entry yesterday/)).toBeInTheDocument()
  expect(screen.getByText('Diary written today ✓')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/training/43')
  expect(screen.getAllByRole('link', { name: "Write today's diary" })[0]).toHaveAttribute('href', '/training/41')
  expect(screen.getByRole('link', { name: 'Open assessment' })).toHaveAttribute('href', '/assessments/55')
  expect(screen.getByRole('link', { name: 'Riyan' })).toHaveAttribute('href', '/assessments/55')
  expect(screen.queryByText('Follow-ups due')).not.toBeInTheDocument()
  expect(screen.queryByText('Active clients')).not.toBeInTheDocument()
})

