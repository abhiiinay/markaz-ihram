import { Navigate, Route, Routes } from 'react-router'
import RequireAuth from '@/components/RequireAuth'
import AppShell from '@/layouts/AppShell'
import { homeFor, useMe } from '@/lib/auth'
import LoginPage from '@/pages/LoginPage'
import ForgotPasswordPage from '@/pages/ForgotPasswordPage'
import ResetPasswordPage from '@/pages/ResetPasswordPage'
import DashboardPage from '@/features/dashboard/DashboardPage'
import StaffListPage from '@/features/staff/StaffListPage'
import StaffFormPage from '@/features/staff/StaffFormPage'
import StaffDetailPage from '@/features/staff/StaffDetailPage'
import StaffTypePage from '@/features/staff/StaffTypePage'
import CounselingListPage from '@/features/counseling/CounselingListPage'
import CounselingFormPage from '@/features/counseling/CounselingFormPage'
import CounselingClientPage from '@/features/counseling/CounselingClientPage'
import CounselingPrintPage from '@/features/counseling/CounselingPrintPage'
import SessionFormPage from '@/features/counseling/SessionFormPage'
import ProfilePage from '@/features/profile/ProfilePage'
import AssessmentListPage from '@/features/remedial/AssessmentListPage'
import AssessmentFormPage from '@/features/remedial/AssessmentFormPage'
import AssessmentPage from '@/features/remedial/AssessmentPage'
import TrainingListPage from '@/features/remedial/TrainingListPage'
import TrainingPage from '@/features/remedial/TrainingPage'
import TrainingPrintPage from '@/features/remedial/TrainingPrintPage'
import ActivityPage from '@/features/activity/ActivityPage'
import DeletedRecordsPage from '@/features/deleted/DeletedRecordsPage'
import SettingsPage from '@/features/settings/SettingsPage'


/** Any other address: the user's own home route, or login. */
function HomeRedirect() {
  const me = useMe()
  if (me.isPending) return <p className="p-6 text-muted-foreground">Loading…</p>
  if (me.isError) return <Navigate to="/login" replace />
  return <Navigate to={homeFor[me.data.role]} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<RequireAuth roles={['admin', 'psychologist']} />}>
          <Route path="/counseling/:id/print" element={<CounselingPrintPage />} />
        </Route>
        <Route element={<RequireAuth roles={['admin', 'teacher']} />}>
          <Route path="/training/:id/print" element={<TrainingPrintPage />} />
        </Route>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
           <Route path="/profile" element={<ProfilePage />} />
          <Route element={<RequireAuth roles={['admin']} />}>
           <Route path="/activity" element={<ActivityPage />} />
            <Route path="/deleted" element={<DeletedRecordsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/staff" element={<StaffListPage />} />
            <Route path="/staff/new" element={<StaffTypePage />} />
            <Route path="/staff/new/:type" element={<StaffFormPage />} />
            <Route path="/staff/:id" element={<StaffDetailPage />} />
            <Route path="/staff/:id/edit" element={<StaffFormPage />} />
          </Route>
          <Route element={<RequireAuth roles={['admin', 'psychologist']} />}>
            {/* The keys keep the two lists from sharing state when you move between them. */}
            <Route path="/counseling" element={<CounselingListPage key="active" />} />
            <Route path="/counseling/completed" element={<CounselingListPage key="completed" completed />} />
            <Route path="/counseling/new" element={<CounselingFormPage />} />
            <Route path="/counseling/:id" element={<CounselingClientPage />} />
            <Route path="/counseling/:id/edit" element={<CounselingFormPage />} />
            <Route path="/counseling/:id/sessions/new" element={<SessionFormPage />} />
            <Route path="/counseling/:id/sessions/:sessionId/edit" element={<SessionFormPage />} />
          </Route>
          <Route element={<RequireAuth roles={['admin', 'teacher']} />}>
            <Route path="/assessments" element={<AssessmentListPage />} />
            <Route path="/assessments/new" element={<AssessmentFormPage />} />
            <Route path="/assessments/:id" element={<AssessmentPage />} />
            <Route path="/assessments/:id/edit" element={<AssessmentFormPage />} />
            {/* The keys keep the two lists from sharing state when you move between them. */}
            <Route path="/training" element={<TrainingListPage key="active" />} />
            <Route path="/training/completed" element={<TrainingListPage key="completed" completed />} />
            <Route path="/training/:id" element={<TrainingPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  )
}
