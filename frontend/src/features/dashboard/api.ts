import { api } from '@/lib/api'
import type { ActivityLine } from '@/features/activity/api'
import type { Subject } from '@/features/remedial/options'

export type FollowupItem = {
  client_id: number
  file_no: string
  name: string
  next_followup_on: string
  sessions_count: number
  psychologist?: { id: number; name: string }
}

export type DashboardTrainingItem = {
  id: number
  subject: Subject
  started_on: string
  days_count: number
  last_entry_on: string | null
  days_since_entry: number
  needs_attention: boolean
  student: { id: number; reg_no: string; name: string }
  teacher?: { id: number; name: string } | null
}

export type AdminDashboardData = {
  role: 'admin'
  counts: {
    counseling: { active: number; closed: number; no_day_1: number }
    remedial: {
      students: number
      waiting_for_training: number
      training_in_progress: number
      training_completed: number
    }
    staff: { active: number; inactive: number; psychologists: number; teachers: number }
  }
  followups: {
    overdue_count: number
    today_count: number
    week_count: number
    items: FollowupItem[]
  }
  training: {
    in_progress_count: number
    needs_attention_count: number
    items: DashboardTrainingItem[]
  }
  recent_activity: ActivityLine[]
}

export type PsychologistDashboardData = {
  role: 'psychologist'
  counts: { active_clients: number; sessions_this_week: number; no_day_1: number }
  followups: {
    overdue: FollowupItem[]
    today: FollowupItem[]
    next_7_days: FollowupItem[]
  }
  no_day_1: { client_id: number; file_no: string; name: string; enrolled_on: string }[]
}

export type TeacherDashboardData = {
  role: 'teacher'
  counts: {
    students: number
    training_in_progress: number
    needs_attention: number
    completed_this_month: number
    waiting_for_training: number
  }
  needs_attention: DashboardTrainingItem[]
  in_progress: DashboardTrainingItem[]
  waiting_for_training: {
    assessment_id: number
    assessed_on: string
    subject: Subject
    student: { id: number; reg_no: string; name: string }
  }[]
}

export type DashboardData = AdminDashboardData | PsychologistDashboardData | TeacherDashboardData

export async function getDashboard(): Promise<DashboardData> {
  const { data } = await api.get<{ data: DashboardData }>('/api/dashboard')
  return data.data
}

